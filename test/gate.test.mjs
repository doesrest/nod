import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startApp } from "./helpers.mjs";

let app;
let agentKey;

before(async () => {
  app = await startApp();
  agentKey = await app.createKey("agent");
});

after(() => app.close());

const ask = async (input, key = agentKey) => (await app.api("POST", "/requests", { agent: "Support", ...input }, key)).body;
const rule = (input) => app.api("POST", "/rules", input);
const clearRules = async () => {
  for (const { id } of (await app.api("GET", "/rules")).body.rules) await app.api("DELETE", `/rules/${id}`);
};

test("a person is asked when no rule fits", async () => {
  const request = await ask({ action: "email.send", detail: "Write to Ana" });
  assert.equal(request.status, "waiting");
  const page = await (await app.get("/requests")).text();
  assert.match(page, /Write to Ana/);
  assert.equal((await app.post(`/requests/${request.id}`, { answer: "allow", note: "Go ahead" })).status, 303);
  const answered = (await app.api("GET", `/requests/${request.id}`, null, agentKey)).body;
  assert.deepEqual([answered.status, answered.reason, answered.decidedBy], ["allowed", "Go ahead", "You"]);
  assert.equal((await app.api("POST", `/requests/${request.id}/answer`, { allow: false })).status, 409);
});

test("the first rule that fits decides", async () => {
  await rule({ action: "refund.*", above: 5000, decision: "ask" });
  await rule({ action: "refund.*", decision: "allow" });
  await rule({ action: "*.delete", decision: "refuse" });
  await rule({ action: "report.read", agent: "Analyst", decision: "allow" });
  assert.equal((await ask({ action: "refund.create", amount: 5000 })).status, "allowed");
  assert.equal((await ask({ action: "Refund.Create", amount: 5001 })).status, "waiting");
  assert.equal((await ask({ action: "customer.delete" })).status, "refused");
  assert.equal((await ask({ action: "report.read" })).status, "waiting");
  assert.equal((await ask({ action: "report.read", agent: "analyst" })).status, "allowed");
  assert.equal((await ask({ action: "refundXcreate" })).status, "waiting");
});

test("rules can change places", async () => {
  await clearRules();
  await rule({ action: "a", decision: "refuse" });
  const { body } = await rule({ action: "a", decision: "allow" });
  assert.equal((await ask({ action: "a" })).status, "refused");
  await app.api("POST", `/rules/${body.id}/move`, { direction: "up" });
  assert.equal((await ask({ action: "a" })).status, "allowed");
});

test("a budget holds, even when requests come at the same moment", async () => {
  await clearRules();
  await rule({ action: "buy", decision: "allow" });
  await app.api("PATCH", "/agents/Buyer", { budget: 10_000, period: "day" });
  const answers = await Promise.all(Array.from({ length: 12 }, () => ask({ agent: "Buyer", action: "buy", amount: 3000 })));
  assert.equal(answers.filter(({ status }) => status === "allowed").length, 3);
  assert.match(answers.find(({ status }) => status === "refused").reason, /budget/);
  const buyer = (await app.api("GET", "/agents")).body.agents.find(({ name }) => name === "Buyer");
  assert.equal(buyer.spent, 9000);

  const asked = await ask({ agent: "Buyer", action: "other", amount: 3000 });
  const over = await app.api("POST", `/requests/${asked.id}/answer`, { allow: true });
  assert.equal(over.status, 409);
  assert.match(over.body.error.message, /budget/);
});

test("a paused agent gets nothing", async () => {
  await app.post("/agents/Buyer/pause", { paused: "true" });
  assert.equal((await ask({ agent: "Buyer", action: "buy" })).status, "refused");
  await app.post("/agents/Buyer/pause", { paused: "false" });
  assert.equal((await ask({ agent: "Buyer", action: "buy" })).status, "allowed");
});

test("an agent can wait for the answer", async () => {
  const waiting = ask({ action: "publish", wait: 10 });
  let open;
  while (!open) open = (await app.api("GET", "/requests?status=waiting")).body.requests.find(({ action }) => action === "publish");
  await app.api("POST", `/requests/${open.id}/answer`, { allow: false, note: "Not today" });
  const answer = await waiting;
  assert.deepEqual([answer.status, answer.reason], ["refused", "Not today"]);
});

test("an agent can’t decide for itself", async () => {
  const { id } = await ask({ action: "secret" });
  for (const [method, path, body] of [["POST", `/requests/${id}/answer`, { allow: true }], ["POST", "/rules", { action: "*", decision: "allow" }], ["PATCH", "/agents/Support", { budget: 1 }]]) {
    assert.equal((await app.api(method, path, body, agentKey)).status, 403, path);
  }
  const { result } = await app.mcp("tools/list", {}, agentKey);
  assert.deepEqual(result.tools.map(({ name }) => name), ["ask_permission", "get_request", "list_requests", "list_rules", "list_agents"]);
});

test("the log exports safely", async () => {
  await ask({ action: "=cmd()", detail: 'He said "hi"' });
  const response = await app.get("/log.csv");
  const csv = await response.text();
  assert.match(csv, /"'=cmd\(\)","He said ""hi"""/);
});

test("every page opens and needs a session", async () => {
  const [{ id }] = (await app.api("GET", "/requests")).body.requests;
  for (const path of ["/requests", `/requests/${id}`, "/rules", "/agents", "/agents/Support", "/log", "/log?status=refused", "/settings"]) {
    assert.equal((await app.get(path)).status, 200, path);
    assert.equal((await fetch(app.url + path, { redirect: "manual" })).headers.get("location"), "/login", path);
  }
});
