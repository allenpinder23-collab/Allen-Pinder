import { NextRequest, NextResponse } from "next/server";
import { gunzipSync } from "zlib";
import { prisma } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { encryptString } from "@/lib/crypto";
import {
  MAX_REPORT_BYTES,
  MAX_UPLOAD_BYTES,
  buildSummary,
  checkReport,
  findIntakeLink,
  purgeStaleSubmissions,
} from "@/lib/intake";

export const runtime = "nodejs";

const LINK_ERRORS = {
  not_found: "This link isn't valid. Please ask Pinder's Prosperity Group for a new one.",
  expired: "This link has expired. Please ask Pinder's Prosperity Group for a new one.",
  used: "We already received your report through this link. You're all set.",
} as const;

/**
 * Public endpoint: a client submits their credit report through their private
 * intake link. No login; the 256-bit single-use token is the credential.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const state = await findIntakeLink(token);
  if (!state.ok) {
    return NextResponse.json({ error: LINK_ERRORS[state.reason] }, { status: state.reason === "used" ? 409 : 404 });
  }

  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > MAX_UPLOAD_BYTES + 64 * 1024) {
    return NextResponse.json({ error: "That report is too large to send. Please contact us." }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Something went wrong sending your report. Please try again." }, { status: 400 });
  }

  if (form.get("consent") !== "yes") {
    return NextResponse.json({ error: "Please tick the box to give us permission first." }, { status: 400 });
  }
  const source = form.get("source") === "upload" ? "upload" : "paste";
  const encoding = form.get("encoding") === "gzip" ? "gzip" : "identity";
  const report = form.get("report");
  if (!(report instanceof Blob) || report.size === 0) {
    return NextResponse.json({ error: "Please paste your report first." }, { status: 400 });
  }
  if (report.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: "That report is too large to send. Please contact us." }, { status: 413 });
  }

  let raw: string;
  try {
    const buf = Buffer.from(await report.arrayBuffer());
    const bytes = encoding === "gzip" ? gunzipSync(buf, { maxOutputLength: MAX_REPORT_BYTES }) : buf;
    if (bytes.length > MAX_REPORT_BYTES) throw new Error("too large");
    raw = bytes.toString("utf8");
  } catch {
    return NextResponse.json({ error: "We couldn't read that report. Please copy it again and retry." }, { status: 400 });
  }

  const check = checkReport(raw);
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: 422 });
  }

  const encrypted = encryptString(raw);

  // Claim the link and store the report together, so a link can only be used once.
  const saved = await prisma.$transaction(async (tx) => {
    const claim = await tx.intakeLink.updateMany({
      where: { id: state.link.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (claim.count !== 1) return null;
    return tx.creditReportSubmission.create({
      data: {
        clientId: state.link.clientId,
        intakeLinkId: state.link.id,
        encryptedHtml: encrypted.ciphertext,
        iv: encrypted.iv,
        authTag: encrypted.authTag,
        source,
        byteSize: Buffer.byteLength(raw, "utf8"),
        summary: buildSummary(check),
      },
    });
  });

  if (!saved) {
    return NextResponse.json({ error: LINK_ERRORS.used }, { status: 409 });
  }

  await logAudit({
    action: "credit_report_received",
    targetType: "credit_report_submission",
    targetId: saved.id,
    metadata: { clientId: state.link.clientId, source, bureaus: check.bureaus },
  });
  await purgeStaleSubmissions().catch(() => undefined);

  return NextResponse.json({ ok: true, bureaus: check.bureaus });
}
