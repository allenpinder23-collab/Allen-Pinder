"use client";

import { useState } from "react";
import IntakeForm from "@/components/IntakeForm";
import type { ClientPlanView } from "@/lib/planView";

export type PortalLetter = { id: string; title: string; round: number; kind: string; approvedAt: string | null };

const GOLD = "#b8902f";

const RATING_STYLE: Record<string, string> = {
  excellent: "bg-emerald-100 text-emerald-800",
  good: "bg-emerald-50 text-emerald-700",
  fair: "bg-amber-50 text-amber-800",
  poor: "bg-orange-100 text-orange-800",
  critical: "bg-red-100 text-red-800",
};
const RATING_ORDER = ["critical", "poor", "fair", "good", "excellent"];

const RESOURCE_TYPE: Record<string, string> = {
  down_payment_assistance: "Down payment help",
  homebuyer_class: "Homebuyer class",
  housing_counseling: "Free housing counseling",
  grant: "Grant",
  loan_program: "Loan program",
  credit_builder: "Credit builder",
  free_tool: "Free tool",
  business_support: "Business support",
  other: "Resource",
};

// Same as NEXT_REPORT_AFTER_DAYS in lib/journey (kept here so this client file has no server imports).
const NEXT_REPORT_DAYS = 35;

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

type Tab = "recap" | "letters" | "report" | "plan" | "resources" | "update";

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: GOLD }}>
      {children}
    </p>
  );
}

function H2({ children }: { children: React.ReactNode }) {
  return <h2 className="mt-1 font-[family-name:var(--font-serif)] text-2xl font-bold text-[#0d2147]">{children}</h2>;
}

