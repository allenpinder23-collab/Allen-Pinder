import { z } from "zod";
import { prisma } from "./db";
import { decryptString, encryptString, generateToken, sha256Hex } from "./crypto";
import { SNAPSHOT_LABELS, SNAPSHOT_WORDS, SnapshotSchema, type Snapshot } from "./snapshot";

/** A client's journey link stays open for 6 months (Allen, Dec 15, 2026). */
export const JOURNEY_TTL_MS = 183 * 24 * 60 * 60 * 1000;

export const ID_CLUB_URL = "https://myidclub.link/wealthwithap";

/** The five smaller consumer reporting companies on the freeze checklist. */
export const FREEZES = [
  {
    id: "lexis",
    name: "LexisNexis Risk Solutions (includes SageStream)",
    what: "Used for identity checks, insurance and some lenders. One freeze here also covers SageStream.",
    url: "https://consumer.risk.lexisnexis.com/freeze",
    contact: "Phone 888-395-0277",
  },
  {
    id: "innovis",
    name: "Innovis",
    what: "The 4th credit bureau. Some lenders and card companies check it. Your PIN arrives by mail.",
    url: "https://www.innovis.com/personal/securityFreeze",
    contact: "",
  },
  {
    id: "chex",
    name: "ChexSystems",
    what: "Banks check it when you open a checking or savings account. Lift it before opening a new account.",
    url: "https://www.chexsystems.com/security-freeze/information",
    contact: "",
  },
  {
    id: "nctue",
    name: "NCTUE (telecom and utilities)",
    what: "Phone, cable, internet and utility companies check it. Lifting can take up to 3 business days.",
    url: "https://nctue.com/consumer/",
    contact: "Phone 1-866-349-5355",
  },
  {
    id: "clarity",
    name: "Clarity Services (an Experian company)",
    what: "Used by short-term, installment and title lenders.",
    url: "https://www.clarityservices.com/support/security-freeze/",
    contact: "Phone 866-390-3118",
  },
] as const;
export const FREEZE_IDS = FREEZES.map((f) => f.id) as string[];

// ---------------------------------------------------------------------------
// Goal questionnaire
// ---------------------------------------------------------------------------

export const GOALS = {
  home: "Buy a home",
  car: "Buy a car",
  business: "Fund my business",
} as const;
export type Goal = keyof typeof GOALS;

const money = z.coerce.number().min(0).max(100_000_000).optional();

export const QuestionnaireSchema = z.object({
  goal: z.enum(["home", "car", "business"]),
  city: z.string().trim().min(1).max(80),
  state: z.string().trim().length(2).transform((s) => s.toUpperCase()),
  zip: z.string().trim().regex(/^\d{5}$/),
  householdSize: z.coerce.number().int().min(1).max(20),
  incomeRange: z.enum(["under_30k", "30_50k", "50_75k", "75_100k", "100_150k", "over_150k"]),
  employment: z.enum(["w2", "self_employed", "both", "retired", "not_working"]),
  military: z.enum(["none", "veteran", "active_duty", "military_spouse"]),
  timeline: z.enum(["0_3", "3_6", "6_12", "12_plus"]),
  savingsOnHand: z.enum(["under_500", "500_2k", "2k_5k", "5k_15k", "over_15k"]),
  monthlyCanSave: money,
  // Home
  firstTimeBuyer: z.enum(["yes", "no"]).optional(),
  targetHomePrice: money,
  currentHousing: z.enum(["renting", "family", "own", "other"]).optional(),
  monthlyRent: money,
  // Car
  carType: z.enum(["new", "used", "either"]).optional(),
  carBudget: money,
  hasAutoLoan: z.enum(["yes", "no"]).optional(),
  // Business
  businessStage: z.enum(["idea", "under_1", "1_2", "2_plus"]).optional(),
  entityType: z.enum(["none", "sole_prop", "llc", "corp"]).optional(),
  industry: z.string().trim().max(120).optional(),
  annualRevenue: z.enum(["none", "under_50k", "50_250k", "250k_1m", "over_1m"]).optional(),
  fundingNeeded: money,
  useOfFunds: z.string().trim().max(500).optional(),
  ownership: z.array(z.enum(["woman", "minority", "veteran", "disabled"])).max(4).optional(),
  // Anything else
  notes: z.string().trim().max(1000).optional(),
  // Loan-Readiness Snapshot answers (same 0-3 scale as pinderspg.com). Self-reported, before we read the report.
  snapshot: SnapshotSchema.optional(),
});
export type Questionnaire = z.infer<typeof QuestionnaireSchema>;

