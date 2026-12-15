import type { ClientPlan } from "./types";
import type { Resource } from "./journey";

/** What a client sees on their plan page. Built from the advisor-approved plan, minus internal notes. */
export interface ClientPlanView {
  scoreRange: string;
  scoreSource: string;
  summary: string;
  factors: { label: string; rating: string; currentState: string; actions: string[] }[];
  items: { creditor: string; issue: string; plan: string; notes: string; bureaus: string[] }[];
  months: { month: number; theme: string; milestone: string; budgetFocus: string; actions: { id: string; text: string }[] }[];
  budget: null | {
    income: number;
    expenses: number;
    cashFlow: number;
    strategy: string;
    payoff: { creditor: string; payment: number; balance: number }[];
  };
  resources: Omit<Resource, "include">[];
  disclaimers: string[];
}

const FACTOR_LABELS: Record<string, string> = {
  payment_history: "Paying on time",
  credit_utilization: "How much of your limits you use",
  credit_age: "Age of your accounts",
  credit_mix: "Mix of account types",
  new_credit_inquiries: "New applications",
  total_accounts: "Number of accounts",
};

const ISSUE_LABELS: Record<string, string> = {
  late_payment: "Late payment",
  collection: "Collection",
  charge_off: "Charge-off",
  high_utilization: "High balance",
  hard_inquiry: "Hard inquiry",
  public_record: "Public record",
  repossession: "Repossession",
  bankruptcy: "Bankruptcy",
  duplicate_account: "Possible duplicate",
  incorrect_information: "Information that may be wrong",
  other: "Item to review",
};

const STRATEGY_LABELS: Record<string, string> = {
  dispute_inaccuracy: "Ask the bureaus to check details that look wrong",
  goodwill_adjustment: "Ask the lender for a goodwill adjustment",
  debt_validation: "Ask the collector to prove the debt",
  pay_for_delete_negotiation: "Negotiate before paying",
  settle_and_document: "Settle it and keep proof",
  wait_for_reaging_off: "Let it age off on its own date",
  no_action_accurate_and_recent: "Keep paying on time; it fades with time",
};

/** Drops wording that names a points target, a guarantee, or "credit repair" (PPG client-copy rules). */
function clientSafe(text: string): boolean {
  return !/\b\d{2,3}[- ]?points?\b|\+\s?\d{2,3}\b|guarantee|credit repair/i.test(text);
}

export function toClientView(plan: ClientPlan, resources: Resource[], hasStatements: boolean): ClientPlanView {
  return {
    scoreRange: plan.currentScoreEstimate.range,
    scoreSource: plan.currentScoreEstimate.source,
    summary: plan.executiveSummary,
    factors: plan.creditFactors.map((f) => ({
      label: FACTOR_LABELS[f.factor] ?? f.factor,
      rating: f.rating,
      currentState: f.currentState,
      actions: f.actionsToImprove,
    })),
    items: plan.negativeItems.map((n) => ({
      creditor: n.creditor,
      issue: ISSUE_LABELS[n.issueType] ?? "Item to review",
      plan: STRATEGY_LABELS[n.recommendedStrategy] ?? "Review with your advisor",
      notes: n.strategyNotes,
      bureaus: n.bureausReporting,
    })),
    months: [...plan.sixMonthPlan]
      .sort((a, b) => a.month - b.month)
      .map((m) => ({
        month: m.month,
        theme: m.theme,
        milestone: m.expectedMilestone,
        budgetFocus: m.budgetFocus,
        actions: m.targetActions.map((text, i) => ({ id: `m${m.month}a${i + 1}`, text })),
      })),
    budget: hasStatements
      ? {
          income: plan.totalMonthlyIncome,
          expenses: plan.totalMonthlyExpenses,
          cashFlow: plan.monthlyCashFlow,
          strategy: plan.payoffStrategyRationale,
          payoff: [...plan.debtPayoffPlan]
            .sort((a, b) => a.payoffOrderRank - b.payoffOrderRank)
            .map((d) => ({ creditor: d.creditor, payment: d.recommendedMonthlyPayment, balance: d.balance })),
        }
      : null,
    resources: resources
      .filter((r) => r.include)
      .map((r) => ({
        id: r.id,
        title: r.title,
        provider: r.provider,
        type: r.type,
        scope: r.scope,
        whatItIs: r.whatItIs,
        whyItFits: r.whyItFits,
        eligibility: r.eligibility,
        amount: r.amount,
        deadline: r.deadline,
        url: r.url,
      })),
    disclaimers: plan.disclaimers.filter(clientSafe),
  };
}
