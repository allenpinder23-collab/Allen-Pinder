import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { checkApiAuth, logAudit } from "@/lib/auth";
import { pdfResponseHeaders, readDeliverable } from "@/lib/deliverables";

export const runtime = "nodejs";

/** Advisor preview of a letter before approving it. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ did: string }> }) {
  const auth = await checkApiAuth(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { did } = await params;
  const d = await prisma.journeyDeliverable.findUnique({ where: { id: did } });
  if (!d) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return new NextResponse(new Uint8Array(readDeliverable(d)), { headers: pdfResponseHeaders(d.fileName) });
}

const BodySchema = z.object({ action: z.enum(["approve", "hide", "delete"]) });

/** Advisor approves a letter (client can download it), hides it again, or deletes it. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ did: string }> }) {
  const auth = await checkApiAuth(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { did } = await params;
  const body = BodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const d = await prisma.journeyDeliverable.findUnique({ where: { id: did }, include: { journey: { select: { clientId: true } } } });
  if (!d) return NextResponse.json({ error: "Not found." }, { status: 404 });

  if (body.data.action === "delete") {
    await prisma.journeyDeliverable.delete({ where: { id: did } });
  } else {
    const approve = body.data.action === "approve";
    await prisma.journeyDeliverable.update({
      where: { id: did },
      data: approve
        ? { status: "approved", approvedAt: new Date(), approvedById: auth.user.id }
        : { status: "hidden", approvedAt: null, approvedById: null },
    });
  }
  await logAudit({
    userId: auth.user.id,
    action: `journey_deliverable_${body.data.action}`,
    targetType: "journey_deliverable",
    targetId: did,
    metadata: { clientId: d.journey.clientId, round: d.round },
  });
  return NextResponse.json({ ok: true });
}
