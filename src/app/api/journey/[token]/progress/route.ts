import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { FREEZE_IDS, findJourney, parseMailed } from "@/lib/journey";

export const runtime = "nodejs";

const BodySchema = z.object({
  idClub: z.literal(true).optional(),
  freezes: z.array(z.string().max(20)).max(10).optional(),
  freezeStep: z.literal(true).optional(),
  // The client says they mailed this round's letters (or undoes it).
  mailed: z.object({ round: z.number().int().min(1).max(20), done: z.boolean() }).optional(),
  actionsDone: z.array(z.string().max(20)).max(200).optional(),
});

/** Public endpoint: saves the client's tick-offs (ID Club sign-up, freezes, freeze screen done or skipped, letters mailed, plan actions). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const state = await findJourney(token);
  if (!state.ok) return NextResponse.json({ error: "This link isn't valid anymore." }, { status: 404 });

  const body = BodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const data: { idClubAt?: Date; freezesDone?: string; freezeStepAt?: Date; actionsDone?: string; mailedRounds?: string } = {};
  if (body.data.idClub && !state.journey.idClubAt) data.idClubAt = new Date();
  if (body.data.freezes) data.freezesDone = JSON.stringify(body.data.freezes.filter((id) => FREEZE_IDS.includes(id)));
  if (body.data.freezeStep && !state.journey.freezeStepAt) data.freezeStepAt = new Date();
  if (body.data.mailed) {
    const { round, done } = body.data.mailed;
    const released = await prisma.journeyDeliverable.count({
      where: { journeyId: state.journey.id, round, status: "approved", kind: "letter" },
    });
    if (!released) return NextResponse.json({ error: "No letters for that round yet." }, { status: 409 });
    const mailed = parseMailed(state.journey.mailedRounds);
    if (done) mailed[String(round)] = mailed[String(round)] ?? new Date().toISOString();
    else delete mailed[String(round)];
    data.mailedRounds = JSON.stringify(mailed);
  }
  if (body.data.actionsDone) {
    if (!state.journey.liveViewEnc) return NextResponse.json({ error: "Plan not ready yet." }, { status: 409 });
    data.actionsDone = JSON.stringify(body.data.actionsDone.filter((id) => /^m[1-6]a\d{1,2}$/.test(id)));
  }
  await prisma.clientJourney.update({ where: { id: state.journey.id }, data });
  return NextResponse.json({ ok: true });
}
