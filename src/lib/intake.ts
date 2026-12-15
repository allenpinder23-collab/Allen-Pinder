import { prisma } from "./db";
import { decryptString } from "./crypto";

/** Raw report is removed this long after the advisor downloads it. */
export const PURGE_AFTER_DOWNLOAD_MS = 24 * 60 * 60 * 1000; // 1 day
/** Raw report is removed this long after submission even if never downloaded. */
export const PURGE_IF_NOT_DOWNLOADED_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

/** Largest report we accept once decompressed. ID Club reports are well under this. */
export const MAX_REPORT_BYTES = 25 * 1024 * 1024;
/** Largest request body (compressed). Kept under Vercel's 4.5 MB function limit. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

const BUREAUS = ["TransUnion", "Experian", "Equifax"] as const;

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
 * downloaded within 14 days, and bank statement text older than 14 days. Called whenever submissions are listed or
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
  // Bank statement text uploaded with the questionnaire follows the same 14-day limit.
  await prisma.clientJourney.updateMany({
    where: { statementsAt: { lt: new Date(now.getTime() - PURGE_IF_NOT_DOWNLOADED_MS) }, statementsEnc: { not: null } },
    data: { statementsEnc: null, statementsIv: null, statementsTag: null },
  });
  return result.count;
}

/** A safe file name for the Mac's 02_Clients folder, e.g. "Jordan_Sample_CreditReport_2026-12-15.html". */
export function reportFileName(fullName: string, submittedAt: Date): string {
  const name = fullName.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "Client";
  return `${name}_CreditReport_${submittedAt.toISOString().slice(0, 10)}.html`;
}
