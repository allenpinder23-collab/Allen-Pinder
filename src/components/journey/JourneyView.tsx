"use client";

import { useEffect, useRef, useState } from "react";
import IntakeForm from "@/components/IntakeForm";
import Questionnaire from "@/components/journey/Questionnaire";
import SnapshotStep from "@/components/journey/SnapshotStep";
import Portal from "@/components/journey/Portal";
import type { ClientPlanView } from "@/lib/planView";
import type { PortalLetter } from "@/components/journey/Portal";
import { snapshotResult, type Snapshot } from "@/lib/snapshot";

type Freeze = { id: string; name: string; what: string; url: string; contact: string };
type Goal = "home" | "car" | "business";

interface Initial {
  idClubDone: boolean;
  reportSent: boolean;
  freezesDone: string[];
  freezeStepDone: boolean;
  questionnaireDone: boolean;
  goal: string | null;
  goalLabel: string | null;
  snapshot: Snapshot | null;
  planStatus: string;
  actionsDone: string[];
}

const GOLD = "#b8902f";
const GOAL_LABEL: Record<Goal, string> = { home: "Buy a home", car: "Buy a car", business: "Fund my business" };
const SCREENS = ["Your report", "Protect", "Snapshot", "Your portal"];

async function saveProgress(token: string, body: Record<string, unknown>) {
  await fetch(`/api/journey/${token}/progress`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => undefined);
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs font-semibold uppercase tracking-[0.22em]" style={{ color: GOLD }}>
      {children}
    </p>
  );
}

function Title({ children }: { children: React.ReactNode }) {
  return <h1 className="mt-2 font-[family-name:var(--font-serif)] text-[2rem] font-bold leading-tight text-[#0d2147] sm:text-4xl">{children}</h1>;
}

