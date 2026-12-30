import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { after, before, test } from "node:test";
import { promisify } from "node:util";
import { importSource, startApp } from "./helpers.mjs";

const { Nod, NodError } = await importSource("sdk/typescript/src/index.ts");

let app;

before(async () => {
  app = await startApp();
});

after(() => app.close());

const python = async (script) => (await promisify(execFile)("python3", ["-c", script], { env: { ...process.env, PYTHONPATH: "sdk/python", PYTHONDONTWRITEBYTECODE: "1" } })).stdout;

test("the TypeScript SDK asks, waits and explains mistakes", async () => {
  const nod = new Nod({ key: app.key, url: `${app.url}/` });
  await nod.rules.add({ action: "mail.*", decision: "allow" });
  assert.equal((await nod.requests.decide({ agent: "Support", action: "mail.send" })).status, "allowed");
  const { id } = await nod.requests.ask({ agent: "Support", action: "refund.create", amount: 500 });
  await nod.requests.answer(id, { allow: true, note: "Fine" });
  assert.equal((await nod.requests.get(id)).status, "allowed");
  assert.equal((await nod.agents.set("Support", { budget: 100, period: "day" })).budget, 100);
  assert.equal((await nod.requests.list({ agent: "Support", limit: 5 })).length, 2);
  await assert.rejects(nod.requests.ask({ agent: "", action: "x" }), (error) => error instanceof NodError && error.status === 400 && error.field === "agent");
});

test("the Python SDK does the same", async () => {
  const stdout = await python(`
from doesrest_nod import Nod, NodError
nod = Nod("${app.key}", url="${app.url}")
rule = nod.rules.add("ship.*", decision="refuse")
print(nod.requests.decide("Shop", action="ship.box")["status"])
print(nod.rules.remove(rule["id"]), nod.agents.set("Shop", paused=True)["paused"])
print(len(nod.requests.list(agent="Shop", limit=5)))
try:
    nod.requests.get("missing")
except NodError as error:
    print(error.status)
`);
  assert.equal(stdout, "refused\nTrue True\n1\n404\n");
});
