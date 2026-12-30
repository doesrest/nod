import { newId } from "../platform/crypto";
import { Problem } from "../platform/fields";
import type { Services, Space } from "../platform/space";
import { ensureAgent, getAgent, periodStart } from "./agents";
import { findRule, listRules } from "./rules";
import type { Request, Status } from "./types";

const DAY = 24 * 60 * 60_000;
const LOOK_AGAIN = 1000;

export const ALLOW = "Allow";
export const REFUSE = "Refuse";

export const money = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

export const showRequest = (request: Request) => ({
  id: request.id,
  agent: request.agent,
  action: request.action,
  detail: request.detail,
  amount: request.amount,
  status: request.status,
  reason: request.reason,
  decidedBy: request.decided_by,
  createdAt: request.created_at,
  expiresAt: request.expires_at,
  decidedAt: request.decided_at,
});

export async function getRequest({ store, workspace }: Space, id: string): Promise<Request> {
  const request = await store.first<Request>("SELECT * FROM requests WHERE id = ? AND workspace = ?", id, workspace);
  if (!request) throw new Problem(404, "This request doesn’t exist.");
  return request;
}

interface Filter {
  status?: Status;
  agent?: string;
  before?: number;
  limit?: number;
}

export const listRequests = ({ store, workspace }: Space, { status, agent, before, limit = 50 }: Filter = {}) =>
  store.all<Request>(
    "SELECT * FROM requests WHERE workspace = ? AND (? IS NULL OR status = ?) AND (? IS NULL OR agent = ?) AND created_at < ? ORDER BY created_at DESC LIMIT ?",
    workspace, status ?? null, status ?? null, agent ?? null, agent ?? null, before ?? Number.MAX_SAFE_INTEGER, limit,
  );

export async function countWaiting({ store, workspace }: Space): Promise<number> {
  return (await store.first<{ total: number }>("SELECT count(*) AS total FROM requests WHERE workspace = ? AND status = 'waiting'", workspace))!.total;
}

async function settle(space: Space, request: Request, status: "allowed" | "refused", reason: string | null, decidedBy: string): Promise<boolean> {
  const agent = await getAgent(space, request.agent);
  const settled = await space.store.run(
    `UPDATE requests SET status = ?, reason = ?, decided_by = ?, decided_at = ? WHERE id = ? AND status = 'waiting' AND (? = 'refused' OR amount = 0 OR ? IS NULL OR amount + (
      SELECT coalesce(sum(spent.amount), 0) FROM requests AS spent WHERE spent.workspace = requests.workspace AND spent.agent = requests.agent AND spent.status = 'allowed' AND spent.decided_at >= ?
    ) <= ?)`,
    status, reason, decidedBy, Date.now(), request.id, status, agent.budget, periodStart(agent.period), agent.budget,
  );
  if (!settled) return false;
  const verb = status === "allowed" ? "Allowed" : "Refused";
  await space.tell(space.workspace, { type: `request.${status}`, title: `${verb}: ${request.action} for ${request.agent}`, detail: reason ?? undefined, path: `/requests/${request.id}`, subject: request.id });
  return true;
}

interface Question {
  agent: string;
  action: string;
  detail?: string;
  amount?: number;
  wait?: number;
}

const pause = (duration: number) => new Promise((resolve) => setTimeout(resolve, duration));

async function waitForAnswer(space: Space, id: string, seconds: number): Promise<Request> {
  const deadline = Date.now() + seconds * 1000;
  let request = await getRequest(space, id);
  while (request.status === "waiting" && Date.now() < deadline) {
    await pause(LOOK_AGAIN);
    request = await getRequest(space, id);
  }
  return request;
}

export async function askPermission(space: Space, { agent: name, action, detail, amount = 0, wait = 0 }: Question): Promise<Request> {
  await space.spend(space.workspace, "requests", 1);
  const agent = await ensureAgent(space, name);
  const id = newId("req");
  const now = Date.now();
  await space.store.run(
    "INSERT INTO requests (id, workspace, agent, action, detail, amount, status, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, 'waiting', ?, ?)",
    id, space.workspace, agent.name, action, detail ?? null, amount, now, now + DAY,
  );
  const request = await getRequest(space, id);

  if (agent.paused) {
    await settle(space, request, "refused", "This agent is paused.", "Pause");
    return getRequest(space, id);
  }
  const rule = findRule(await listRules(space), request);
  if (rule?.decision === "refuse") {
    await settle(space, request, "refused", "A rule refuses this.", "Rule");
    return getRequest(space, id);
  }
  if (rule?.decision === "allow") {
    if (!(await settle(space, request, "allowed", null, "Rule"))) await settle(space, request, "refused", "This would go over the agent’s budget.", "Budget");
    return getRequest(space, id);
  }

  const title = amount ? `${agent.name} asks: ${action}, ${money(amount)}` : `${agent.name} asks: ${action}`;
  await space.tell(space.workspace, { type: "request.waiting", title, detail, path: `/requests/${id}`, needsPerson: true, subject: id, options: [ALLOW, REFUSE] });
  return waitForAnswer(space, id, wait);
}

export async function answerRequest(space: Space, id: string, allowed: boolean, note?: string): Promise<Request> {
  const request = await getRequest(space, id);
  if (request.status !== "waiting") throw new Problem(409, "This request was already decided.");
  if (await settle(space, request, allowed ? "allowed" : "refused", note ?? null, space.actor)) return getRequest(space, id);
  if ((await getRequest(space, id)).status !== "waiting") throw new Problem(409, "Someone else just decided this.");
  throw new Problem(409, "This would go over the agent’s budget. Raise the budget first, or refuse.");
}

export async function work({ store }: Services) {
  await store.run("UPDATE requests SET status = 'expired', reason = 'Nobody answered within a day.', decided_at = ? WHERE status = 'waiting' AND expires_at < ?", Date.now(), Date.now());
}
