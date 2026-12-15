import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { parseKind, saveDeliverables } from "@/lib/deliverables";
import { checkPipelineKey } from "@/lib/pipeline";

export const runtime = "nodejs";

/** Back office: hands back letter PDFs for a client. They wait for Allen's approval before the client sees them. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ jid: string }> }) {
  const key = checkPipelineKey(req);
  if (!key.ok) return NextResponse.json({ error: key.error }, { status: key.status });
  const { jid } = await params;
  const journey = await prisma.clientJourney.findUnique({ where: { id: jid } });
  if (!journey) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Send multipart form data." }, { status: 400 });
  const round = Number(form.get("round") ?? journey.round);
  const result = await saveDeliverables({
    journeyId: jid,
    round: Number.isInteger(round) && round >= 1 && round <= 20 ? round : journey.round,
    kind: parseKind(form.get("kind")),
    source: "pipeline",
    files: form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0),
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  await logAudit({
    action: "journey_deliverables_received",
    targetType: "client_journey",
    targetId: jid,
    metadata: { clientId: journey.clientId, count: result.ids.length, source: "pipeline" },
  });
  return NextResponse.json({ ok: true, ids: result.ids, status: "pending" });
}
