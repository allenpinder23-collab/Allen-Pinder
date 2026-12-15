"use client";

import { useState } from "react";
import type { Snapshot } from "@/lib/snapshot";

type Goal = "home" | "car" | "business";
type Answers = Record<string, string | string[]>;

const GOAL_OPTIONS: { id: Goal; title: string; sub: string }[] = [
  { id: "home", title: "Buy a home", sub: "Get mortgage-ready" },
  { id: "car", title: "Buy a car", sub: "Better rate, better terms" },
  { id: "business", title: "Fund my business", sub: "Credit, grants and capital" },
];

const field =
  "mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base focus:border-[#b8902f] focus:outline-none";
const MAX_STATEMENT_BYTES = 3.8 * 1024 * 1024;

function Select({
  label,
  name,
  value,
  onChange,
  options,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (name: string, v: string) => void;
  options: [string, string][];
}) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <select className={field} name={name} value={value} onChange={(e) => onChange(name, e.target.value)}>
        <option value="">Choose one</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

function Text({
  label,
  name,
  value,
  onChange,
  type = "text",
  placeholder,
  inputMode,
  autoComplete,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (name: string, v: string) => void;
  type?: string;
  placeholder?: string;
  inputMode?: "numeric" | "text";
  autoComplete?: string;
}) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <input
        className={field}
        type={type}
        name={name}
        autoComplete={autoComplete ?? "off"}
        inputMode={inputMode}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(name, e.target.value)}
      />
    </label>
  );
}

const STATES: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO", connecticut: "CT",
  delaware: "DE", "district of columbia": "DC", florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID", illinois: "IL",
  indiana: "IN", iowa: "IA", kansas: "KS", kentucky: "KY", louisiana: "LA", maine: "ME", maryland: "MD",
  massachusetts: "MA", michigan: "MI", minnesota: "MN", mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE",
  nevada: "NV", "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM", "new york": "NY", "north carolina": "NC",
  "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR", pennsylvania: "PA", "rhode island": "RI",
  "south carolina": "SC", "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT", vermont: "VT", virginia: "VA",
  washington: "WA", "west virginia": "WV", wisconsin: "WI", wyoming: "WY", "puerto rico": "PR",
};

/** Phone autofill may give "Ohio" or "OH"; keep the 2-letter code. */
function toStateCode(val: string): string {
  const full = STATES[val.trim().toLowerCase()];
  return full ?? val.replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 2);
}

const REQUIRED = ["city", "state", "zip", "householdSize", "incomeRange", "employment", "military", "timeline", "savingsOnHand"];

