import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { readSubmissionHtml, reportFileName } from "@/lib/intake";
import { QuestionnaireSchema, decJson, profileText } from "@/lib/journey";
import { checkPipelineKey } from "@/lib/pipeline";

export const runtime = "nodejs";

/**
 * Back office: picks up one report (raw HTML plus the client's goal answers).
 * Marks it downloaded, so the server deletes its copy within 24 hours.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ sid: string }> }) {
  const key = checkPipelineKey(req);
  if (!key.ok) return NextResponse.json({ error: key.error }, { status: key.status });
  const { sid } = await params;

  const sub = await prisma.creditReportSubmission.findUnique({
    where: { id: sid },
    include: { client: { select: { fullName: true } }, journey: true },
  });
  if (!sub) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const html = readSubmissionHtml(sub);
  if (html === null) return NextResponse.json({ error: "Already removed from the server." }, { status: 410 });

  const answers = QuestionnaireSchema.safeParse(decJson(sub.journey.answersEnc, sub.journey.answersIv, sub.journey.answersTag));
  await prisma.creditReportSubmission.update({ where: { id: sub.id }, data: { downloadedAt: sub.downloadedAt ?? new Date() } });
  await logAudit({
    action: "credit_report_picked_up",
    targetType: "credit_report_submission",
    targetId: sub.id,
    metadata: { clientId: sub.clientId, round: sub.round },
  });

  return NextResponse.json(
    {
      id: sub.id,
      journeyId: sub.journeyId,
      clientName: sub.client.fullName,
      round: sub.round,
      fileName: reportFileName(sub.client.fullName, sub.submittedAt),
      profile: answers.success ? profileText(answers.data) : null,
      html,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
