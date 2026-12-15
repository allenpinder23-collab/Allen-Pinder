import { prisma } from "./db";
import { GOALS, type Goal, nextReportDate, parseMailed, parseIdList, FREEZE_IDS } from "./journey";

/** What needs Allen across every client journey, most urgent first. No report contents here. */

export type QueueItem = {
  clientId: string;
  clientName: string;
  kind: "letters_waiting" | "plan_waiting" | "plan_failed" | "report_not_picked_up" | "link_expiring" | "report_overdue";
  urgency: 1 | 2 | 3; // 1 = needs Allen now
  title: string;
  detail: string;
  since: Date;
};

export type JourneyStage = {
  clientId: string;
  clientName: string;
  stage: string;
  round: number;
  goal: string | null;
  updatedAt: Date;
};

const DAY = 24 * 60 * 60 * 1000;

export async function loadQueue(now = new Date()): Promise<{ items: QueueItem[]; journeys: JourneyStage[] }> {
  const journeys = await prisma.clientJourney.findMany({
    where: { revokedAt: null, expiresAt: { gt: now } },
    include: {
      client: { select: { id: true, fullName: true } },
      deliverables: { select: { status: true, round: true, kind: true, createdAt: true } },
      submissions: { orderBy: { submittedAt: "desc" }, select: { submittedAt: true, downloadedAt: true, purgedAt: true, round: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  const items: QueueItem[] = [];
  const stages: JourneyStage[] = [];

  for (const j of journeys) {
    const base = { clientId: j.client.id, clientName: j.client.fullName };
    const pending = j.deliverables.filter((d) => d.status === "pending");
    if (pending.length) {
      items.push({
        ...base,
        kind: "letters_waiting",
        urgency: 1,
        title: `${pending.length} letter${pending.length === 1 ? "" : "s"} waiting for your OK`,
        detail: `Round ${Math.max(...pending.map((d) => d.round))}. Read each one, then Approve for client.`,
        since: new Date(Math.min(...pending.map((d) => d.createdAt.getTime()))),
      });
    }
    if (j.planStatus === "ready_for_review") {
      items.push({ ...base, kind: "plan_waiting", urgency: 1, title: "Plan ready for your review", detail: "Check the plan and resources, then approve.", since: j.updatedAt });
    }
    if (j.planStatus === "failed") {
      items.push({ ...base, kind: "plan_failed", urgency: 2, title: "Plan build needs attention", detail: j.planError ?? "", since: j.updatedAt });
    }
    const waiting = j.submissions.find((s) => !s.downloadedAt && !s.purgedAt);
    if (waiting && now.getTime() - waiting.submittedAt.getTime() > DAY) {
      items.push({
        ...base,
        kind: "report_not_picked_up",
        urgency: 2,
        title: `Round ${waiting.round} report not picked up yet`,
        detail: "Sent over a day ago. The back office hasn't collected it. It is removed after 14 days.",
        since: waiting.submittedAt,
      });
    }
    const mailed = parseMailed(j.mailedRounds);
    const mailedThis = mailed[String(j.round)];
    const latest = j.submissions[0];
    if (mailedThis && nextReportDate(mailedThis).getTime() + 10 * DAY < now.getTime() && (!latest || latest.round <= j.round)) {
      items.push({
        ...base,
        kind: "report_overdue",
        urgency: 3,
        title: `Round ${j.round + 1} report is late`,
        detail: `Letters mailed ${new Date(mailedThis).toLocaleDateString("en-US")}. A friendly nudge may help.`,
        since: nextReportDate(mailedThis),
      });
    }
    if (j.expiresAt.getTime() - now.getTime() < 14 * DAY) {
      items.push({ ...base, kind: "link_expiring", urgency: 3, title: "Client link expires soon", detail: `Ends ${j.expiresAt.toLocaleDateString("en-US")}. Make a new link if they're still working.`, since: j.expiresAt });
    }

    const lettersOut = j.deliverables.some((d) => d.round === j.round && d.kind === "letter" && d.status === "approved");
    const stage = !j.submissions.length
      ? "Waiting for report"
      : !j.questionnaireAt
        ? j.freezeStepAt || parseIdList(j.freezesDone).length === FREEZE_IDS.length
          ? "Doing the Snapshot"
          : "On freezes"
        : pending.length
          ? "Letters waiting for you"
          : lettersOut
            ? mailedThis
              ? `Mailed round ${j.round}`
              : `Round ${j.round} letters ready`
            : `Round ${j.round} in the back office`;
    stages.push({ ...base, stage, round: j.round, goal: j.goal ? GOALS[j.goal as Goal] : null, updatedAt: j.updatedAt });
  }

  items.sort((a, b) => a.urgency - b.urgency || a.since.getTime() - b.since.getTime());
  return { items, journeys: stages };
}