export default function Questionnaire({
  token,
  onDone,
  presetGoal,
  snapshot,
}: {
  token: string;
  onDone: () => void;
  presetGoal?: Goal;
  snapshot?: Snapshot;
}) {
  const [goal, setGoal] = useState<Goal | null>(presetGoal ?? null);
  const [a, setA] = useState<Answers>({ state: "OH" });
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const v = (k: string) => (typeof a[k] === "string" ? (a[k] as string) : "");
  const set = (k: string, val: string) => setA((p) => ({ ...p, [k]: val }));
  const ownership = (Array.isArray(a.ownership) ? a.ownership : []) as string[];

  async function submit() {
    setError(null);
    if (!goal) return setError("Pick your goal first.");
    const missing = REQUIRED.filter((k) => !v(k));
    if (missing.length) return setError("Please answer every question in the first section.");
    if (!/^\d{5}$/.test(v("zip"))) return setError("Please enter a 5-digit ZIP code.");
    if (files.reduce((s, f) => s + f.size, 0) > MAX_STATEMENT_BYTES) {
      return setError("Those statements are too large together. Send 1 or 2, or skip them for now.");
    }

    const answers: Record<string, unknown> = { goal, ...(snapshot ? { snapshot } : {}) };
    for (const [k, val] of Object.entries(a)) {
      if (Array.isArray(val) ? val.length : val !== "") answers[k] = val;
    }
    for (const k of ["monthlyCanSave", "targetHomePrice", "monthlyRent", "carBudget", "fundingNeeded"]) {
      if (typeof answers[k] === "string") answers[k] = Number(String(answers[k]).replace(/[^0-9.]/g, "")) || undefined;
    }

    const form = new FormData();
    form.append("answers", JSON.stringify(answers));
    files.forEach((f) => form.append("statements", f));

    setBusy(true);
    try {
      const res = await fetch(`/api/journey/${token}/questionnaire`, { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="space-y-6"
      autoComplete="on"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div hidden={Boolean(presetGoal)}>
        <p className="font-semibold text-[#0d2147]">What do you want to get ready for?</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {GOAL_OPTIONS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setGoal(g.id)}
              aria-pressed={goal === g.id}
              className={`rounded-xl border-2 p-4 text-left transition-colors ${
                goal === g.id ? "border-[#b8902f] bg-[#fbf6e9]" : "border-slate-200"
              }`}
            >
              <span className="block font-[family-name:var(--font-serif)] text-lg font-bold text-[#0d2147]">{g.title}</span>
              <span className="block text-sm text-slate-500">{g.sub}</span>
            </button>
          ))}
        </div>
      </div>

      {goal && (
        <>
          <fieldset className="space-y-4">
            <legend className="font-semibold text-[#0d2147]">About you</legend>
            <div className="grid grid-cols-6 gap-3">
              <div className="col-span-6 sm:col-span-3">
                <Text label="City" name="city" value={v("city")} onChange={set} autoComplete="address-level2" />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <Text
                  label="State"
                  name="state"
                  value={v("state")}
                  onChange={(k, val) => set(k, toStateCode(val))}
                  autoComplete="address-level1"
                />
              </div>
              <div className="col-span-4 sm:col-span-2">
                <Text
                  label="ZIP"
                  name="zip"
                  value={v("zip")}
                  onChange={(k, val) => set(k, val.replace(/\D/g, "").slice(0, 5))}
                  inputMode="numeric"
                  autoComplete="postal-code"
                />
              </div>
            </div>
            <Select
              label="People in your household"
              name="householdSize"
              value={v("householdSize")}
              onChange={set}
              options={[["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"], ["6", "6 or more"]]}
            />
            <Select
              label="Household income before taxes, per year"
              name="incomeRange"
              value={v("incomeRange")}
              onChange={set}
              options={[
                ["under_30k", "Under $30,000"],
                ["30_50k", "$30,000 to $50,000"],
                ["50_75k", "$50,000 to $75,000"],
                ["75_100k", "$75,000 to $100,000"],
                ["100_150k", "$100,000 to $150,000"],
                ["over_150k", "Over $150,000"],
              ]}
            />
            <Select
              label="How you earn your income"
              name="employment"
              value={v("employment")}
              onChange={set}
              options={[
                ["w2", "Paycheck from an employer (W-2)"],
                ["self_employed", "Self-employed or 1099"],
                ["both", "Both"],
                ["retired", "Retired"],
                ["not_working", "Not working right now"],
              ]}
            />
            <Select
              label="Military connection"
              name="military"
              value={v("military")}
              onChange={set}
              options={[
                ["none", "None"],
                ["veteran", "Veteran"],
                ["active_duty", "Active duty"],
                ["military_spouse", "Military spouse"],
              ]}
            />
            <Select
              label="When do you want to be ready?"
              name="timeline"
              value={v("timeline")}
              onChange={set}
              options={[
                ["0_3", "Within 3 months"],
                ["3_6", "3 to 6 months"],
                ["6_12", "6 to 12 months"],
                ["12_plus", "More than a year"],
              ]}
            />
            <Select
              label="Savings you have now"
              name="savingsOnHand"
              value={v("savingsOnHand")}
              onChange={set}
              options={[
                ["under_500", "Under $500"],
                ["500_2k", "$500 to $2,000"],
                ["2k_5k", "$2,000 to $5,000"],
                ["5k_15k", "$5,000 to $15,000"],
                ["over_15k", "Over $15,000"],
              ]}
            />
            <Text
              label="About how much could you set aside each month? (optional)"
              name="monthlyCanSave"
              value={v("monthlyCanSave")}
              onChange={set}
              inputMode="numeric"
              placeholder="$"
            />
          </fieldset>

          {goal === "home" && (
            <fieldset className="space-y-4">
              <legend className="font-semibold text-[#0d2147]">Your home goal</legend>
              <Select label="First-time home buyer?" name="firstTimeBuyer" value={v("firstTimeBuyer")} onChange={set} options={[["yes", "Yes"], ["no", "No"]]} />
              <Text label="Price range you have in mind (optional)" name="targetHomePrice" value={v("targetHomePrice")} onChange={set} inputMode="numeric" placeholder="$" />
              <Select
                label="Where you live now"
                name="currentHousing"
                value={v("currentHousing")}
                onChange={set}
                options={[["renting", "Renting"], ["family", "With family or friends"], ["own", "I own a home"], ["other", "Other"]]}
              />
              <Text label="Monthly rent, if renting (optional)" name="monthlyRent" value={v("monthlyRent")} onChange={set} inputMode="numeric" placeholder="$" />
            </fieldset>
          )}

          {goal === "car" && (
            <fieldset className="space-y-4">
              <legend className="font-semibold text-[#0d2147]">Your car goal</legend>
              <Select label="New or used?" name="carType" value={v("carType")} onChange={set} options={[["new", "New"], ["used", "Used"], ["either", "Either"]]} />
              <Text label="Budget for the car (optional)" name="carBudget" value={v("carBudget")} onChange={set} inputMode="numeric" placeholder="$" />
              <Select label="Do you have a car loan now?" name="hasAutoLoan" value={v("hasAutoLoan")} onChange={set} options={[["yes", "Yes"], ["no", "No"]]} />
            </fieldset>
          )}

          {goal === "business" && (
            <fieldset className="space-y-4">
              <legend className="font-semibold text-[#0d2147]">Your business</legend>
              <Select
                label="How long has it been running?"
                name="businessStage"
                value={v("businessStage")}
                onChange={set}
                options={[["idea", "Just an idea"], ["under_1", "Under 1 year"], ["1_2", "1 to 2 years"], ["2_plus", "Over 2 years"]]}
              />
              <Select
                label="Business type"
                name="entityType"
                value={v("entityType")}
                onChange={set}
                options={[["none", "Not registered yet"], ["sole_prop", "Sole proprietor"], ["llc", "LLC"], ["corp", "Corporation"]]}
              />
              <Text label="What does the business do?" name="industry" value={v("industry")} onChange={set} />
              <Select
                label="Yearly revenue"
                name="annualRevenue"
                value={v("annualRevenue")}
                onChange={set}
                options={[["none", "None yet"], ["under_50k", "Under $50,000"], ["50_250k", "$50,000 to $250,000"], ["250k_1m", "$250,000 to $1M"], ["over_1m", "Over $1M"]]}
              />
              <Text label="How much funding do you need? (optional)" name="fundingNeeded" value={v("fundingNeeded")} onChange={set} inputMode="numeric" placeholder="$" />
              <Text label="What would you use it for?" name="useOfFunds" value={v("useOfFunds")} onChange={set} />
              <div>
                <p className="text-sm font-medium text-slate-700">Is the business at least 51% owned by a (tick any)</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {[["woman", "Woman"], ["minority", "Minority"], ["veteran", "Veteran"], ["disabled", "Person with a disability"]].map(([id, l]) => {
                    const on = ownership.includes(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          setA((p) => ({ ...p, ownership: on ? ownership.filter((x) => x !== id) : [...ownership, id] }))
                        }
                        className={`rounded-full border px-3 py-1.5 text-sm ${on ? "border-[#b8902f] bg-[#fbf6e9] font-semibold" : "border-slate-300"}`}
                      >
                        {l}
                      </button>
                    );
                  })}
                </div>
              </div>
            </fieldset>
          )}

          <fieldset className="space-y-3">
            <legend className="font-semibold text-[#0d2147]">Optional: your last 1 to 3 bank statements</legend>
            <p className="text-sm text-slate-600">
              PDFs from your bank let us build your budget too. You can skip this and send them later.
            </p>
            <input
              type="file"
              accept="application/pdf"
              multiple
              onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 3))}
              className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#0d2147] file:px-4 file:py-2 file:text-sm file:font-medium file:text-white"
            />
            {files.length > 0 && <p className="text-xs text-slate-500">{files.map((f) => f.name).join(", ")}</p>}
          </fieldset>

          <label className="block text-sm font-medium text-slate-700">
            Anything else we should know? (optional)
            <textarea className={field} rows={3} value={v("notes")} onChange={(e) => set("notes", e.target.value)} />
          </label>

          {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</div>}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-[#0d2147] px-4 py-3.5 text-base font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Sending…" : "Send my answers"}
          </button>
        </>
      )}
    </form>
  );
}
