import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { checkApiAuth, logAudit } from "@/lib/auth";
import { purgeSubmission, readSubmissionHtml, reportFileName } from "@/lib/intake";

export const runtime = "nodejs";

/** Downloads the client's raw report so it can be filed in 02_Clients on the Mac. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ sid: string }> }) {
  const auth = await checkApiAuth(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { sid } = await params;

  const sub = await prisma.creditReportSubmission.findUnique({
    where: { id: sid },
    include: { client: { select: { fullName: true } } },
  });
  if (!sub) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const html = readSubmissionHtml(sub);
  if (html === null) {
    return NextResponse.json({ error: "This report has already been removed from the server." }, { status: 410 });
  }

  await prisma.creditReportSubmission.update({
    where: { id: sub.id },
    data: { downloadedAt: sub.downloadedAt ?? new Date() },
  });
  await logAudit({
    userId: auth.user.id,
    action: "credit_report_downloaded",
    targetType: "credit_report_submission",
    targetId: sub.id,
    metadata: { clientId: sub.clientId },
  });

  return new NextResponse(html, {
    headers: {
      // Served as a download only, never rendered inside the app.
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${reportFileName(sub.client.fullName, sub.submittedAt)}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/** Removes the raw report from the server now (the summary record stays). */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ sid: string }> }) {
  const auth = await checkApiAuth(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { sid } = await params;

  const sub = await prisma.creditReportSubmission.findUnique({ where: { id: sid }, select: { id: true, clientId: true } });
  if (!sub) return NextResponse.json({ error: "Not found." }, { status: 404 });

  await purgeSubmission(sub.id);
  await logAudit({
    userId: auth.user.id,
    action: "credit_report_removed",
    targetType: "credit_report_submission",
    targetId: sub.id,
    metadata: { clientId: sub.clientId },
  });
  return NextResponse.json({ ok: true });
}
