"use client";

import { useRef, useState } from "react";

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const BUREAUS = ["TransUnion", "Experian", "Equifax"];

type Report = { content: string; source: "paste" | "upload"; bureaus: string[]; sizeLabel: string };

function sizeLabel(bytes: number): string {
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function inspect(content: string, source: "paste" | "upload"): Report {
  const bureaus = BUREAUS.filter((b) => content.toLowerCase().includes(b.toLowerCase()));
  return { content, source, bureaus, sizeLabel: sizeLabel(new Blob([content]).size) };
}

async function gzip(content: string): Promise<{ blob: Blob; encoding: "gzip" | "identity" }> {
  const raw = new Blob([content], { type: "text/plain" });
  if (typeof CompressionStream === "undefined") return { blob: raw, encoding: "identity" };
  try {
    const stream = raw.stream().pipeThrough(new CompressionStream("gzip"));
    const blob = await new Response(stream).blob();
    return { blob, encoding: "gzip" };
  } catch {
    return { blob: raw, encoding: "identity" };
  }
}

export default function IntakeForm({ token, firstName }: { token: string; firstName: string }) {
  const [report, setReport] = useState<Report | null>(null);
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  const pasteBox = useRef<HTMLTextAreaElement>(null);

  function accept(content: string, source: "paste" | "upload") {
    setError(null);
    if (!content || content.trim().length < 200) {
      setError("Nothing usable was pasted. In ID Club, tap \"Copy HTML\" on your report, then come back and paste.");
      return;
    }
    const r = inspect(content, source);
    if (r.bureaus.length === 0) {
      setError("That doesn't look like your credit report. Please copy the report itself from ID Club and try again.");
      return;
    }
    setReport(r);
  }

  function onPaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    e.preventDefault();
    const data = e.clipboardData.getData("text/html") || e.clipboardData.getData("text/plain");
    accept(data, "paste");
  }

  async function pasteFromButton() {
    setError(null);
    try {
      const text = await navigator.clipboard.readText();
      accept(text, "paste");
    } catch {
      // Some phones block the button; fall back to press-and-hold paste.
      pasteBox.current?.focus();
      setError("Press and hold inside the box below, then tap Paste.");
    }
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    accept(await file.text(), "upload");
  }

  async function submit() {
    if (!report) return;
    if (!consent) {
      setError("Please tick the box to give us permission first.");
      return;
    }
    setError(null);
    setStatus("sending");
    try {
      const { blob, encoding } = await gzip(report.content);
      if (blob.size > MAX_UPLOAD_BYTES) throw new Error("That report is too large to send here. Please contact us.");
      const form = new FormData();
      form.append("report", blob, "report");
      form.append("encoding", encoding);
      form.append("source", report.source);
      form.append("consent", "yes");
      const res = await fetch(`/api/intake/${token}`, { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
      setStatus("done");
      setReport(null);
    } catch (err) {
      setStatus("idle");
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
  }

  if (status === "done") {
    return (
      <div className="py-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-2xl text-emerald-700">
          ✓
        </div>
        <h2 className="mt-3 text-lg font-semibold">Got it, thank you{firstName ? `, ${firstName}` : ""}!</h2>
        <p className="mt-2 text-sm text-slate-600">
          Your report is safely with us. Your advisor will review it and reach out with next steps.
          You can close this page.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-700">
        {firstName ? `Hi ${firstName}! ` : ""}This takes about a minute.
      </p>

      <ol className="space-y-3 text-sm text-slate-800">
        <li className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0b1f3a] text-xs font-bold text-[#d4a73a]">1</span>
          <span>Open the <strong>ID Club</strong> app and sign in.</span>
        </li>
        <li className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0b1f3a] text-xs font-bold text-[#d4a73a]">2</span>
          <span>Open your credit report and tap <strong>Copy HTML</strong>.</span>
        </li>
        <li className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0b1f3a] text-xs font-bold text-[#d4a73a]">3</span>
          <span>Come back here and tap <strong>Paste my report</strong>.</span>
        </li>
      </ol>

      {report ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm">
          <p className="font-semibold text-emerald-800">Report ready to send ✓</p>
          <p className="mt-1 text-emerald-700">
            Found {report.bureaus.join(", ")} ({report.sizeLabel})
          </p>
          <button type="button" onClick={() => setReport(null)} className="mt-2 text-xs font-medium text-emerald-800 underline">
            Start over
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={pasteFromButton}
            className="w-full rounded-xl bg-[#d4a73a] px-4 py-3.5 text-base font-semibold text-[#0b1f3a] shadow-sm active:scale-[0.99]"
          >
            Paste my report
          </button>
          <textarea
            ref={pasteBox}
            onPaste={onPaste}
            value=""
            onChange={() => undefined}
            rows={3}
            aria-label="Paste your credit report here"
            placeholder="Or press and hold here, then tap Paste"
            className="w-full resize-none rounded-xl border-2 border-dashed border-slate-300 p-3 text-sm placeholder:text-slate-400 focus:border-[#d4a73a] focus:outline-none"
          />
          <label className="block text-center text-xs text-slate-500">
            Saved the report as a file instead?{" "}
            <span className="font-medium text-[#0b1f3a] underline">Upload it</span>
            <input type="file" accept=".html,.htm,text/html,text/plain" onChange={onFile} className="sr-only" />
          </label>
        </>
      )}

      <label className="flex items-start gap-3 text-sm text-slate-700">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => {
            setConsent(e.target.checked);
            if (e.target.checked) setError(null);
          }}
          className="mt-0.5 h-5 w-5 shrink-0 accent-[#0b1f3a]"
        />
        <span>
          This is my own credit report. I give Pinder&apos;s Prosperity Group permission to review it to
          help me with my credit and financial goals.
        </span>
      </label>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</div>
      )}

      <button
        type="button"
        onClick={submit}
        disabled={!report || status === "sending"}
        className="w-full rounded-xl bg-[#0b1f3a] px-4 py-3.5 text-base font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
      >
        {status === "sending" ? "Sending securely…" : "Send my report"}
      </button>
    </div>
  );
}
