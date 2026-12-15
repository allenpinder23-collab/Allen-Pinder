import { prisma } from "./db";
import { decryptString, generateToken, sha256Hex } from "./crypto";

/** How long a client intake link stays usable. */
export const INTAKE_LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
/** Raw report is removed this long after the advisor downloads it. */
export const PURGE_AFTER_DOWNLOAD_MS = 24 * 60 * 60 * 1000; // 1 day
/** Raw report is removed this long after submission even if never downloaded. */
export const PURGE_IF_NOT_DOWNLOADED_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

/** Largest report we accept once decompressed. ID Club reports are well under this. */
export const MAX_REPORT_BYTES = 25 * 1024 * 1024;
/** Largest request body (compressed). Kept under Vercel's 4.5 MB function limit. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

const BUREAUS = ["TransUnion", "Experian", "Equifax"] as const;

/** Creates a single-use intake link for a client. Returns the raw token (shown once). */
export async function createIntakeLink(clientId: string, createdById: string) {
  const token = generateToken(32);
  const link = await prisma.intakeLink.create({
    data: {
      clientId,
      createdById,
      tokenHash: sha256Hex(token),
      expiresAt: new Date(Date.now() + INTAKE_LINK_TTL_MS),
    },
  });
  return { token, link };
}

export type IntakeLinkState =
  | { ok: true; link: { id: string; clientId: string; clientFirstName: string } }
  | { ok: false; reason: "not_found" | "expired" | "used" };

/** Looks up an intake link by its raw token without revealing anything sensitive. */
export async function findIntakeLink(token: string): Promise<IntakeLinkState> {
  if (!/^[a-f0-9]{64}$/.test(token)) return { ok: false, reason: "not_found" };
  const link = await prisma.intakeLink.findUnique({
    where: { tokenHash: sha256Hex(token) },
    include: { client: { select: { fullName: true } } },
  });
  if (!link) return { ok: false, reason: "not_found" };
  if (link.usedAt) return { ok: false, reason: "used" };
  if (link.expiresAt < new Date()) return { ok: false, reason: "expired" };
  return {
    ok: true,
    link: {
      id: link.id,
      clientId: link.clientId,
      clientFirstName: link.client.fullName.trim().split(/\s+/)[0] ?? "",
    },
  };
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "-",
  mdash: "-",
  copy: "(c)",
  reg: "(R)",
};

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : " ";
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? m;
  });
}

/**
 * Turns credit report HTML into readable plain text, keeping table rows on
 * one line ("cell | cell | cell") so the three bureau columns stay aligned.
 * Never renders the HTML, so scripts inside a pasted report can't run.
 */
export function htmlToText(html: string): string {
  let s = html;
  s = s.replace(/<!--[\s\S]*?-->/g, " ");
  s = s.replace(/<(script|style|noscript|svg|head|template)\b[\s\S]*?<\/\1\s*>/gi, " ");
  s = s.replace(/<\s*br\s*\/?>/gi, "\n");
  s = s.replace(/<\/\s*(td|th)\s*>/gi, " | ");
  s = s.replace(/<\/\s*(tr|p|div|li|h[1-6]|table|section|article|header|footer|ul|ol|dt|dd)\s*>/gi, "\n");
  s = s.replace(/<[^>]+>/g, " ");
  s = decodeEntities(s);
  s = s
    .split("\n")
    .map((line) =>
      line
        .replace(/[ \t\f\v ]+/g, " ")
        .replace(/(\s*\|\s*)+/g, " | ")
        .replace(/^\s*\|\s*|\s*\|\s*$/g, "")
        .trim()
    )
    .filter((line) => line.length > 0)
    .join("\n");
  return s;
}

export interface ReportCheck {
  ok: boolean;
  error?: string;
  text: string;
  bureaus: string[];
}

/** Checks that what the client pasted actually looks like a credit report. */
export function checkReport(raw: string): ReportCheck {
  const looksLikeHtml = /<\s*(html|body|table|div|span)\b/i.test(raw);
  const text = looksLikeHtml ? htmlToText(raw) : raw.replace(/\r\n/g, "\n").trim();
  const bureaus = BUREAUS.filter((b) => new RegExp(b.replace(/\s/g, "\\s*"), "i").test(text));

  if (text.length < 1500) {
    return {
      ok: false,
      error:
        "That looks too short to be a full credit report. In ID Club, open your report, tap \"Copy HTML\", then paste the whole thing here.",
      text,
      bureaus,
    };
  }
  if (bureaus.length === 0) {
    return {
      ok: false,
      error:
        "We couldn't find TransUnion, Experian or Equifax in what you pasted. Please copy the credit report itself from ID Club and try again.",
      text,
      bureaus,
    };
  }
  return { ok: true, text, bureaus };
}

/** Builds the non-sensitive summary stored next to a submission. No names, numbers or balances. */
export function buildSummary(check: ReportCheck): string {
  return JSON.stringify({ bureaus: check.bureaus, textLength: check.text.length });
}

export function parseSummary(summary: string | null): { bureaus: string[]; textLength: number } | null {
  if (!summary) return null;
  try {
    const v = JSON.parse(summary);
    return { bureaus: Array.isArray(v.bureaus) ? v.bureaus : [], textLength: Number(v.textLength) || 0 };
  } catch {
    return null;
  }
}

/** Decrypts a held submission's raw report, or null if it has been removed. */
export function readSubmissionHtml(sub: {
  encryptedHtml: string | null;
  iv: string | null;
  authTag: string | null;
}): string | null {
  if (!sub.encryptedHtml || !sub.iv || !sub.authTag) return null;
  return decryptString({ ciphertext: sub.encryptedHtml, iv: sub.iv, authTag: sub.authTag });
}

/** Removes the raw report from one submission, keeping the non-sensitive record. */
export async function purgeSubmission(id: string): Promise<void> {
  await prisma.creditReportSubmission.update({
    where: { id },
    data: { encryptedHtml: null, iv: null, authTag: null, purgedAt: new Date() },
  });
}

/**
 * Removes raw reports that were downloaded more than a day ago, or never
 * downloaded within 14 days. Called whenever submissions are listed or
 * received, so it runs without a separate scheduler.
 */
export async function purgeStaleSubmissions(now = new Date()): Promise<number> {
  const result = await prisma.creditReportSubmission.updateMany({
    where: {
      purgedAt: null,
      OR: [
        { downloadedAt: { lt: new Date(now.getTime() - PURGE_AFTER_DOWNLOAD_MS) } },
        { submittedAt: { lt: new Date(now.getTime() - PURGE_IF_NOT_DOWNLOADED_MS) } },
      ],
    },
    data: { encryptedHtml: null, iv: null, authTag: null, purgedAt: now },
  });
  return result.count;
}

/** A safe file name for the Mac's 02_Clients folder, e.g. "Jordan_Sample_CreditReport_2026-12-15.html". */
export function reportFileName(fullName: string, submittedAt: Date): string {
  const name = fullName.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "Client";
  return `${name}_CreditReport_${submittedAt.toISOString().slice(0, 10)}.html`;
}
