import { NextRequest, NextResponse } from "next/server";
import { gunzipSync } from "zlib";
import { prisma } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { encryptString } from "@/lib/crypto";
import { MAX_REPORT_BYTES, MAX_UPLOAD_BYTES, buildSummary, checkReport, purgeStaleSubmissions } from "@/lib/intake";
import { findJourney } from "@/lib/journey";

export const runtime = "nodejs";

// Round 1 plus updated reports for later rounds over the 6-month link.
const MAX_SENDS_PER_JOURNEY = 12;
const LINK_ERRORS = {
  not_found: "This link isn't valid. Please ask Pinder's Prosperity Group for a new one.",
  expired: "This link has expired. Please ask Pinder's Prosperity Group for a new one.",
} as const;

/**
 * Public endpoint: the client sends their ID Club report from their journey
 * page. No login; the 256-bit link token is the credential.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const state = await findJourney(token);
  if (!state.ok) return NextResponse.json({ error: LINK_ERRORS[state.reason] }, { status: 404 });
  const journey = state.journey;

  const sent = await prisma.creditReportSubmission.count({ where: { journeyId: journey.id } });
  if (sent >= MAX_SENDS_PER_JOURNEY) {
    return NextResponse.json({ error: "You've sent the most reports this link allows. Please contact your advisor." }, { status: 429 });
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
    raw = bytes.toString("utf8");
  } catch {
    return NextResponse.json({ error: "We couldn't read that report. Please copy it again and retry." }, { status: 400 });
  }

  const check = checkReport(raw);
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: 422 });

  // A report sent after this round's letters were released starts the next round.
  const released = await prisma.journeyDeliverable.count({
    where: { journeyId: journey.id, round: journey.round, status: "approved", kind: "letter" },
  });
  const round = released > 0 ? journey.round + 1 : journey.round;
  if (round !== journey.round) await prisma.clientJourney.update({ where: { id: journey.id }, data: { round } });

  const encrypted = encryptString(raw);
  const saved = await prisma.creditReportSubmission.create({
    data: {
      clientId: journey.clientId,
      journeyId: journey.id,
      encryptedHtml: encrypted.ciphertext,
      iv: encrypted.iv,
      authTag: encrypted.authTag,
      source,
      byteSize: Buffer.byteLength(raw, "utf8"),
      summary: buildSummary(check),
      round,
    },
  });

  await logAudit({
    action: "credit_report_received",
    targetType: "credit_report_submission",
    targetId: saved.id,
    metadata: { clientId: journey.clientId, journeyId: journey.id, source, bureaus: check.bureaus, round },
  });
  await purgeStaleSubmissions().catch(() => undefined);

  return NextResponse.json({ ok: true, bureaus: check.bureaus, round });
}
