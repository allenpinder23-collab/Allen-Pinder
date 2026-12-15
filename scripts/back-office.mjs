#!/usr/bin/env node
// PPG back office helper: pick up client reports and hand back letters and plans.
// Needs APP_URL and PPG_PIPELINE_KEY in the environment. Node 20+ (built-in fetch).
//
//   node scripts/back-office.mjs list
//   node scripts/back-office.mjs pickup <reportId> <outDir>
//   node scripts/back-office.mjs letters <journeyId> <round> <file.pdf> [more.pdf ...]
//   node scripts/back-office.mjs plan <journeyId> <plan.json>      (JSON: { plan, resources? })
//
// pickup writes <outDir>/<Name>_CreditReport_<date>_Round<N>.html plus a goal-answers .txt and
// meta.json. The server deletes its copy 24 hours after pickup, so file it right away.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";

const APP_URL = (process.env.APP_URL || "").replace(/\/$/, "");
const KEY = process.env.PPG_PIPELINE_KEY || "";
if (!APP_URL || !KEY) {
  console.error("Set APP_URL and PPG_PIPELINE_KEY first.");
  process.exit(1);
}
const auth = { Authorization: `Bearer ${KEY}` };

async function call(path, init = {}) {
  const res = await fetch(APP_URL + path, { ...init, headers: { ...auth, ...(init.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${data.error || res.statusText}${data.issues ? " " + JSON.stringify(data.issues) : ""}`);
  return data;
}

const [cmd, ...args] = process.argv.slice(2);

try {
  if (cmd === "list") {
    const { reports } = await call("/api/pipeline/reports");
    if (!reports.length) console.log("No new reports.");
    for (const r of reports) console.log(`${r.id}  ${r.clientName}  round ${r.round}  ${r.submittedAt}  journey ${r.journeyId}  [${r.bureaus.join(", ")}]`);
  } else if (cmd === "pickup") {
    const [id, outDir] = args;
    if (!id || !outDir) throw new Error("Usage: pickup <reportId> <outDir>");
    const r = await call(`/api/pipeline/reports/${encodeURIComponent(id)}`);
    await mkdir(outDir, { recursive: true });
    const htmlName = r.fileName.replace(/\.html$/i, `_Round${r.round}.html`);
    await writeFile(join(outDir, htmlName), r.html, { mode: 0o600 });
    if (r.profile) await writeFile(join(outDir, htmlName.replace(/\.html$/, "_GoalAnswers.txt")), r.profile + "\n", { mode: 0o600 });
    await writeFile(
      join(outDir, "meta.json"),
      JSON.stringify({ reportId: r.id, journeyId: r.journeyId, clientName: r.clientName, round: r.round, file: htmlName }, null, 2)
    );
    console.log(`Saved ${htmlName} for ${r.clientName} (round ${r.round}). Journey ${r.journeyId}.`);
  } else if (cmd === "letters") {
    const [journeyId, round, ...files] = args;
    if (!journeyId || !round || !files.length) throw new Error("Usage: letters <journeyId> <round> <file.pdf> ...");
    const form = new FormData();
    form.append("kind", "letter");
    form.append("round", String(round));
    for (const f of files) form.append("files", new Blob([await readFile(f)], { type: "application/pdf" }), basename(f));
    const r = await call(`/api/pipeline/journeys/${encodeURIComponent(journeyId)}/deliverables`, { method: "POST", body: form });
    console.log(`Sent ${r.ids.length} letter(s). They wait for Allen's OK before the client sees them.`);
  } else if (cmd === "plan") {
    const [journeyId, file] = args;
    if (!journeyId || !file) throw new Error("Usage: plan <journeyId> <plan.json>");
    const body = await readFile(file, "utf8");
    const r = await call(`/api/pipeline/journeys/${encodeURIComponent(journeyId)}/plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });
    console.log(`Plan ${r.planId} sent. It waits for Allen's review.`);
  } else {
    console.log("Commands: list | pickup <reportId> <outDir> | letters <journeyId> <round> <pdf...> | plan <journeyId> <plan.json>");
    process.exit(cmd ? 1 : 0);
  }
} catch (err) {
  console.error("Error:", err.message);
  process.exit(1);
}