const LABELS: Record<string, Record<string, string>> = {
  incomeRange: {
    under_30k: "under $30,000",
    "30_50k": "$30,000 to $50,000",
    "50_75k": "$50,000 to $75,000",
    "75_100k": "$75,000 to $100,000",
    "100_150k": "$100,000 to $150,000",
    over_150k: "over $150,000",
  },
  employment: {
    w2: "W-2 employee",
    self_employed: "self-employed / 1099",
    both: "W-2 plus self-employed income",
    retired: "retired",
    not_working: "not working right now",
  },
  military: { none: "no military service", veteran: "veteran", active_duty: "active duty", military_spouse: "military spouse" },
  timeline: { "0_3": "within 3 months", "3_6": "in 3 to 6 months", "6_12": "in 6 to 12 months", "12_plus": "more than a year out" },
  savingsOnHand: {
    under_500: "under $500",
    "500_2k": "$500 to $2,000",
    "2k_5k": "$2,000 to $5,000",
    "5k_15k": "$5,000 to $15,000",
    over_15k: "over $15,000",
  },
  businessStage: { idea: "idea stage, not started", under_1: "under 1 year in business", "1_2": "1 to 2 years", "2_plus": "over 2 years" },
  annualRevenue: { none: "no revenue yet", under_50k: "under $50,000", "50_250k": "$50,000 to $250,000", "250k_1m": "$250,000 to $1M", over_1m: "over $1M" },
};

const usd = (n?: number) => (n === undefined ? undefined : `$${Math.round(n).toLocaleString("en-US")}`);

