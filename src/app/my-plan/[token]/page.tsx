import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import { prisma } from "@/lib/db";
import { decryptString } from "@/lib/crypto";
import { ClientPlanSchema } from "@/lib/types";
import {
  FREEZES,
  GOALS,
  ID_CLUB_URL,
  type Goal,
  type Questionnaire,
  type ResourceList,
  decJson,
  findJourney,
  firstName,
  parseIdList,
} from "@/lib/journey";
import { toClientView, type ClientPlanView } from "@/lib/planView";
import JourneyView from "@/components/journey/JourneyView";

export const dynamic = "force-dynamic";

const serif = Playfair_Display({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-serif" });
const sans = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "Your plan | Pinder's Prosperity Group",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function MyPlanPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const state = await findJourney(token);

  if (!state.ok) {
    return (
      <main className={`${serif.variable} ${sans.variable} min-h-screen bg-white px-5 py-16 font-[family-name:var(--font-sans)]`}>
        <div className="mx-auto max-w-md text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#b8902f]">Pinder&apos;s Prosperity Group</p>
          <h1 className="mt-3 font-[family-name:var(--font-serif)] text-3xl font-bold text-[#0d2147]">
            {state.reason === "expired" ? "This link has expired" : "This link isn't working"}
          </h1>
          <p className="mt-3 text-slate-600">Please ask your advisor for a new link.</p>
        </div>
      </main>
    );
  }

  const j = state.journey;
  const reports = await prisma.creditReportSubmission.count({ where: { journeyId: j.id } });
  const lastReport = await prisma.creditReportSubmission.findFirst({
    where: { journeyId: j.id },
    orderBy: { submittedAt: "desc" },
    select: { submittedAt: true, round: true },
  });
  const letters = await prisma.journeyDeliverable.findMany({
    where: { journeyId: j.id, status: "approved" },
    orderBy: [{ round: "desc" }, { createdAt: "asc" }],
    select: { id: true, title: true, round: true, kind: true, approvedAt: true },
  });
  const answers = decJson<Questionnaire>(j.answersEnc, j.answersIv, j.answersTag);

  let plan: ClientPlanView | null = null;
  if (j.planStatus === "approved" && j.planId) {
    const row = await prisma.plan.findUnique({ where: { id: j.planId } });
    if (row) {
      const parsed = ClientPlanSchema.safeParse(
        JSON.parse(decryptString({ ciphertext: row.encryptedData, iv: row.iv, authTag: row.authTag }))
      );
      const resources = decJson<ResourceList>(j.resourcesEnc, j.resourcesIv, j.resourcesTag)?.resources ?? [];
      if (parsed.success) plan = toClientView(parsed.data, resources, Boolean(j.statementsAt));
    }
  }

  return (
    <main className={`${serif.variable} ${sans.variable} min-h-screen overflow-x-hidden bg-white font-[family-name:var(--font-sans)] text-[#0f1b33]`}>
      <JourneyView
        token={token}
        firstName={firstName(j.client.fullName)}
        idClubUrl={ID_CLUB_URL}
        freezes={FREEZES.map((f) => ({ ...f }))}
        initial={{
          idClubDone: Boolean(j.idClubAt),
          reportSent: reports > 0,
          freezesDone: parseIdList(j.freezesDone),
          freezeStepDone: Boolean(j.freezeStepAt),
          questionnaireDone: Boolean(j.questionnaireAt),
          goal: (j.goal as Goal | null) ?? null,
          goalLabel: j.goal ? GOALS[j.goal as Goal] : null,
          snapshot: answers?.snapshot ?? null,
          planStatus: j.planStatus,
          actionsDone: parseIdList(j.actionsDone),
        }}
        plan={plan}
        letters={letters.map((l) => ({ id: l.id, title: l.title, round: l.round, kind: l.kind, approvedAt: l.approvedAt?.toISOString() ?? null }))}
        round={j.round}
        lastReport={lastReport ? { at: lastReport.submittedAt.toISOString(), round: lastReport.round } : null}
      />
    </main>
  );
}
