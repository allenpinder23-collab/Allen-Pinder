"use client";

import { useState } from "react";
import { SNAPSHOT_QUESTIONS, snapshotResult, type Snapshot } from "@/lib/snapshot";

type Goal = "home" | "car" | "business";
const GOLD = "#b8902f";

const GOALS: [Goal, string][] = [
  ["home", "Buy a home"],
  ["car", "Finance a car"],
  ["business", "Business funding"],
];

/**
 * The Loan-Readiness Snapshot, one question at a time like on pinderspg.com:
 * 1 goal question + 6 credit questions, then the result with focus areas.
 */
export default function SnapshotStep({ onDone }: { onDone: (goal: Goal, snapshot: Snapshot) => void }) {
  const [i, setI] = useState(0); // 0 = goal, 1..6 = questions, 7 = result
  const [goal, setGoal] = useState<Goal | null>(null);
  const [a, setA] = useState<Partial<Snapshot>>({});
  const total = SNAPSHOT_QUESTIONS.length + 1;

  const opt = (label: string, selected: boolean, onClick: () => void) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      className={`w-full rounded-xl border-2 px-4 py-3.5 text-left text-base font-medium transition-colors ${
        selected ? "border-[#b8902f] bg-[#fbf6e9] text-[#0d2147]" : "border-slate-200 text-slate-800 hover:border-[#e6d6ab]"
      }`}
    >
      {label}
    </button>
  );

  const result = i >= total && goal && Object.keys(a).length === SNAPSHOT_QUESTIONS.length ? snapshotResult(a as Snapshot, goal) : null;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: GOLD }}>
          Loan-Readiness Snapshot
        </p>
        <div className="flex gap-1.5" aria-hidden>
          {Array.from({ length: total }).map((_, k) => (
            <i key={k} className={`block h-2 w-2 rounded-full ${k <= i ? "bg-[#b8902f]" : "bg-slate-200"}`} />
          ))}
        </div>
      </div>

      {i === 0 && (
        <div key="q0" className="journey-in mt-4">
          <p className="font-[family-name:var(--font-serif)] text-2xl font-bold text-[#0d2147]">1. Your next big goal?</p>
          <div className="mt-4 space-y-2.5">
            {GOALS.map(([id, label]) =>
              opt(label, goal === id, () => {
                setGoal(id);
                setI(1);
              })
            )}
          </div>
        </div>
      )}

      {i >= 1 && i < total && (
        <div key={`q${i}`} className="journey-in mt-4">
          <p className="font-[family-name:var(--font-serif)] text-2xl font-bold text-[#0d2147]">
            {i + 1}. {SNAPSHOT_QUESTIONS[i - 1].q}
          </p>
          <div className="mt-4 space-y-2.5">
            {SNAPSHOT_QUESTIONS[i - 1].options.map(([label, v]) => {
              const key = SNAPSHOT_QUESTIONS[i - 1].key;
              return opt(label, a[key] === v, () => {
                setA((p) => ({ ...p, [key]: v }));
                setI(i + 1);
              });
            })}
          </div>
          <button type="button" onClick={() => setI(i - 1)} className="mt-4 text-sm font-medium text-slate-500">
            ← Back
          </button>
        </div>
      )}

      {result && goal && (
        <div key="res" className="journey-in mt-4" role="status">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Your snapshot</p>
          <p className="mt-1 font-[family-name:var(--font-serif)] text-3xl font-bold text-[#0d2147]">{result.tier}</p>
          <p className="mt-2 text-slate-600">{result.text}</p>
          <div className="mt-5 space-y-2.5">
            {result.bars.map((b) => (
              <div key={b.key} className="grid grid-cols-[minmax(96px,128px)_1fr_82px] items-center gap-3 text-sm">
                <span className="text-slate-700">{b.label}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <span className="journey-bar block h-full rounded-full" style={{ width: `${Math.max((b.score / 3) * 100, 4)}%`, background: GOLD }} />
                </span>
                <span className="whitespace-nowrap text-xs font-medium text-slate-600">{b.word}</span>
              </div>
            ))}
          </div>
          <p className="mt-5 font-semibold text-[#0d2147]">Focus first on:</p>
          <ol className="mt-1 list-decimal space-y-1.5 pl-5 text-slate-700">
            {result.levers.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ol>
          <p className="mt-4 text-xs leading-relaxed text-slate-500">
            Education only, based only on your answers. Not a credit score, credit check, prequalification, or loan decision.
            Your advisor will compare this with your actual report.
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => onDone(goal, a as Snapshot)}
              className="flex-1 rounded-xl bg-[#0d2147] px-4 py-3.5 text-base font-semibold text-white"
            >
              Next: a few details →
            </button>
            <button
              type="button"
              onClick={() => {
                setI(0);
                setA({});
                setGoal(null);
              }}
              className="rounded-xl px-4 py-3 text-sm font-medium text-slate-500"
            >
              Start over
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
