import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { snapshotResult, SNAPSHOT_QUESTIONS, type Snapshot } from "../src/lib/snapshot";
import { QuestionnaireSchema, parseMailed, nextReportDate, NEXT_REPORT_AFTER_DAYS, profileText } from "../src/lib/journey";
import { checkReport, htmlToText, reportFileName } from "../src/lib/intake";
import { toClientView } from "../src/lib/planView";
import { ClientPlanSchema } from "../src/lib/types";
import { checkPipelineKey } from "../src/lib/pipeline";

const all = (v: Snapshot[keyof Snapshot]): Snapshot => ({ late: v, util: v, coll: v, inc: v, dti: v, buf: v });

test("Snapshot tiers match pinderspg.com thresholds (75% / 45%)", () => {
  assert.equal(snapshotResult(all("3"), "home").tier, "Strong starting point");
  assert.equal(snapshotResult(all("0"), "home").tier, "Foundation first");
  // 11 of 18 = 61% -> middle tier
  const mid: Snapshot = { late: "2", util: "1", coll: "1", inc: "3", dti: "2", buf: "2" };
  assert.equal(snapshotResult(mid, "home").tier, "Some areas to work on");
  // 14 of 18 = 78% -> strong
  assert.equal(snapshotResult({ ...all("2"), late: "3", util: "3" }, "car").tier, "Strong starting point");
});

test("Snapshot focus: two weakest, ties broken late > coll > util > dti > inc > buf", () => {
  const r = snapshotResult({ late: "3", util: "0", coll: "0", inc: "3", dti: "3", buf: "3" }, "home");
  assert.equal(r.levers.length, 2);
  assert.match(r.levers[0], /^Collections/);
  assert.match(r.levers[1], /^Card balances/);
  assert.match(snapshotResult(all("3"), "home").levers[0], /^Keep doing what works/);
});

test("Snapshot questions and the copy carry no score promises", () => {
  assert.equal(SNAPSHOT_QUESTIONS.length, 6);
  const text = JSON.stringify(SNAPSHOT_QUESTIONS) + JSON.stringify(snapshotResult(all("1"), "business"));
  assert.doesNotMatch(text, /\b\d{2,3}\s?points?\b|guarantee|credit repair/i);
});

const baseAnswers = {
  goal: "home",
  city: "Columbus",
  state: "oh",
  zip: "43215",
  householdSize: "2",
  incomeRange: "50_75k",
  employment: "w2",
  military: "veteran",
  timeline: "6_12",
  savingsOnHand: "2k_5k",
};

test("Questionnaire accepts Snapshot answers and puts them in the profile", () => {
  const q = QuestionnaireSchema.parse({ ...baseAnswers, snapshot: all("2") });
  assert.equal(q.state, "OH");
  assert.match(profileText(q), /Snapshot answers.*Payment history: Solid/);
  assert.equal(QuestionnaireSchema.safeParse({ ...baseAnswers, snapshot: { ...all("2"), late: "9" } }).success, false);
  assert.equal(QuestionnaireSchema.safeParse({ ...baseAnswers, zip: "4321" }).success, false);
});

test("Mailed rounds parse safely and the next report date is 35 days out", () => {
  assert.deepEqual(parseMailed("not json"), {});
  assert.deepEqual(parseMailed('["x"]'), {});
  assert.deepEqual(parseMailed('{"1":"2026-12-20T00:00:00.000Z","x":"2026-12-20","2":"nope"}'), { "1": "2026-12-20T00:00:00.000Z" });
  const d = nextReportDate("2026-12-20T00:00:00.000Z");
  assert.equal(Math.round((d.getTime() - Date.parse("2026-12-20T00:00:00.000Z")) / 86_400_000), NEXT_REPORT_AFTER_DAYS);
});

test("Report check: needs a bureau name and enough text; never keeps scripts", () => {
  const fake = readFileSync("tests/fixtures/sample_report_TEST.html", "utf8");
  const ok = checkReport(fake);
  assert.equal(ok.ok, true);
  assert.equal(checkReport("<html><body>hello</body></html>").ok, false);
  assert.doesNotMatch(htmlToText('<script>alert("x")</script><td>TransUnion</td>'), /alert/);
  assert.equal(reportFileName("Jordan T Sample", new Date("2026-12-15T12:00:00Z")), "Jordan_T_Sample_CreditReport_2026-12-15.html");
});

test("Client view drops point targets, guarantees and 'credit repair' from disclaimers, and unticked resources", () => {
  const plan = ClientPlanSchema.parse(JSON.parse(readFileSync("tests/fixtures/plan_TEST.json", "utf8")).plan);
  plan.disclaimers = ["Education only.", "Expect +120 points.", "We guarantee approval.", "Our credit repair service."];
  const resources = [
    { id: "r1", title: "Kept", provider: "x", type: "grant", scope: "local", whatItIs: "x", whyItFits: "x", eligibility: "x", url: "https://example.org/a", include: true },
    { id: "r2", title: "Unticked", provider: "x", type: "grant", scope: "local", whatItIs: "x", whyItFits: "x", eligibility: "x", url: "https://example.org/b", include: false },
  ] as const;
  const v = toClientView(plan, [...resources], false);
  assert.deepEqual(v.disclaimers, ["Education only."]);
  assert.deepEqual(v.resources.map((r) => r.title), ["Kept"]);
  assert.equal(v.budget, null);
  assert.equal(v.months[0].actions[0].id, "m1a1");
});

test("Pipeline key: off when unset or short, rejects wrong keys", () => {
  const req = (h?: string) => ({ headers: new Headers(h ? { authorization: h } : {}) }) as never;
  delete process.env.PPG_PIPELINE_KEY;
  assert.equal(checkPipelineKey(req("Bearer x")).ok, false);
  process.env.PPG_PIPELINE_KEY = "short";
  assert.equal(checkPipelineKey(req("Bearer short")).ok, false);
  process.env.PPG_PIPELINE_KEY = "k".repeat(40);
  assert.equal(checkPipelineKey(req()).ok, false);
  assert.equal(checkPipelineKey(req("Bearer " + "k".repeat(39))).ok, false);
  assert.equal(checkPipelineKey(req("Bearer " + "k".repeat(40))).ok, true);
});
