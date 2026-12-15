import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { checkApiAuth, logAudit } from "@/lib/auth";
import { createJourney, journeyUrl } from "@/lib/journey";

export const runtime = "nodejs";

/** Advisor creates the client's private journey page (turns off any earlier link). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await checkApiAuth(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { id: clientId } = await params;

  const client = await prisma.client.findUnique({ where: { id: clientId }, select: { id: true } });
  if (!client) return NextResponse.json({ error: "Client not found." }, { status: 404 });

  const { token, journey } = await createJourney(client.id, auth.user.id);
  await logAudit({
    userId: auth.user.id,
    action: "journey_link_created",
    targetType: "client_journey",
    targetId: journey.id,
    metadata: { clientId: client.id },
  });
  return NextResponse.json({
    url: journeyUrl(process.env.APP_URL || req.nextUrl.origin, token),
    expiresAt: journey.expiresAt.toISOString(),
  });
}

/** Advisor turns off the client's link. */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await checkApiAuth(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { id: clientId } = await params;
  const result = await prisma.clientJourney.updateMany({
    where: { clientId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  await logAudit({ userId: auth.user.id, action: "journey_link_revoked", targetType: "client", targetId: clientId });
  return NextResponse.json({ ok: true, revoked: result.count });
}
