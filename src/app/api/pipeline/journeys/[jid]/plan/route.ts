import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { ResourceListSchema } from "@/lib/journey";
import { savePlanForReview } from "@/lib/journeyBuild";
import { checkPipelineKey } from "@/lib/pipeline";
import { ClientPlanSchema } from "@/lib/types";

export const runtime = "nodejs";

const BodySchema = z.object({
  plan: ClientPlanSchema,
  resources: ResourceListSchema.optional(),
});

/** Back office: hands back the client's plan and resources. They wait for Allen's approval. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ jid: string }> }) {
  const key = checkPipelineKey(req);
  if (!key.ok) return NextResponse.json({ error: key.error }, { status: key.status });
  const { jid } = await params;
  const journey = await prisma.clientJourney.findUnique({ where: { id: jid } });
  if (!journey) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const body = BodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: "Plan doesn't match the expected shape.", issues: body.error.issues.slice(0, 10) }, { status: 400 });
  }
  const planId = await savePlanForReview(journey, body.data.plan, body.data.resources ?? { resources: [], searchedAt: new Date().toISOString() });
  await logAudit({
    action: "journey_plan_received",
    targetType: "client_journey",
    targetId: jid,
    metadata: { clientId: journey.clientId, planId, source: "pipeline" },
  });
  return NextResponse.json({ ok: true, planId, status: "ready_for_review" });
}
