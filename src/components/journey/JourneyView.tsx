"use client";

import { useState } from "react";
import IntakeForm from "@/components/IntakeForm";
import Questionnaire from "@/components/journey/Questionnaire";
import PlanView from "@/components/journey/PlanView";
import type { ClientPlanView } from "@/lib/planView";

type Freeze = { id: string; name: string; what: string; url: string; contact: string };

interface Initial {
  idClubDone: boolean;
  reportSent: boolean;
  freezesDone: string[];
  questionnaireDone: boolean;
  goal: string | null;
  goalLabel: string | null;
  planStatus: string;
  actionsDone: string[];
}

const GOLD = "#b8902f";

async function saveProgress(token: string, body: Record<string, unknown>) {
  await fetch(`/api/journey/${token}/progress`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => undefined);
}

function StepCard({
  n,
  title,
  done,
  open,
  onToggle,
  note,
  children,
}: {
  n: number;
  title: string;
  done: boolean;
  open: boolean;
  onToggle: () => void;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`rounded-2xl border ${open ? "border-[#e6d6ab] shadow-sm" : "border-slate-200"} bg-white`}>
      <button type="button" onClick={onToggle} className="flex w-full items-center gap-4 p-5 text-left" aria-expanded={open}>
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
            done ? "bg-emerald-600 text-white" : "bg-[#0d2147] text-[#e3c46f]"
          }`}
        >
          {done ? "✓" : n}
        </span>
        <span className="flex-1">
          <span className="block font-[family-name:var(--font-serif)] text-xl font-bold text-[#0d2147]">{title}</span>
          {note && <span className="mt-0.5 block text-sm text-slate-500">{note}</span>}
        </span>
        <span className="text-slate-400">{open ? "−" : "+"}</span>
      </button>
      {open && <div className="border-t border-slate-100 p-5">{children}</div>}
    </section>
  );
}

export default function JourneyView({
  token,
  firstName,
  idClubUrl,
  freezes,
  initial,
  plan,
}: {
  token: string;
  firstName: string;
  idClubUrl: string;
  freezes: Freeze[];
  initial: Initial;
  plan: ClientPlanView | null;
}) {
  const [idClubDone, setIdClubDone] = useState(initial.idClubDone);
  const [reportSent, setReportSent] = useState(initial.reportSent);
  const [freezesDone, setFreezesDone] = useState<string[]>(initial.freezesDone);
  const [questionnaireDone, setQuestionnaireDone] = useState(initial.questionnaireDone);
  const planReady = plan !== null;

  const steps = [idClubDone, reportSent, freezesDone.length === freezes.length, questionnaireDone, planReady];
  const doneCount = steps.filter(Boolean).length;
  const firstOpen = planReady ? 4 : Math.max(0, steps.findIndex((d) => !d));
  const [open, setOpen] = useState<number | null>(firstOpen);
  const toggle = (i: number) => setOpen((o) => (o === i ? null : i));

  function toggleFreeze(id: string) {
    const next = freezesDone.includes(id) ? freezesDone.filter((x) => x !== id) : [...freezesDone, id];
    setFreezesDone(next);
    saveProgress(token, { freezes: next });
  }

  return (
    <div className="mx-auto max-w-2xl px-5 pb-16 pt-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.22em]" style={{ color: GOLD }}>
          Pinder&apos;s Prosperity Group · Your plan
        </p>
        <h1 className="mt-3 font-[family-name:var(--font-serif)] text-4xl font-bold leading-tight text-[#0d2147]">
          {planReady ? `Your plan is ready, ${firstName}` : `Welcome, ${firstName}`}
        </h1>
        <p className="mt-3 text-lg text-slate-600">
          {planReady
            ? `Here's where you stand today and your step-by-step plan${initial.goalLabel ? ` to ${initial.goalLabel.toLowerCase()}` : ""}.`
            : "Five steps. One plan. Someone in your corner. Come back to this page anytime."}
        </p>
        <div className="mt-6">
          <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full transition-all" style={{ width: `${(doneCount / 5) * 100}%`, background: GOLD }} />
          </div>
          <p className="mt-2 text-sm font-medium text-slate-600">{doneCount} of 5 steps done</p>
        </div>
      </header>

      <div className="mt-8 space-y-4">
        <StepCard n={1} title="Sign up for ID Club" done={idClubDone} open={open === 0} onToggle={() => toggle(0)}>
          <p className="text-slate-700">ID Club lets you see your credit report from all three bureaus and watch it while you work your plan.</p>
          <a
            href={idClubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-block rounded-xl bg-[#0d2147] px-5 py-3 font-semibold text-white"
          >
            Sign up for ID Club
          </a>
          <div className="mt-4">
            {idClubDone ? (
              <p className="text-sm font-medium text-emerald-700">✓ Signed up</p>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIdClubDone(true);
                  saveProgress(token, { idClub: true });
                  setOpen(1);
                }}
                className="text-sm font-semibold underline"
                style={{ color: GOLD }}
              >
                I&apos;ve signed up
              </button>
            )}
          </div>
        </StepCard>

        <StepCard n={2} title="Send us your credit report" done={reportSent} open={open === 1} onToggle={() => toggle(1)}>
          {reportSent ? (
            <p className="text-slate-700">✓ We have your report. Thank you. You never need to share your ID Club password with anyone.</p>
          ) : (
            <IntakeForm
              endpoint={`/api/journey/${token}/report`}
              firstName={firstName}
              onDone={() => {
                setReportSent(true);
                setTimeout(() => setOpen(2), 1500);
              }}
            />
          )}
        </StepCard>

        <StepCard
          n={3}
          title="Freeze your other credit files"
          done={freezesDone.length === freezes.length}
          open={open === 2}
          onToggle={() => toggle(2)}
          note={`${freezesDone.length} of ${freezes.length} done · free · about 20 minutes`}
        >
          <p className="text-slate-700">
            Five smaller companies also keep files on you. A freeze stops anyone from opening new accounts with them.
            It doesn&apos;t delete anything or change your score. Save every PIN they give you, and lift the freeze
            before you apply for a loan or new account. This won&apos;t hold up your plan.
          </p>
          <ul className="mt-4 space-y-3">
            {freezes.map((f) => {
              const on = freezesDone.includes(f.id);
              return (
                <li key={f.id} className={`rounded-xl border p-4 ${on ? "border-emerald-200 bg-emerald-50/50" : "border-slate-200"}`}>
                  <label className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => toggleFreeze(f.id)}
                      className="mt-1 h-5 w-5 shrink-0 accent-[#b8902f]"
                    />
                    <span>
                      <span className="block font-semibold text-[#0d2147]">{f.name}</span>
                      <span className="block text-sm text-slate-600">{f.what}</span>
                    </span>
                  </label>
                  <div className="mt-2 flex flex-wrap items-center gap-3 pl-8 text-sm">
                    <a href={f.url} target="_blank" rel="noopener noreferrer" className="font-semibold underline" style={{ color: GOLD }}>
                      Freeze it
                    </a>
                    {f.contact && <span className="text-slate-500">{f.contact}</span>}
                  </div>
                </li>
              );
            })}
          </ul>
        </StepCard>

        <StepCard
          n={4}
          title="Tell us your goal"
          done={questionnaireDone}
          open={open === 3}
          onToggle={() => toggle(3)}
          note={questionnaireDone && initial.goalLabel ? `Goal: ${initial.goalLabel}` : "About 3 minutes"}
        >
          {questionnaireDone ? (
            <p className="text-slate-700">✓ Thanks! We have your answers. Your advisor will use them to build your plan.</p>
          ) : (
            <Questionnaire
              token={token}
              onDone={() => {
                setQuestionnaireDone(true);
                setOpen(4);
              }}
            />
          )}
        </StepCard>

        <StepCard n={5} title="Your plan" done={planReady} open={open === 4} onToggle={() => toggle(4)}>
          {plan ? (
            <PlanView token={token} plan={plan} initialDone={initial.actionsDone} />
          ) : !reportSent || !questionnaireDone ? (
            <p className="text-slate-700">
              Your plan opens here after you send your report (step 2) and tell us your goal (step 4).
            </p>
          ) : (
            <div>
              <p className="font-semibold text-[#0d2147]">Your advisor is building your plan.</p>
              <p className="mt-1 text-slate-700">
                We read your report, match it to your goal, and look up programs near you. Your advisor checks every
                part before it shows here. We&apos;ll let you know when it&apos;s ready.
              </p>
            </div>
          )}
        </StepCard>
      </div>

      <footer className="mt-10 border-t border-slate-200 pt-6 text-xs leading-relaxed text-slate-500">
        <p>Veteran-owned · Columbus, Ohio · Education first.</p>
        <p className="mt-2">
          Your information is sent securely and stored encrypted. Only your Pinder&apos;s Prosperity Group advisor can see it.
          This page is for education only, not legal or financial advice. Illustration of the steps. Not a promise of results
          or timing.
        </p>
      </footer>
    </div>
  );
}
