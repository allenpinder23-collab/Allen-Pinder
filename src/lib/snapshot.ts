import { z } from "zod";

/**
 * The Loan-Readiness Snapshot, kept the same as the 7-question version on pinderspg.com/credit-score-guide:
 * same questions, same 0-3 scores, same tiers and wording. Safe to import in client components.
 */

const score = z.enum(["0", "1", "2", "3"]);
export const SnapshotSchema = z.object({
  late: score,
  util: score,
  coll: score,
  inc: score,
  dti: score,
  buf: score,
});
export type Snapshot = z.infer<typeof SnapshotSchema>;
export type SnapshotKey = keyof Snapshot;

export const SNAPSHOT_KEYS: SnapshotKey[] = ["late", "util", "coll", "inc", "dti", "buf"];

export const SNAPSHOT_LABELS: Record<SnapshotKey, string> = {
  late: "Payment history",
  util: "Card balances",
  coll: "Collections",
  inc: "Income on paper",
  dti: "Debt vs income",
  buf: "Savings",
};

export const SNAPSHOT_WORDS = ["Focus here", "Some work", "Solid", "Strong"];

export const SNAPSHOT_QUESTIONS: { key: SnapshotKey; q: string; options: [string, string][] }[] = [
  { key: "late", q: "Late payments in the last 12 months?", options: [["None", "3"], ["One", "2"], ["Two or more", "0"], ["Not sure", "1"]] },
  { key: "util", q: "How much of your card limits do you use?", options: [["Under 10%", "3"], ["10% to 30%", "2"], ["30% to 50%", "1"], ["Over 50%, or no cards", "0"]] },
  { key: "coll", q: "Any collections or charge-offs?", options: [["None", "3"], ["One", "1"], ["Two or more", "0"], ["Haven't checked", "1"]] },
  { key: "inc", q: "Steady income on paper?", options: [["Yes, 2+ years", "3"], ["Under 2 years", "2"], ["Self-employed, no returns yet", "1"], ["Not right now", "0"]] },
  { key: "dti", q: "Monthly debt payments vs income?", options: [["Under 20%", "3"], ["20% to 36%", "2"], ["36% to 43%", "1"], ["Over 43%, or not sure", "0"]] },
  { key: "buf", q: "Emergency savings?", options: [["1+ month of bills", "3"], ["A little", "2"], ["Nothing yet", "0"]] },
];

const LEVERS: Record<SnapshotKey | "keep", string> = {
  late: "Payment history. The biggest factor. Autopay on minimums helps protect it.",
  util: "Card balances. Lower balances can show once reported. No cards? Some card history may help.",
  coll: "Collections. Check each one on all three reports, and ask the collector to validate the debt before you pay. Inaccurate items can be disputed.",
  inc: "Income on paper. Mortgage lenders usually want two years of steady, documented income. Self-employed buyers are often asked for two years of tax returns.",
  dti: "Debt vs income. Lower payments or more documented income both help.",
  buf: "Savings. Even a small cushion helps avoid new late payments.",
  keep: "Keep doing what works. We'll confirm the details on your actual reports.",
};

const GOAL_TEXT: Record<string, string> = { home: "buying a home", car: "financing a car", business: "business funding" };

export function snapshotResult(s: Snapshot, goal: string) {
  const total = SNAPSHOT_KEYS.reduce((t, k) => t + Number(s[k]), 0);
  const pct = Math.round((total / 18) * 100);
  const g = GOAL_TEXT[goal] ?? "your goal";
  const [tier, text] =
    pct >= 75
      ? ["Strong starting point", `A solid foundation for ${g}. Next: we confirm the details on your actual reports.`]
      : pct >= 45
        ? ["Some areas to work on", `Real strengths for ${g}. Next: we check your reports to see which changes matter most.`]
        : ["Foundation first", `A few areas to strengthen before ${g}. Your plan will show you what to do first.`];
  const pri: SnapshotKey[] = ["late", "coll", "util", "dti", "inc", "buf"];
  let top: (SnapshotKey | "keep")[] = [...SNAPSHOT_KEYS]
    .sort((a, b) => Number(s[a]) - Number(s[b]) || pri.indexOf(a) - pri.indexOf(b))
    .filter((k) => Number(s[k]) < 3)
    .slice(0, 2);
  if (!top.length) top = ["keep"];
  return {
    tier,
    text,
    bars: SNAPSHOT_KEYS.map((k) => ({ key: k, label: SNAPSHOT_LABELS[k], score: Number(s[k]), word: SNAPSHOT_WORDS[Number(s[k])] })),
    levers: top.map((k) => LEVERS[k]),
  };
}
