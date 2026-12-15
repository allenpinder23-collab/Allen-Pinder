import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseSummary } from "@/lib/intake";
import { checkPipelineKey } from "@/lib/pipeline";

export const runtime = "nodejs";

/** Back office: new client reports waiting to be picked up. No report content here, just what's waiting. */
export async function GET(req: NextRequest) {
  const key = checkPipelineKey(req);
  if (!key.ok) return NextResponse.json({ error: key.error }, { status: key.status });

  const subs = await prisma.creditReportSubmission.findMany({
    where: { purgedAt: null, downloadedAt: null },
    orderBy: { submittedAt: "asc" },
    include: { client: { select: { fullName: true } } },
  });
  return NextResponse.json({
    reports: subs.map((s) => ({
      id: s.id,
      journeyId: s.journeyId,
      clientName: s.client.fullName,
      round: s.round,
      submittedAt: s.submittedAt.toISOString(),
      bureaus: parseSummary(s.summary)?.bureaus ?? [],
    })),
  });
}
