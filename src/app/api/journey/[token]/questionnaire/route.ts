import { NextRequest, NextResponse, after } from "next/server";
import { prisma } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { extractPdfText } from "@/lib/pdfParse";
import { QuestionnaireSchema, encJson, findJourney } from "@/lib/journey";
import { buildJourneyPlan } from "@/lib/journeyBuild";

export const runtime = "nodejs";
// The plan and resource search run after the response; give them room.
export const maxDuration = 300;

const MAX_STATEMENTS = 3;

/** Public endpoint: the client's goal questions, plus up to 3 optional bank statement PDFs. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const state = await findJourney(token);
  if (!state.ok) return NextResponse.json({ error: "This link isn't valid anymore." }, { status: 404 });
  const journey = state.journey;
  if (journey.planStatus === "building" || journey.planStatus === "approved") {
    return NextResponse.json({ error: "Your plan is already being built. Contact your advisor to change your answers." }, { status: 409 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 400 });
  }

  let answersRaw: unknown;
  try {
    answersRaw = JSON.parse(String(form.get("answers") ?? ""));
  } catch {
    return NextResponse.json({ error: "Please answer the questions first." }, { status: 400 });
  }
  const answers = QuestionnaireSchema.safeParse(answersRaw);
  if (!answers.success) {
    return NextResponse.json({ error: "A few answers are missing. Please check the form and try again." }, { status: 400 });
  }

  const files = form.getAll("statements").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > MAX_STATEMENTS) {
    return NextResponse.json({ error: "Please send up to 3 statements." }, { status: 400 });
  }
  let statementTexts: string[] = [];
  try {
    statementTexts = await Promise.all(files.map(async (f) => extractPdfText(Buffer.from(await f.arrayBuffer()))));
  } catch {
    return NextResponse.json({ error: "We couldn't read one of those statements. Please send a PDF from your bank." }, { status: 422 });
  }

  const a = encJson(answers.data);
  const s = statementTexts.length ? encJson(statementTexts) : null;
  // By default this page only collects: the PPG back office builds the plan and hands it back.
  // JOURNEY_AUTO_PLAN=1 turns the built-in Claude plan build back on.
  const autoPlan = process.env.JOURNEY_AUTO_PLAN === "1";
  const hasReport =
    autoPlan && (await prisma.creditReportSubmission.count({ where: { journeyId: journey.id, purgedAt: null } })) > 0;

  await prisma.clientJourney.update({
    where: { id: journey.id },
    data: {
      goal: answers.data.goal,
      answersEnc: a.enc,
      answersIv: a.iv,
      answersTag: a.tag,
      questionnaireAt: new Date(),
      ...(s ? { statementsEnc: s.enc, statementsIv: s.iv, statementsTag: s.tag, statementsAt: new Date() } : {}),
      ...(hasReport ? { planStatus: "building", planError: null } : {}),
    },
  });
  await logAudit({
    action: "journey_questionnaire_received",
    targetType: "client_journey",
    targetId: journey.id,
    metadata: { clientId: journey.clientId, goal: answers.data.goal, statements: statementTexts.length },
  });

  if (hasReport) after(() => buildJourneyPlan(journey.id));
  return NextResponse.json({ ok: true, building: hasReport });
}
