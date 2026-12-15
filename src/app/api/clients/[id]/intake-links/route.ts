import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { checkApiAuth, logAudit } from "@/lib/auth";
import { createIntakeLink } from "@/lib/intake";

export const runtime = "nodejs";

/** Advisor creates a private, single-use link for a client to send their credit report. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await checkApiAuth(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { id: clientId } = await params;

  const client = await prisma.client.findUnique({ where: { id: clientId }, select: { id: true } });
  if (!client) return NextResponse.json({ error: "Client not found." }, { status: 404 });

  const { token, link } = await createIntakeLink(client.id, auth.user.id);
  await logAudit({
    userId: auth.user.id,
    action: "intake_link_created",
    targetType: "intake_link",
    targetId: link.id,
    metadata: { clientId: client.id },
  });

  const base = (process.env.APP_URL || req.nextUrl.origin).replace(/\/+$/, "");
  return NextResponse.json({ url: `${base}/intake/${token}`, expiresAt: link.expiresAt.toISOString() });
}