/** Plain-English profile used both in the plan prompt and the resource search. Contains no SSN or account numbers. */
export function profileText(q: Questionnaire): string {
  const lines = [
    `Goal: ${GOALS[q.goal]} (${LABELS.timeline[q.timeline]})`,
    `Location: ${q.city}, ${q.state} ${q.zip}`,
    `Household size: ${q.householdSize}`,
    `Household income: ${LABELS.incomeRange[q.incomeRange]}; ${LABELS.employment[q.employment]}`,
    `Military: ${LABELS.military[q.military]}`,
    `Savings on hand: ${LABELS.savingsOnHand[q.savingsOnHand]}${q.monthlyCanSave ? `; can set aside about ${usd(q.monthlyCanSave)} a month` : ""}`,
  ];
  if (q.goal === "home") {
    lines.push(
      `First-time buyer: ${q.firstTimeBuyer ?? "not said"}; target price ${usd(q.targetHomePrice) ?? "not said"}; living situation ${q.currentHousing ?? "not said"}${q.monthlyRent ? `, rent ${usd(q.monthlyRent)}/mo` : ""}`
    );
  }
  if (q.goal === "car") {
    lines.push(`Car: ${q.carType ?? "either"}; budget ${usd(q.carBudget) ?? "not said"}; current auto loan ${q.hasAutoLoan ?? "not said"}`);
  }
  if (q.goal === "business") {
    lines.push(
      `Business: ${q.businessStage ? LABELS.businessStage[q.businessStage] : "stage not said"}; entity ${q.entityType ?? "not said"}; industry ${q.industry || "not said"}; revenue ${q.annualRevenue ? LABELS.annualRevenue[q.annualRevenue] : "not said"}`,
      `Funding needed: ${usd(q.fundingNeeded) ?? "not said"}; use of funds: ${q.useOfFunds || "not said"}; ownership: ${q.ownership?.length ? q.ownership.join(", ") + "-owned" : "none listed"}`
    );
  }
  if (q.snapshot) {
    const parts = (Object.keys(SNAPSHOT_LABELS) as (keyof Snapshot)[]).map(
      (k) => `${SNAPSHOT_LABELS[k]}: ${SNAPSHOT_WORDS[Number(q.snapshot![k])]}`
    );
    lines.push(`Client's own Snapshot answers (self-reported, check against the report): ${parts.join("; ")}`);
  }
  if (q.notes) lines.push(`Client notes: ${q.notes}`);
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Resources found for a client
// ---------------------------------------------------------------------------

export const ResourceSchema = z.object({
  id: z.string(),
  title: z.string(),
  provider: z.string(),
  type: z.enum([
    "down_payment_assistance",
    "homebuyer_class",
    "housing_counseling",
    "grant",
    "loan_program",
    "credit_builder",
    "free_tool",
    "business_support",
    "other",
  ]),
  scope: z.enum(["local", "state", "national"]),
  whatItIs: z.string(),
  whyItFits: z.string(),
  eligibility: z.string(),
  amount: z.string().optional(),
  deadline: z.string().optional(),
  url: z.string().url(),
  include: z.boolean().default(true),
});
export type Resource = z.infer<typeof ResourceSchema>;

export const ResourceListSchema = z.object({
  resources: z.array(ResourceSchema),
  droppedNote: z.string().optional(),
  searchedAt: z.string(),
});
export type ResourceList = z.infer<typeof ResourceListSchema>;

// ---------------------------------------------------------------------------
// Encryption helpers for JSON columns
// ---------------------------------------------------------------------------

export function encJson(value: unknown) {
  const e = encryptString(JSON.stringify(value));
  return { enc: e.ciphertext, iv: e.iv, tag: e.authTag };
}

export function decJson<T>(enc: string | null, iv: string | null, tag: string | null): T | null {
  if (!enc || !iv || !tag) return null;
  return JSON.parse(decryptString({ ciphertext: enc, iv, authTag: tag })) as T;
}

export function parseIdList(s: string): string[] {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Links
// ---------------------------------------------------------------------------

/** Creates a client's journey link, turning off any earlier link. Returns the raw token (shown once). */
export async function createJourney(clientId: string, createdById: string) {
  const token = generateToken(32);
  const now = new Date();
  await prisma.clientJourney.updateMany({ where: { clientId, revokedAt: null }, data: { revokedAt: now } });
  const journey = await prisma.clientJourney.create({
    data: { clientId, createdById, tokenHash: sha256Hex(token), expiresAt: new Date(now.getTime() + JOURNEY_TTL_MS) },
  });
  return { token, journey };
}

/** Looks up a live journey by its raw token. */
export async function findJourney(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return { ok: false as const, reason: "not_found" as const };
  const journey = await prisma.clientJourney.findUnique({
    where: { tokenHash: sha256Hex(token) },
    include: { client: { select: { id: true, fullName: true } } },
  });
  if (!journey || journey.revokedAt) return { ok: false as const, reason: "not_found" as const };
  if (journey.expiresAt < new Date()) return { ok: false as const, reason: "expired" as const };
  return { ok: true as const, journey };
}

export function firstName(fullName: string): string {
  return fullName.replace(/\(.*?\)/g, "").trim().split(/\s+/)[0] ?? "";
}

export function journeyUrl(base: string, token: string): string {
  return `${base.replace(/\/+$/, "")}/my-plan/${token}`;
}

// ---------------------------------------------------------------------------
// Rounds: when the client mailed each round's letters, and when to ask for a new report
// ---------------------------------------------------------------------------

/** Days after mailing before we ask for a fresh report (bureaus have 30 days, plus mail time). */
export const NEXT_REPORT_AFTER_DAYS = 35;

export function parseMailed(raw: string | null | undefined): Record<string, string> {
  try {
    const v = JSON.parse(raw || "{}");
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    return Object.fromEntries(
      Object.entries(v).filter(([k, d]) => /^\d{1,2}$/.test(k) && typeof d === "string" && !Number.isNaN(Date.parse(d)))
    ) as Record<string, string>;
  } catch {
    return {};
  }
}

export function nextReportDate(mailedIso: string): Date {
  return new Date(new Date(mailedIso).getTime() + NEXT_REPORT_AFTER_DAYS * 24 * 60 * 60 * 1000);
}