/** The client's mini portal: recap and advice, their credit report, the 6-month plan, and resources. */
export default function Portal({
  token,
  firstName,
  plan: maybePlan,
  letters,
  round,
  mailed: initialMailed,
  lastReport,
  initialDone,
  goalLabel,
}: {
  token: string;
  firstName: string;
  plan: ClientPlanView | null;
  letters: PortalLetter[];
  round: number;
  mailed: Record<string, string>;
  lastReport: { at: string; round: number } | null;
  initialDone: string[];
  goalLabel: string | null;
}) {
  // Without a plan yet, the plan tabs are hidden and an empty plan keeps the code below simple.
  const plan: ClientPlanView = maybePlan ?? {
    scoreRange: "", scoreSource: "", summary: "", factors: [], items: [], months: [], budget: null, resources: [], disclaimers: [],
  };
  const hasPlan = maybePlan !== null;
  const [tab, setTab] = useState<Tab>(hasPlan ? "recap" : "letters");
  const [sentRound, setSentRound] = useState<number | null>(null);
  const lettersThisRound = letters.some((l) => l.round === round && l.kind === "letter");
  const [mailed, setMailed] = useState<Record<string, string>>(initialMailed);
  const mailedThis = mailed[String(round)];
  const nextReport = mailedThis ? new Date(new Date(mailedThis).getTime() + NEXT_REPORT_DAYS * 86_400_000) : null;
  const [now] = useState(() => Date.now());
  const reportDue = nextReport !== null && nextReport.getTime() <= now;

  function markMailed(r: number, done: boolean) {
    setMailed((m) => {
      const next = { ...m };
      if (done) next[String(r)] = next[String(r)] ?? new Date().toISOString();
      else delete next[String(r)];
      return next;
    });
    fetch(`/api/journey/${token}/progress`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mailed: { round: r, done } }),
    }).catch(() => undefined);
  }
  const [done, setDone] = useState<string[]>(initialDone);
  const [month, setMonth] = useState<number>(() => {
    const firstOpen = plan.months.find((m) => m.actions.some((a) => !initialDone.includes(a.id)));
    return firstOpen?.month ?? 1;
  });

  function toggle(id: string) {
    const next = done.includes(id) ? done.filter((x) => x !== id) : [...done, id];
    setDone(next);
    fetch(`/api/journey/${token}/progress`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actionsDone: next }),
    }).catch(() => undefined);
  }

  const totalActions = plan.months.reduce((s, m) => s + m.actions.length, 0);
  const groups = (["local", "state", "national"] as const)
    .map((scope) => ({ scope, items: plan.resources.filter((r) => r.scope === scope) }))
    .filter((g) => g.items.length);
  const current = plan.months.find((m) => m.month === month) ?? plan.months[0];
  const focus = [...plan.factors]
    .sort((a, b) => RATING_ORDER.indexOf(a.rating) - RATING_ORDER.indexOf(b.rating))
    .filter((f) => f.actions.length)
    .slice(0, 3);

  const tabs: [Tab, string][] = [
    ...(hasPlan ? ([["recap", "Recap"]] as [Tab, string][]) : []),
    ["letters", `Letters${letters.length ? ` (${letters.length})` : ""}`],
    ...(hasPlan
      ? ([
          ["report", "Credit report"],
          ["plan", "My plan"],
          ["resources", `Resources${plan.resources.length ? ` (${plan.resources.length})` : ""}`],
        ] as [Tab, string][])
      : []),
    ["update", "Send new report"],
  ];
  const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const rounds = [...new Set(letters.map((l) => l.round))].sort((a, b) => b - a);

  return (
    <div>
      <nav className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur" aria-label="Your portal">
        <div className="flex gap-1 overflow-x-auto">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              aria-current={tab === id ? "page" : undefined}
              className={`shrink-0 border-b-2 px-3 py-3 text-sm font-semibold transition-colors ${
                tab === id ? "border-[#b8902f] text-[#0d2147]" : "border-transparent text-slate-500"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </nav>

      <div key={tab} className="journey-in mt-6 space-y-8">
        {tab === "recap" && (
          <>
            {(letters.length > 0 || reportDue) && (
              <button
                type="button"
                onClick={() => setTab(reportDue ? "update" : "letters")}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#e6d6ab] bg-[#fdfaf2] p-4 text-left"
              >
                <span>
                  <span className="block text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: GOLD }}>
                    {reportDue ? "Time for your next round" : `Round ${round} letters`}
                  </span>
                  <span className="mt-0.5 block font-semibold text-[#0d2147]">
                    {reportDue
                      ? "Send us your updated credit report"
                      : mailedThis
                        ? `Mailed ${fmtDate(mailedThis)}. Next report around ${nextReport ? fmtDate(nextReport.toISOString()) : ""}`
                        : lettersThisRound
                          ? "Your letters are ready to download and mail"
                          : "Your letters"}
                  </span>
                </span>
                <span className="text-[#0d2147]">→</span>
              </button>
            )}
            <section>
              <Eyebrow>Know your profile</Eyebrow>
              <H2>Your recap</H2>
              <div className="mt-4 rounded-2xl bg-[#0d2147] p-5 text-white">
                <p className="text-sm text-slate-300">Your score range</p>
                <p className="font-[family-name:var(--font-serif)] text-4xl font-bold text-[#e3c46f]">{plan.scoreRange}</p>
                <p className="mt-1 text-xs text-slate-400">{plan.scoreSource}</p>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/15">
                  <div className="h-full rounded-full bg-[#e3c46f]" style={{ width: `${totalActions ? (done.length / totalActions) * 100 : 0}%` }} />
                </div>
                <p className="mt-1.5 text-xs text-slate-300">
                  {done.length} of {totalActions} plan steps done{goalLabel ? ` · Goal: ${goalLabel}` : ""}
                </p>
              </div>
              <p className="mt-4 whitespace-pre-line leading-relaxed text-slate-700">{plan.summary}</p>
            </section>

            {focus.length > 0 && (
              <section>
                <Eyebrow>Our advice</Eyebrow>
                <H2>Focus here first</H2>
                <ol className="mt-4 space-y-3">
                  {focus.map((f, i) => (
                    <li key={f.label} className="flex gap-3 rounded-xl border border-slate-200 p-4">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0d2147] text-sm font-bold text-[#e3c46f]">
                        {i + 1}
                      </span>
                      <span>
                        <span className="block font-semibold text-[#0d2147]">{f.label}</span>
                        <span className="mt-0.5 block text-sm text-slate-700">{f.actions[0]}</span>
                        {f.actions[1] && <span className="mt-0.5 block text-sm text-slate-500">{f.actions[1]}</span>}
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {current && (
              <section className="rounded-2xl border border-[#e6d6ab] bg-[#fdfaf2] p-5">
                <Eyebrow>This month</Eyebrow>
                <p className="mt-1 font-[family-name:var(--font-serif)] text-xl font-bold text-[#0d2147]">
                  Month {current.month}: {current.theme}
                </p>
                <ul className="mt-3 space-y-1.5 text-sm text-slate-700">
                  {current.actions.slice(0, 3).map((a) => (
                    <li key={a.id} className={done.includes(a.id) ? "text-slate-400 line-through" : ""}>
                      • {a.text}
                    </li>
                  ))}
                </ul>
                <button type="button" onClick={() => setTab("plan")} className="mt-4 text-sm font-semibold underline" style={{ color: GOLD }}>
                  Open my plan →
                </button>
              </section>
            )}
          </>
        )}

        {tab === "report" && (
          <>
            <section>
              <Eyebrow>Your credit report</Eyebrow>
              <H2>What&apos;s helping and what&apos;s hurting</H2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {plan.factors.map((f) => (
                  <div key={f.label} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-[#0d2147]">{f.label}</p>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${RATING_STYLE[f.rating] ?? ""}`}>
                        {f.rating}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{f.currentState}</p>
                  </div>
                ))}
              </div>
            </section>
            <section>
              <Eyebrow>What we&apos;re working on</Eyebrow>
              <H2>Items on your report</H2>
              {plan.items.length ? (
                <ul className="mt-4 space-y-3">
                  {plan.items.map((it, i) => (
                    <li key={i} className="rounded-xl border border-slate-200 p-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="font-semibold text-[#0d2147]">{it.creditor}</p>
                        <p className="text-xs text-slate-500">
                          {it.issue} · {it.bureaus.join(", ")}
                        </p>
                      </div>
                      <p className="mt-2 text-sm">
                        <span className="font-semibold" style={{ color: GOLD }}>
                          Plan:{" "}
                        </span>
                        {it.plan}
                      </p>
                      <p className="mt-1 text-sm text-slate-600">{it.notes}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-slate-700">No negative items were found on your report.</p>
              )}
            </section>
          </>
        )}

        {tab === "plan" && (
          <>
            <section>
              <Eyebrow>Build your plan</Eyebrow>
              <H2>Your 6-month plan</H2>
              <p className="mt-1 text-sm text-slate-600">
                {done.length} of {totalActions} steps done. Tick each one off as you go.
              </p>
              <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
                {plan.months.map((m) => {
                  const left = m.actions.filter((a) => !done.includes(a.id)).length;
                  return (
                    <button
                      key={m.month}
                      type="button"
                      onClick={() => setMonth(m.month)}
                      className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold ${
                        month === m.month ? "border-[#0d2147] bg-[#0d2147] text-white" : "border-slate-300 text-slate-700"
                      }`}
                    >
                      Month {m.month} {left === 0 ? "✓" : ""}
                    </button>
                  );
                })}
              </div>
              {current && (
                <div key={current.month} className="journey-in mt-4 rounded-2xl border border-[#e6d6ab] bg-[#fdfaf2] p-5">
                  <p className="font-[family-name:var(--font-serif)] text-xl font-bold text-[#0d2147]">{current.theme}</p>
                  <ul className="mt-4 space-y-3">
                    {current.actions.map((a) => (
                      <li key={a.id}>
                        <label className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={done.includes(a.id)}
                            onChange={() => toggle(a.id)}
                            className="mt-1 h-5 w-5 shrink-0 accent-[#b8902f]"
                          />
                          <span className={done.includes(a.id) ? "text-slate-400 line-through" : "text-slate-800"}>{a.text}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 text-sm text-slate-600">
                    <span className="font-semibold text-[#0d2147]">Money focus: </span>
                    {current.budgetFocus}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    <span className="font-semibold text-[#0d2147]">By the end of this month: </span>
                    {current.milestone}
                  </p>
                </div>
              )}
            </section>

            {plan.budget && (
              <section>
                <Eyebrow>Prepare to apply</Eyebrow>
                <H2>Your money plan</H2>
                <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                  {(
                    [
                      ["Comes in", plan.budget.income],
                      ["Goes out", plan.budget.expenses],
                      ["Left over", plan.budget.cashFlow],
                    ] as [string, number][]
                  ).map(([l, n]) => (
                    <div key={l} className="rounded-xl border border-slate-200 p-3">
                      <p className="text-xs text-slate-500">{l} / month</p>
                      <p className={`mt-1 text-lg font-bold ${n < 0 ? "text-red-700" : "text-[#0d2147]"}`}>{usd(n)}</p>
                    </div>
                  ))}
                </div>
                {plan.budget.payoff.length > 0 && (
                  <>
                    <p className="mt-4 text-sm text-slate-700">{plan.budget.strategy}</p>
                    <ol className="mt-3 space-y-2">
                      {plan.budget.payoff.map((d, i) => (
                        <li key={i} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
                          <span>
                            <span className="font-semibold">{i + 1}.</span> {d.creditor}
                          </span>
                          <span className="text-slate-600">{usd(d.payment)}/mo</span>
                        </li>
                      ))}
                    </ol>
                  </>
                )}
              </section>
            )}
          </>
        )}

        {tab === "letters" && (
          <section>
            <Eyebrow>Your letters</Eyebrow>
            <H2>Download, sign and mail</H2>
            {letters.length === 0 ? (
              <p className="mt-3 text-slate-700">Your advisor is preparing your letters. They&apos;ll show here once they&apos;re checked.</p>
            ) : (
              <>
                <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-slate-700">
                  <li>Download each letter and read it. Tell your advisor if anything is wrong.</li>
                  <li>Sign it and add a copy of your ID and a proof of address if the letter asks for them.</li>
                  <li>Mail each one by certified mail with return receipt. Keep copies and the receipts.</li>
                  <li>Answers usually come in about 30 to 45 days. Then send us your new report from the &quot;Send new report&quot; tab.</li>
                </ol>
                {rounds.map((r) => (
                  <div key={r} className="mt-5">
                    <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">Round {r}</p>
                    <ul className="mt-2 space-y-2">
                      {letters
                        .filter((l) => l.round === r)
                        .map((l) => (
                          <li key={l.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
                            <span>
                              <span className="block font-semibold text-[#0d2147]">{l.title}</span>
                              {l.approvedAt && <span className="block text-xs text-slate-500">Ready {fmtDate(l.approvedAt)}</span>}
                            </span>
                            <a
                              href={`/api/journey/${token}/files/${l.id}`}
                              className="shrink-0 rounded-lg bg-[#0d2147] px-4 py-2 text-sm font-semibold text-white"
                            >
                              Download PDF
                            </a>
                          </li>
                        ))}
                    </ul>
                    {r === round && (
                      <div className="mt-3 rounded-xl bg-[#fdfaf2] p-4">
                        {mailed[String(r)] ? (
                          <>
                            <p className="text-sm font-semibold text-[#0d2147]">
                              ✓ Mailed {fmtDate(mailed[String(r)])}
                            </p>
                            <p className="mt-1 text-sm text-slate-600">
                              {reportDue
                                ? "It's time: copy your report from ID Club and send it from the \"Send new report\" tab."
                                : `Around ${nextReport ? fmtDate(nextReport.toISOString()) : ""}, copy your report from ID Club again and send it to us.`}
                            </p>
                            <button type="button" onClick={() => markMailed(r, false)} className="mt-2 text-xs text-slate-500 underline">
                              Undo
                            </button>
                          </>
                        ) : (
                          <label className="flex items-start gap-3 text-sm">
                            <input type="checkbox" onChange={() => markMailed(r, true)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#b8902f]" />
                            <span>
                              <span className="block font-semibold text-[#0d2147]">I mailed my round {r} letters</span>
                              <span className="block text-slate-600">We&apos;ll remind you here when it&apos;s time to send your new report.</span>
                            </span>
                          </label>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </>
            )}
          </section>
        )}

        {tab === "update" && (
          <section>
            <Eyebrow>{lettersThisRound ? `Ready for round ${round + 1}` : `Round ${round}`}</Eyebrow>
            <H2>Send your updated report</H2>
            <p className="mt-2 text-slate-700">
              {lettersThisRound
                ? "After the bureaus answer your letters (about 30 to 45 days), open ID Club, copy your report again, and paste it here. We'll check what changed and prepare your next round."
                : "If your report changed or your advisor asked for a fresh copy, paste it here."}
            </p>
            {nextReport && !reportDue && (
              <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                Your letters went out {fmtDate(mailedThis!)}. Best time to send your new report: on or after {fmtDate(nextReport.toISOString())}, once the bureaus have answered.
              </p>
            )}
            {lastReport && (
              <p className="mt-2 text-sm text-slate-500">
                Last report received {fmtDate(lastReport.at)} (round {lastReport.round}).
              </p>
            )}
            <div className="mt-4 rounded-2xl border border-slate-200 p-5">
              {sentRound ? (
                <p className="text-slate-700">✓ Got it. Your round {sentRound} report is with your advisor.</p>
              ) : (
                <IntakeForm
                  endpoint={`/api/journey/${token}/report`}
                  firstName={firstName}
                  onDone={() => setSentRound(lettersThisRound ? round + 1 : round)}
                />
              )}
            </div>
          </section>
        )}

        {tab === "resources" && (
          <section>
            <Eyebrow>Build what lasts</Eyebrow>
            <H2>Tools and programs for you</H2>
            <p className="mt-1 text-sm text-slate-600">Picked for your goal and where you live. Your advisor checked each one.</p>
            {groups.length === 0 && <p className="mt-4 text-slate-700">Your advisor will add programs here.</p>}
            {groups.map((g) => (
              <div key={g.scope} className="mt-5">
                <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                  {g.scope === "local" ? "Near you" : g.scope === "state" ? "In your state" : "Nationwide"}
                </p>
                <ul className="mt-2 space-y-3">
                  {g.items.map((r) => (
                    <li key={r.id} className="rounded-xl border border-slate-200 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: GOLD }}>
                        {RESOURCE_TYPE[r.type] ?? "Resource"}
                      </p>
                      <p className="mt-1 font-semibold text-[#0d2147]">{r.title}</p>
                      <p className="text-xs text-slate-500">{r.provider}</p>
                      <p className="mt-2 text-sm text-slate-700">{r.whatItIs}</p>
                      <p className="mt-1 text-sm text-slate-700">
                        <span className="font-semibold">Why it fits you: </span>
                        {r.whyItFits}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Who qualifies: {r.eligibility}
                        {r.amount ? ` · Amount: ${r.amount}` : ""}
                        {r.deadline ? ` · Deadline: ${r.deadline}` : ""}
                      </p>
                      <a
                        href={r.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 inline-block rounded-lg bg-[#0d2147] px-4 py-2 text-sm font-semibold text-white"
                      >
                        Visit official site
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}

        {hasPlan && plan.disclaimers.length > 0 && (
          <section className="rounded-xl bg-slate-50 p-4 text-xs leading-relaxed text-slate-500">
            {plan.disclaimers.map((d, i) => (
              <p key={i} className={i ? "mt-2" : ""}>
                {d}
              </p>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
