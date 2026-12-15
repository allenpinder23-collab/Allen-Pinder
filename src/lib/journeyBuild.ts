import { prisma } from "./db";
import { encryptString } from "./crypto";
import { generateClientPlan } from "./claude";
import { checkReport, readSubmissionHtml } from "./intake";
import { decJson, encJson, profileText, QuestionnaireSchema, type ResourceList } from "./journey";
import type { ClientPlan } from "./types";
import { searchResources } from "./resources";
import { logAudit } from "./auth";

/**
 * Reads the client's report, builds their plan aimed at their goal, and finds
 * local resources. Leaves the result waiting for the advisor's approval.
 * Runs in the background after the client finishes the questionnaire, or when
 * the advisor presses "Rebuild".
 */
export async function buildJourneyPlan(journeyId: string): Promise<void> {
  const journey = await prisma.clientJourney.findUnique({
    where: { id: journeyId },
    include: {
      client: { select: { id: true, fullName: true } },
      submissions: { where: { purgedAt: null }, orderBy: { submittedAt: "desc" }, take: 1 },
    },
  });
  if (!journey) return;

  const fail = async (message: string) => {
    await prisma.clientJourney.update({ where: { id: journeyId }, data: { planStatus: "failed", planError: message } });
  };

  const answers = QuestionnaireSchema.safeParse(decJson(journey.answersEnc, journey.answersIv, journey.answersTag));
  if (!answers.success) return fail("The client hasn't finished the goal questions yet.");
  const sub = journey.submissions[0];
  const html = sub ? readSubmissionHtml(sub) : null;
  if (!html) return fail("No credit report is on the server for this client. Ask them to send it again from their page.");

  await prisma.clientJourney.update({ where: { id: journeyId }, data: { planStatus: "building", planError: null } });

  try {
    const profile = profileText(answers.data);
    const statements = decJson<string[]>(journey.statementsEnc, journey.statementsIv, journey.statementsTag) ?? [];

    const [plan, resources] = await Promise.all([
      generateClientPlan({
        clientName: journey.client.fullName,
        creditReportText: checkReport(html).text,
        bankStatementTexts: statements,
        clientProfile: profile,
      }),
      searchResources(profile),
    ]);

    const planId = await savePlanForReview({ id: journeyId, clientId: journey.clientId, createdById: journey.createdById }, plan, resources);
    await logAudit({
      action: "journey_plan_built",
      targetType: "client_journey",
      targetId: journeyId,
      metadata: { clientId: journey.clientId, planId, resources: resources.resources.length },
    });
  } catch (err) {
    console.error("Journey plan build failed:", err);
    await fail(err instanceof Error ? err.message : "Something went wrong building the plan.");
  }
}

/** Saves a plan (built here or handed back by the PPG back office) and leaves it waiting for the advisor's approval. */
export async function savePlanForReview(
  journey: { id: string; clientId: string; createdById: string },
  plan: ClientPlan,
  resources: ResourceList
): Promise<string> {
  const encrypted = encryptString(JSON.stringify(plan));
  const saved = await prisma.plan.create({
    data: {
      clientId: journey.clientId,
      generatedById: journey.createdById,
      encryptedData: encrypted.ciphertext,
      iv: encrypted.iv,
      authTag: encrypted.authTag,
      scoreRangeLabel: plan.currentScoreEstimate.range,
      monthlyCashFlow: plan.monthlyCashFlow,
      targetIncrease: plan.targetScoreIncrease,
    },
  });
  const r = encJson(resources);
  await prisma.clientJourney.update({
    where: { id: journey.id },
    data: {
      planStatus: "ready_for_review",
      planError: null,
      planId: saved.id,
      resourcesEnc: r.enc,
      resourcesIv: r.iv,
      resourcesTag: r.tag,
      approvedAt: null,
      approvedById: null,
      actionsDone: "[]",
    },
  });
  return saved.id;
}
