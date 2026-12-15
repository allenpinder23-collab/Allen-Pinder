"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export interface IntakeSubmissionRow {
  id: string;
  submittedAt: string;
  source: string;
  sizeLabel: string;
  bureaus: string[];
  held: boolean;
  downloadedAt: string | null;
  purgedAt: string | null;
}

function fmt(iso: string) {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export default function IntakePanel({
  clientId,
  clientFirstName,
  submissions,
}: {
  clientId: string;
  clientFirstName: string;
  submissions: IntakeSubmissionRow[];
}) {
  const router = useRouter();
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function makeLink() {
    setError(null);
    setBusy("link");
    try {
      const res = await fetch(`/api/clients/${clientId}/intake-links`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn't create the link.");
      setLink(data);
      setCopied(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create the link.");
    } finally {
      setBusy(null);
    }
  }

  async function copy() {
    if (!link) return;
    await navigator.clipboard.writeText(link.url).catch(() => undefined);
    setCopied(true);
  }

  async function buildPlan(id: string) {
    setError(null);
    setBusy(`plan-${id}`);
    try {
      const form = new FormData();
      form.append("submissionId", id);
      const res = await fetch(`/api/clients/${clientId}/plans`, { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn't build the plan.");
      router.push(`/clients/${clientId}/plans/${data.planId}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't build the plan.");
      setBusy(null);
    }
  }

  async function remove(id: string) {
    setError(null);
    setBusy(`del-${id}`);
    try {
      const res = await fetch(`/api/intake-submissions/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error((await res.json()).error || "Couldn't remove it.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't remove it.");
    } finally {
      setBusy(null);
    }
  }

  const smsBody = link
    ? `Hi ${clientFirstName}, here's your private link to send us your credit report from ID Club. It takes about a minute: ${link.url}`
    : "";

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Credit report from client</h2>
          <p className="mt-1 text-sm text-slate-600">
            Send a private link. The client copies the HTML in ID Club and pastes it on their phone.
          </p>
        </div>
        <button
          type="button"
          onClick={makeLink}
          disabled={busy === "link"}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          {busy === "link" ? "Creating…" : "Create client link"}
        </button>
      </div>

      {link && (
        <div className="mt-4 rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-sm">
          <p className="break-all font-mono text-xs text-indigo-900">{link.url}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={copy} className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200">
              {copied ? "Copied" : "Copy link"}
            </button>
            <a href={`sms:?&body=${encodeURIComponent(smsBody)}`} className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200">
              Text it
            </a>
          </div>
          <p className="mt-2 text-xs text-indigo-800">
            Works once, until {fmt(link.expiresAt)}. Only shown now; create a new one if you lose it.
          </p>
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</div>
      )}

      {submissions.length > 0 && (
        <ul className="mt-4 divide-y divide-slate-100">
          {submissions.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="text-sm font-medium text-slate-900">
                  Received {fmt(s.submittedAt)} <span className="font-normal text-slate-500">({s.source}, {s.sizeLabel})</span>
                </p>
                <p className="text-xs text-slate-500">
                  {s.bureaus.length ? s.bureaus.join(", ") : "Bureaus not detected"}
                  {" · "}
                  {s.held
                    ? s.downloadedAt
                      ? `Downloaded ${fmt(s.downloadedAt)}; removed from server within 24 hours`
                      : "Held encrypted; download it to 02_Clients"
                    : `Removed from server ${s.purgedAt ? fmt(s.purgedAt) : ""}`}
                </p>
              </div>
              {s.held && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => buildPlan(s.id)}
                    disabled={busy !== null}
                    className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {busy === `plan-${s.id}` ? "Reading report… about a minute" : "Read report & build plan"}
                  </button>
                  <a
                    href={`/api/intake-submissions/${s.id}`}
                    onClick={() => setTimeout(() => router.refresh(), 1500)}
                    className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-300"
                  >
                    Download to Mac
                  </a>
                  <button
                    type="button"
                    onClick={() => remove(s.id)}
                    disabled={busy !== null}
                    className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-red-700 ring-1 ring-red-200 disabled:opacity-50"
                  >
                    Remove now
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
