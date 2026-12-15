import { NextRequest, NextResponse, after } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { checkApiAuth, logAudit } from "@/lib/auth";
import { ResourceList, decJson, encJson } from "@/lib/journey";
import { buildJourneyPlan } from "@/lib/journeyBuild";

export const runtime = "nodejs";
export const maxDuration = 300;

const BodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("rebuild") }),
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("unapprove") }),
  z.object({ action: z.literal("resources"), include: z.array(z.string().max(10)).max(50) }),
]);

/** Advisor actions on a client's journey: rebuild the plan, pick resources, approve. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ jid: string }> }) {
  const auth = await checkApiAuth(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { jid } = await params;

  const body = BodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const journey = await prisma.clientJourney.findUnique({ where: { id: jid } });
  if (!journey) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const audit = (action: string) =>
    logAudit({ userId: auth.user.id, action, targetType: "client_journey", targetId: jid, metadata: { clientId: journey.clientId } });

  switch (body.data.action) {
    case "rebuild": {
      if (journey.planStatus === "building") return NextResponse.json({ error: "Already building." }, { status: 409 });
      await prisma.clientJourney.update({ where: { id: jid }, data: { planStatus: "building", planError: null } });
      await audit("journey_plan_rebuild");
      after(() => buildJourneyPlan(jid));
      return NextResponse.json({ ok: true });
    }
    case "resources": {
      const list = decJson<ResourceList>(journey.resourcesEnc, journey.resourcesIv, journey.resourcesTag);
      if (!list) return NextResponse.json({ error: "No resources yet." }, { status: 409 });
      const keep = new Set(body.data.include);
      const updated = { ...list, resources: list.resources.map((r) => ({ ...r, include: keep.has(r.id) })) };
      const e = encJson(updated);
      await prisma.clientJourney.update({
        where: { id: jid },
        data: { resourcesEnc: e.enc, resourcesIv: e.iv, resourcesTag: e.tag },
      });
      return NextResponse.json({ ok: true });
    }
    case "approve": {
      if (journey.planStatus !== "ready_for_review" || !journey.planId) {
        return NextResponse.json({ error: "There's no plan waiting for review." }, { status: 409 });
      }
      await prisma.clientJourney.update({
        where: { id: jid },
        data: { planStatus: "approved", approvedAt: new Date(), approvedById: auth.user.id },
      });
      await audit("journey_plan_approved");
      return NextResponse.json({ ok: true });
    }
    case "unapprove": {
      if (journey.planStatus !== "approved") return NextResponse.json({ error: "Plan isn't showing." }, { status: 409 });
      await prisma.clientJourney.update({
        where: { id: jid },
        data: { planStatus: "ready_for_review", approvedAt: null, approvedById: null },
      });
      await audit("journey_plan_hidden");
      return NextResponse.json({ ok: true });
    }
  }
}
