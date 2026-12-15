"use client";

import Link from "next/link";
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
  round: number;
}

export interface DeliverableRow {
  id: string;
  title: string;
  round: number;
  kind: string;
  status: string;
  source: string;
  createdAt: string;
  clientDownloadedAt: string | null;
}

export interface JourneyRow {
  id: string;
  expiresAt: string;
  steps: { label: string; done: boolean; detail?: string }[];
  profile: string | null;
  round: number;
  deliverables: DeliverableRow[];
  planStatus: string;
  planError: string | null;
  planId: string | null;
  hasLivePlan: boolean;
  resources: {
    id: string;
    title: string;
    provider: string;
    scope: string;
    url: string;
    whyItFits: string;
    include: boolean;
  }[];
  droppedNote: string | null;
}

function fmt(iso: string) {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

const STATUS: Record<string, { label: string; cls: string }> = {
  none: { label: "Waiting on client", cls: "bg-slate-100 text-slate-700" },
  building: { label: "Building plan + searching", cls: "bg-indigo-50 text-indigo-700" },
  ready_for_review: { label: "Ready for your review", cls: "bg-amber-100 text-amber-800" },
  approved: { label: "Showing to client", cls: "bg-emerald-100 text-emerald-800" },
  failed: { label: "Needs attention", cls: "bg-red-100 text-red-700" },
};

export default function JourneyPanel({
  clientId,
  clientFirstName,
  journey,
  submissions,
}: {
  clientId: string;
  clientFirstName: string;
  journey: JourneyRow | null;
  submissions: IntakeSubmissionRow[];
}) {
  const router = useRouter();
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picks, setPicks] = useState<string[]>(journey?.resources.filter((r) => r.include).map((r) => r.id) ?? []);

  async function call(key: string, fn: () => Promise<Response>, refresh = true) {
    setError(null);
    setBusy(key);
    try {
      const res = await fn();
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong.");
      if (refresh) router.refresh();
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function makeLink() {
    if (journey && !confirm("This turns off the client's current link and makes a new one. Continue?")) return;
    const data = await call("link", () => fetch(`/api/clients/${clientId}/journey`, { method: "POST" }));
    if (data) {
      setLink(data);
      setCopied(false);
    }
  }

  const journeyAction = (key: string, body: object) =>
    call(key, () =>
      fetch(`/api/journeys/${journey!.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
    );

  const deliverableAction = (id: string, action: "approve" | "hide" | "delete") =>
    call(`d-${id}`, () =>
      fetch(`/api/deliverables/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      })
    );

  async function approve() {
    const saved = await journeyAction("picks", { action: "resources", include: picks });
    if (saved) await journeyAction("approve", { action: "approve" });
  }

  const smsBody = link
    ? `Hi ${clientFirstName}, here's your private Pinder's Prosperity Group page. It walks you step by step and your plan shows up here when it's ready: ${link.url}`
    : "";
  const status = STATUS[journey?.planStatus ?? "none"] ?? STATUS.none;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Client journey page</h2>
          <p className="mt-1 text-sm text-slate-600">
            One private link, screen by screen: ID Club and report, optional freezes, Snapshot and goal questions, then their portal once you approve the plan.
          </p>
        </div>
        <div className="flex gap-2">
          {journey && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => {
                if (confirm("Turn off this client's link? They won't be able to open their page."))
                  call("revoke", () => fetch(`/api/clients/${clientId}/journey`, { method: "DELETE" }));
              }}
              className="rounded-lg bg-white px-3 py-2 text-sm font-medium text-red-700 ring-1 ring-red-200 disabled:opacity-50"
            >
              Turn off link
            </button>
          )}
          <button
            type="button"
            onClick={makeLink}
            disabled={busy !== null}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {busy === "link" ? "Creating…" : journey ? "New link" : "Create client link"}
          </button>
        </div>
      </div>

      {link && (
        <div className="mt-4 rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-sm">
          <p className="break-all font-mono text-xs text-indigo-900">{link.url}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(link.url).catch(() => undefined);
                setCopied(true);
              }}
              className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200"
            >
              {copied ? "Copied" : "Copy link"}
            </button>
            <a href={`sms:?&body=${encodeURIComponent(smsBody)}`} className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200">
              Text it
            </a>
          </div>
          <p className="mt-2 text-xs text-indigo-800">
            Works until {fmt(link.expiresAt)}. Shown only now; make a new one if you lose it.
          </p>
        </div>
      )}

      {error && <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</div>}

      {journey && (
        <div className="mt-5 space-y-5">
          <ol className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {journey.steps.map((s, i) => (
              <li key={i} className={`rounded-lg border px-3 py-2 text-xs ${s.done ? "border-emerald-200 bg-emerald-50" : "border-slate-200"}`}>
                <p className="font-semibold text-slate-800">
                  {s.done ? "✓ " : `${i + 1}. `}
                  {s.label}
                </p>
                {s.detail && <p className="mt-0.5 text-slate-500">{s.detail}</p>}
              </li>
            ))}
          </ol>

          {submissions.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Credit report</h3>
              <ul className="mt-1 divide-y divide-slate-100">
                {submissions.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        Round {s.round} · received {fmt(s.submittedAt)} <span className="font-normal text-slate-500">({s.source}, {s.sizeLabel})</span>
                      </p>
                      <p className="text-xs text-slate-500">
                        {s.bureaus.join(", ") || "Bureaus not detected"} ·{" "}
                        {s.held
                          ? s.downloadedAt
                            ? `Downloaded ${fmt(s.downloadedAt)}; removed from server within 24 hours`
                            : "Held encrypted; download it to 02_Clients"
                          : `Removed from server ${s.purgedAt ? fmt(s.purgedAt) : ""}`}
                      </p>
                    </div>
                    {s.held && (
                      <div className="flex gap-2">
                        <a
                          href={`/api/intake-submissions/${s.id}`}
                          onClick={() => setTimeout(() => router.refresh(), 1500)}
                          className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-300"
                        >
                          Download to Mac
                        </a>
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => call(`del-${s.id}`, () => fetch(`/api/intake-submissions/${s.id}`, { method: "DELETE" }))}
                          className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-red-700 ring-1 ring-red-200 disabled:opacity-50"
                        >
                          Remove now
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Letters and documents (round {journey.round})
              </h3>
              <label className="cursor-pointer rounded-md bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-300">
                {busy === "upload" ? "Uploading…" : "Upload letter PDFs"}
                <input
                  type="file"
                  accept="application/pdf"
                  multiple
                  hidden
                  disabled={busy !== null}
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    e.target.value = "";
                    if (!files.length) return;
                    const form = new FormData();
                    files.forEach((f) => form.append("files", f));
                    form.append("kind", "letter");
                    call("upload", () => fetch(`/api/journeys/${journey.id}/deliverables`, { method: "POST", body: form }));
                  }}
                />
              </label>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Letters from the PPG back office or uploaded here wait for your OK. The client can download them only after you approve.
            </p>
            {journey.deliverables.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">None yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100">
                {journey.deliverables.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {d.title}{" "}
                        <span
                          className={`ml-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                            d.status === "approved"
                              ? "bg-emerald-100 text-emerald-800"
                              : d.status === "pending"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {d.status === "approved" ? "Client can download" : d.status === "pending" ? "Waiting for your OK" : "Hidden"}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">
                        Round {d.round} · {d.source === "pipeline" ? "from PPG back office" : "uploaded here"} · {fmt(d.createdAt)}
                        {d.clientDownloadedAt ? ` · client downloaded ${fmt(d.clientDownloadedAt)}` : ""}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <a href={`/api/deliverables/${d.id}`} className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-300">
                        Read
                      </a>
                      {d.status !== "approved" ? (
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => deliverableAction(d.id, "approve")}
                          className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          Approve for client
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => deliverableAction(d.id, "hide")}
                          className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-300 disabled:opacity-50"
                        >
                          Hide
                        </button>
                      )}
                      {d.status !== "approved" && (
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => {
                            if (confirm(`Delete "${d.title}"?`)) deliverableAction(d.id, "delete");
                          }}
                          className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-red-700 ring-1 ring-red-200 disabled:opacity-50"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {journey.profile && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Goal answers</h3>
              <pre className="mt-1 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 font-sans text-xs text-slate-700">{journey.profile}</pre>
            </div>
          )}

          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Plan</h3>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${status.cls}`}>{status.label}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {journey.planId && (
                  <Link
                    href={`/clients/${clientId}/plans/${journey.planId}`}
                    className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-300"
                  >
                    Review full plan
                  </Link>
                )}
                {journey.profile && journey.planStatus !== "building" && (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => journeyAction("rebuild", { action: "rebuild" })}
                    className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-300 disabled:opacity-50"
                  >
                    {journey.planId ? "Rebuild with Claude here" : "Build plan with Claude here"}
                  </button>
                )}
                {journey.planStatus === "ready_for_review" && (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={approve}
                    className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Approve and show to client
                  </button>
                )}
                {journey.hasLivePlan && (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => journeyAction("unapprove", { action: "unapprove" })}
                    className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-300 disabled:opacity-50"
                  >
                    Hide from client
                  </button>
                )}
              </div>
            </div>
            {journey.planError && <p className="mt-2 text-sm text-red-700">{journey.planError}</p>}
            {journey.hasLivePlan && journey.planStatus !== "approved" && (
              <p className="mt-2 text-sm text-slate-500">The client still sees the earlier approved plan until you approve this one.</p>
            )}
            {journey.planStatus === "building" && (
              <p className="mt-2 text-sm text-slate-500">This takes a few minutes. Refresh the page to check.</p>
            )}
          </div>

          {journey.resources.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Resources found ({picks.length} of {journey.resources.length} picked)
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Untick anything you don&apos;t want the client to see. Open each link to check it before approving.
              </p>
              <ul className="mt-2 space-y-2">
                {journey.resources.map((r) => (
                  <li key={r.id} className="rounded-lg border border-slate-200 p-3">
                    <label className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={picks.includes(r.id)}
                        disabled={journey.planStatus === "approved"}
                        onChange={() => setPicks((p) => (p.includes(r.id) ? p.filter((x) => x !== r.id) : [...p, r.id]))}
                        className="mt-1"
                      />
                      <span className="text-sm">
                        <span className="font-medium text-slate-900">{r.title}</span>{" "}
                        <span className="text-xs text-slate-500">
                          {r.provider} · {r.scope}
                        </span>
                        <span className="block text-xs text-slate-600">{r.whyItFits}</span>
                        <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-xs text-indigo-600 underline break-all">
                          {r.url}
                        </a>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              {journey.droppedNote && <p className="mt-2 text-xs text-slate-500">Left out: {journey.droppedNote}</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