/** The client's journey: one screen per stage, with a transition between each. */
export default function JourneyView({
  token,
  firstName,
  idClubUrl,
  freezes,
  initial,
  plan,
  letters,
  round,
  mailed,
  lastReport,
}: {
  token: string;
  firstName: string;
  idClubUrl: string;
  freezes: Freeze[];
  initial: Initial;
  plan: ClientPlanView | null;
  letters: PortalLetter[];
  round: number;
  mailed: Record<string, string>;
  lastReport: { at: string; round: number } | null;
}) {
  const portalReady = plan !== null || letters.length > 0;
  const [idClubDone, setIdClubDone] = useState(initial.idClubDone);
  const [reportSent, setReportSent] = useState(initial.reportSent);
  const [freezesDone, setFreezesDone] = useState<string[]>(initial.freezesDone);
  const [freezeStepDone, setFreezeStepDone] = useState(initial.freezeStepDone || initial.freezesDone.length === freezes.length);
  const [questionnaireDone, setQuestionnaireDone] = useState(initial.questionnaireDone);
  const [goal, setGoal] = useState<Goal | null>((initial.goal as Goal | null) ?? null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(initial.snapshot);
  const [snapPhase, setSnapPhase] = useState<"quiz" | "details">("quiz");

  const reached = [true, reportSent, reportSent && freezeStepDone, reportSent && freezeStepDone && questionnaireDone];
  const startScreen = reached.lastIndexOf(true);
  const [screen, setScreen] = useState(startScreen);
  const [dir, setDir] = useState<1 | -1>(1);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [screen, snapPhase]);

  function go(n: number) {
    setDir(n >= screen ? 1 : -1);
    setScreen(n);
  }

  function toggleFreeze(id: string) {
    const next = freezesDone.includes(id) ? freezesDone.filter((x) => x !== id) : [...freezesDone, id];
    setFreezesDone(next);
    saveProgress(token, { freezes: next });
  }

  function finishFreezes() {
    setFreezeStepDone(true);
    saveProgress(token, { freezeStep: true });
    go(questionnaireDone ? 3 : 2);
  }

  const snap = snapshot && goal ? snapshotResult(snapshot, goal) : null;

  return (
    <div ref={top} className="mx-auto min-h-screen max-w-2xl scroll-mt-0 px-5 pb-16 pt-8">
      <style>{`
        @keyframes journeyIn { from { opacity: 0; transform: translateX(var(--jx, 24px)); } to { opacity: 1; transform: none; } }
        @keyframes journeyBar { from { width: 0; } }
        .journey-in { animation: journeyIn .45s cubic-bezier(.2,.7,.2,1) both; }
        .journey-bar { animation: journeyBar .8s ease-out both; }
        @media (prefers-reduced-motion: reduce) { .journey-in, .journey-bar { animation: none; } }
      `}</style>

      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#0d2147]">Pinder&apos;s Prosperity Group</p>
        <p className="text-xs text-slate-500">Hi, {firstName}</p>
      </div>

      {/* Step rail */}
      <ol className="mt-5 grid grid-cols-4 gap-2" aria-label="Your steps">
        {SCREENS.map((label, i) => {
          const isDone = i < 3 ? reached[i + 1] : portalReady;
          const can = reached[i];
          return (
            <li key={label}>
              <button
                type="button"
                disabled={!can}
                onClick={() => go(i)}
                aria-current={screen === i ? "step" : undefined}
                className="w-full text-left disabled:cursor-not-allowed"
              >
                <span
                  className={`block h-1.5 rounded-full transition-colors duration-500 ${
                    screen === i ? "bg-[#0d2147]" : isDone ? "bg-[#b8902f]" : "bg-slate-200"
                  }`}
                />
                <span
                  className={`mt-1.5 block truncate text-[11px] font-semibold sm:text-xs ${
                    screen === i ? "text-[#0d2147]" : can ? "text-slate-600" : "text-slate-400"
                  }`}
                >
                  {isDone && screen !== i ? "✓ " : ""}
                  {label}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div key={`${screen}-${snapPhase}`} className="journey-in mt-8" style={{ ["--jx" as string]: `${dir * 24}px` }}>
        {/* SCREEN 1: ID Club + paste the report, on one screen */}
        {screen === 0 && (
          <section>
            <Eyebrow>Step 1 of 3 · About 5 minutes</Eyebrow>
            <Title>Get your credit report to us</Title>
            <p className="mt-3 text-lg text-slate-600">
              Sign up for ID Club, copy your report, and paste it below. You never need to share your password.
            </p>

            <div className="mt-6 rounded-2xl border border-slate-200 p-5">
              <div className="flex items-start gap-3">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    idClubDone ? "bg-emerald-600 text-white" : "bg-[#0d2147] text-[#e3c46f]"
                  }`}
                >
                  {idClubDone ? "✓" : "A"}
                </span>
                <div className="flex-1">
                  <p className="font-[family-name:var(--font-serif)] text-xl font-bold text-[#0d2147]">Sign up for ID Club</p>
                  <p className="mt-1 text-slate-600">It shows your report from all three bureaus and watches it while you work your plan.</p>
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <a
                      href={idClubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        if (!idClubDone) {
                          setIdClubDone(true);
                          saveProgress(token, { idClub: true });
                        }
                      }}
                      className="rounded-xl bg-[#0d2147] px-5 py-3 font-semibold text-white"
                    >
                      Open ID Club ↗
                    </a>
                    {!idClubDone && (
                      <button
                        type="button"
                        onClick={() => {
                          setIdClubDone(true);
                          saveProgress(token, { idClub: true });
                        }}
                        className="text-sm font-semibold underline"
                        style={{ color: GOLD }}
                      >
                        I already have it
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className={`mt-4 rounded-2xl border p-5 ${idClubDone ? "border-[#e6d6ab] shadow-sm" : "border-slate-200"}`}>
              <div className="flex items-start gap-3">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    reportSent ? "bg-emerald-600 text-white" : "bg-[#0d2147] text-[#e3c46f]"
                  }`}
                >
                  {reportSent ? "✓" : "B"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-[family-name:var(--font-serif)] text-xl font-bold text-[#0d2147]">Copy and paste your report</p>
                </div>
              </div>
              <div className="mt-4">
                {reportSent ? (
                  <div>
                    <p className="text-slate-700">✓ We have your report. Thank you.</p>
                    <button
                      type="button"
                      onClick={() => go(1)}
                      className="mt-4 w-full rounded-xl bg-[#0d2147] px-4 py-3.5 text-base font-semibold text-white"
                    >
                      Continue →
                    </button>
                  </div>
                ) : (
                  <IntakeForm
                    endpoint={`/api/journey/${token}/report`}
                    firstName={firstName}
                    onDone={() => {
                      setReportSent(true);
                      setTimeout(() => go(1), 1400);
                    }}
                  />
                )}
              </div>
            </div>
          </section>
        )}

        {/* SCREEN 2: optional freezes */}
        {screen === 1 && (
          <section>
            <Eyebrow>Step 2 of 3 · Optional · Free</Eyebrow>
            <Title>Protect your other credit files</Title>
            <p className="mt-3 text-lg text-slate-600">
              Five smaller companies also keep files on you. A freeze stops anyone from opening accounts in your name with them.
            </p>
            <p className="mt-2 text-sm text-slate-500">
              Do all, some, or none. It doesn&apos;t change your score or hold up your plan. Save every PIN they give you, and lift
              the freeze before you apply for a loan or new account.
            </p>

            <ul className="mt-6 space-y-3">
              {freezes.map((f) => {
                const on = freezesDone.includes(f.id);
                return (
                  <li key={f.id} className={`rounded-xl border p-4 transition-colors ${on ? "border-emerald-200 bg-emerald-50/50" : "border-slate-200"}`}>
                    <label className="flex items-start gap-3">
                      <input type="checkbox" checked={on} onChange={() => toggleFreeze(f.id)} className="mt-1 h-5 w-5 shrink-0 accent-[#b8902f]" />
                      <span>
                        <span className="block font-semibold text-[#0d2147]">{f.name}</span>
                        <span className="block text-sm text-slate-600">{f.what}</span>
                      </span>
                    </label>
                    <div className="mt-2 flex flex-wrap items-center gap-3 pl-8 text-sm">
                      <a href={f.url} target="_blank" rel="noopener noreferrer" className="font-semibold underline" style={{ color: GOLD }}>
                        Freeze it ↗
                      </a>
                      {f.contact && <span className="text-slate-500">{f.contact}</span>}
                    </div>
                  </li>
                );
              })}
            </ul>

            <p className="mt-4 text-sm font-medium text-slate-600">
              {freezesDone.length} of {freezes.length} done
            </p>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row-reverse">
              <button
                type="button"
                onClick={finishFreezes}
                className="flex-1 rounded-xl bg-[#0d2147] px-4 py-3.5 text-base font-semibold text-white"
              >
                {freezesDone.length ? "Continue →" : "Skip for now →"}
              </button>
              <button type="button" onClick={() => go(0)} className="rounded-xl px-4 py-3 text-sm font-medium text-slate-500">
                ← Back
              </button>
            </div>
            {freezesDone.length === 0 && (
              <p className="mt-2 text-center text-xs text-slate-500">You can come back to this anytime from the steps at the top.</p>
            )}
          </section>
        )}

        {/* SCREEN 3: Snapshot, then goal details */}
        {screen === 2 && (
          <section>
            <Eyebrow>Step 3 of 3 · Free tool · 2 minutes</Eyebrow>
            {questionnaireDone ? (
              <>
                <Title>Your Snapshot is in</Title>
                <p className="mt-3 text-lg text-slate-600">Thanks! Your answers are with your advisor.</p>
                <button
                  type="button"
                  onClick={() => go(3)}
                  className="mt-6 w-full rounded-xl bg-[#0d2147] px-4 py-3.5 text-base font-semibold text-white"
                >
                  Go to my portal →
                </button>
              </>
            ) : snapPhase === "quiz" ? (
              <>
                <Title>The Loan-Readiness Snapshot</Title>
                <p className="mt-3 text-lg text-slate-600">7 quick questions. A picture of your strengths and where to focus.</p>
                <div className="mt-6">
                  <SnapshotStep
                    onDone={(g, s) => {
                      setGoal(g);
                      setSnapshot(s);
                      setSnapPhase("details");
                    }}
                  />
                </div>
              </>
            ) : (
              <>
                <Title>A few details for your plan</Title>
                <p className="mt-3 text-lg text-slate-600">
                  So we can match programs near you{goal ? ` to ${GOAL_LABEL[goal].toLowerCase()}` : ""}. About 2 minutes.
                </p>
                {goal && (
                  <p className="mt-3 text-sm text-slate-500">
                    Goal: <span className="font-semibold text-[#0d2147]">{GOAL_LABEL[goal]}</span> ·{" "}
                    <button type="button" onClick={() => setSnapPhase("quiz")} className="underline" style={{ color: GOLD }}>
                      redo Snapshot
                    </button>
                  </p>
                )}
                <div className="mt-6">
                  <Questionnaire
                    token={token}
                    presetGoal={goal ?? undefined}
                    snapshot={snapshot ?? undefined}
                    onDone={() => {
                      setQuestionnaireDone(true);
                      go(3);
                    }}
                  />
                </div>
              </>
            )}
          </section>
        )}

        {/* SCREEN 4: the client's mini portal */}
        {screen === 3 &&
          (portalReady ? (
            <section>
              <Eyebrow>Your portal</Eyebrow>
              <Title>Welcome back, {firstName}</Title>
              <p className="mt-3 text-lg text-slate-600">
                {plan ? "Your recap, letters, credit report, plan and resources, all in one place." : "Your letters are ready. Your full plan shows here once it's done."}
              </p>
              <div className="mt-4">
                <Portal
                  token={token}
                  firstName={firstName}
                  plan={plan}
                  letters={letters}
                  round={round}
                  mailed={mailed}
                  lastReport={lastReport}
                  initialDone={initial.actionsDone}
                  goalLabel={goal ? GOAL_LABEL[goal] : initial.goalLabel}
                />
              </div>
            </section>
          ) : (
            <section>
              <Eyebrow>Your portal</Eyebrow>
              <Title>You&apos;re all set, {firstName}</Title>
              <p className="mt-3 text-lg text-slate-600">
                Your advisor is reading your report and building your plan. Every part is checked by a person before it shows here.
                Come back to this same link anytime.
              </p>

              <ul className="mt-6 grid gap-3 sm:grid-cols-3">
                {[
                  ["Credit report recap", "What's helping, what's hurting, and what we're working on."],
                  ["Your 6-month plan", "Month-by-month steps you can tick off."],
                  ["Resources near you", "Programs matched to your goal and location."],
                ].map(([t, d]) => (
                  <li key={t} className="rounded-xl border border-dashed border-slate-300 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Coming soon</p>
                    <p className="mt-1 font-semibold text-[#0d2147]">{t}</p>
                    <p className="mt-1 text-sm text-slate-500">{d}</p>
                  </li>
                ))}
              </ul>

              {snap && (
                <div className="mt-6 rounded-2xl border border-[#e6d6ab] bg-[#fdfaf2] p-5">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Your Snapshot</p>
                  <p className="mt-1 font-[family-name:var(--font-serif)] text-2xl font-bold text-[#0d2147]">{snap.tier}</p>
                  <p className="mt-3 font-semibold text-[#0d2147]">Focus first on:</p>
                  <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-slate-700">
                    {snap.levers.map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ol>
                </div>
              )}

              {!freezeStepDone || freezesDone.length < freezes.length ? (
                <button type="button" onClick={() => go(1)} className="mt-6 text-sm font-semibold underline" style={{ color: GOLD }}>
                  While you wait: protect your other credit files ({freezesDone.length} of {freezes.length} done)
                </button>
              ) : null}
            </section>
          ))}
      </div>

      <footer className="mt-12 border-t border-slate-200 pt-6 text-xs leading-relaxed text-slate-500">
        <p>Veteran-owned · Columbus, Ohio · Education first.</p>
        <p className="mt-2">
          Your information is sent securely and stored encrypted. Only your Pinder&apos;s Prosperity Group advisor can see it. This page
          is for education only, not legal or financial advice. Not a promise of results or timing.
        </p>
      </footer>
    </div>
  );
}
