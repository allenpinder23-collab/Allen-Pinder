import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { checkApiAuth, logAudit } from "@/lib/auth";
import { parseKind, saveDeliverables } from "@/lib/deliverables";

export const runtime = "nodejs";

/** Advisor uploads letter PDFs by hand (for example, made on the Mac). They start hidden until approved. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ jid: string }> }) {
  const auth = await checkApiAuth(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { jid } = await params;
  const journey = await prisma.clientJourney.findUnique({ where: { id: jid } });
  if (!journey) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Attach PDFs." }, { status: 400 });
  const result = await saveDeliverables({
    journeyId: jid,
    round: journey.round,
    kind: parseKind(form.get("kind")),
    source: "advisor",
    files: form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0),
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  await logAudit({
    userId: auth.user.id,
    action: "journey_deliverables_uploaded",
    targetType: "client_journey",
    targetId: jid,
    metadata: { clientId: journey.clientId, count: result.ids.length },
  });
  return NextResponse.json({ ok: true, ids: result.ids });
}
