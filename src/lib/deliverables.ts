import { prisma } from "./db";
import { decryptString, encryptString } from "./crypto";

/** Letters and documents for a client: PDFs only, held encrypted, shown only after the advisor approves. */

export const MAX_DELIVERABLE_BYTES = 4 * 1024 * 1024;
export const MAX_FILES_PER_UPLOAD = 12;

export type DeliverableKind = "letter" | "document";

function cleanTitle(fileName: string): string {
  return (
    fileName
      .replace(/\.pdf$/i, "")
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120) || "Document"
  );
}

function safeFileName(name: string): string {
  const base = name.replace(/[^A-Za-z0-9._ -]/g, "").replace(/\s+/g, "_").slice(0, 100) || "document";
  return /\.pdf$/i.test(base) ? base : `${base}.pdf`;
}

/** Saves uploaded PDFs as pending deliverables. Returns an error message for the first bad file. */
export async function saveDeliverables(opts: {
  journeyId: string;
  round: number;
  kind: DeliverableKind;
  source: "pipeline" | "advisor";
  files: File[];
}): Promise<{ ok: true; ids: string[] } | { ok: false; error: string }> {
  if (!opts.files.length) return { ok: false, error: "Attach at least one PDF." };
  if (opts.files.length > MAX_FILES_PER_UPLOAD) return { ok: false, error: `Send up to ${MAX_FILES_PER_UPLOAD} files at a time.` };

  if (opts.files.reduce((t, f) => t + f.size, 0) > 20 * 1024 * 1024) return { ok: false, error: "Send under 20 MB at a time." };
  const prepared: { name: string; bytes: Buffer }[] = [];
  for (const f of opts.files) {
    if (f.size > MAX_DELIVERABLE_BYTES) return { ok: false, error: `${f.name} is over 4 MB.` };
    const bytes = Buffer.from(await f.arrayBuffer());
    if (bytes.subarray(0, 5).toString("latin1") !== "%PDF-") return { ok: false, error: `${f.name} isn't a PDF.` };
    prepared.push({ name: f.name, bytes });
  }

  const ids: string[] = [];
  for (const p of prepared) {
    const e = encryptString(p.bytes.toString("base64"));
    const row = await prisma.journeyDeliverable.create({
      data: {
        journeyId: opts.journeyId,
        round: opts.round,
        kind: opts.kind,
        title: cleanTitle(p.name),
        fileName: safeFileName(p.name),
        byteSize: p.bytes.length,
        dataEnc: e.ciphertext,
        dataIv: e.iv,
        dataTag: e.authTag,
        source: opts.source,
      },
    });
    ids.push(row.id);
  }
  return { ok: true, ids };
}

export function readDeliverable(d: { dataEnc: string; dataIv: string; dataTag: string }): Buffer {
  return Buffer.from(decryptString({ ciphertext: d.dataEnc, iv: d.dataIv, authTag: d.dataTag }), "base64");
}

export function pdfResponseHeaders(fileName: string): Record<string, string> {
  return {
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="${fileName}"`,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
}

export function parseKind(v: FormDataEntryValue | null): DeliverableKind {
  return v === "document" ? "document" : "letter";
}
