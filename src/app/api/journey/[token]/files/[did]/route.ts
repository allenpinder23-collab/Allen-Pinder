import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { pdfResponseHeaders, readDeliverable } from "@/lib/deliverables";
import { findJourney } from "@/lib/journey";

export const runtime = "nodejs";

/** Client downloads one of their approved letters from their portal. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ token: string; did: string }> }) {
  const { token, did } = await params;
  const state = await findJourney(token);
  if (!state.ok) return NextResponse.json({ error: "This link isn't valid anymore." }, { status: 404 });
  const d = await prisma.journeyDeliverable.findFirst({ where: { id: did, journeyId: state.journey.id, status: "approved" } });
  if (!d) return NextResponse.json({ error: "Not found." }, { status: 404 });

  if (!d.clientDownloadedAt) {
    await prisma.journeyDeliverable.update({ where: { id: d.id }, data: { clientDownloadedAt: new Date() } });
    await logAudit({
      action: "journey_deliverable_client_download",
      targetType: "journey_deliverable",
      targetId: d.id,
      metadata: { clientId: state.journey.clientId },
    });
  }
  return new NextResponse(new Uint8Array(readDeliverable(d)), { headers: pdfResponseHeaders(d.fileName) });
}
