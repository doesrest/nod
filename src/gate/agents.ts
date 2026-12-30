import { Problem } from "../platform/fields";
import type { Space } from "../platform/space";
import type { Agent, Period } from "./types";

export const LOOKS = 8;

export function periodStart(period: Period, now = Date.now()): number {
  const date = new Date(now);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), period === "day" ? date.getUTCDate() : 1);
}

export interface AgentWithSpending extends Agent {
  spent: number;
  allowed: number;
  refused: number;
}

export const showAgent = ({ name, paused, budget, period, spent }: AgentWithSpending) => ({ name, paused: Boolean(paused), budget, period, spent });

export async function ensureAgent(space: Space, name: string): Promise<Agent> {
  const { store, workspace } = space;
  await store.run(
    "INSERT INTO agents (workspace, name, look, created_at) SELECT ?, ?, (SELECT count(*) FROM agents WHERE workspace = ?) % ?, ? WHERE true ON CONFLICT DO NOTHING",
    workspace, name, workspace, LOOKS, Date.now(),
  );
  return getAgent(space, name);
}

export async function getAgent({ store, workspace }: Space, name: string): Promise<Agent> {
  const agent = await store.first<Agent>("SELECT * FROM agents WHERE workspace = ? AND name = ?", workspace, name);
  if (!agent) throw new Problem(404, "This agent hasn’t asked for anything yet.");
  return agent;
}

export const listAgents = ({ store, workspace }: Space) =>
  store.all<AgentWithSpending>(
    `SELECT agents.*,
      (SELECT coalesce(sum(amount), 0) FROM requests WHERE requests.workspace = agents.workspace AND requests.agent = agents.name AND status = 'allowed'
        AND decided_at >= CASE agents.period WHEN 'day' THEN ? ELSE ? END) AS spent,
      (SELECT count(*) FROM requests WHERE requests.workspace = agents.workspace AND requests.agent = agents.name AND status = 'allowed') AS allowed,
      (SELECT count(*) FROM requests WHERE requests.workspace = agents.workspace AND requests.agent = agents.name AND status = 'refused') AS refused
    FROM agents WHERE workspace = ? ORDER BY created_at, look`,
    periodStart("day"), periodStart("month"), workspace,
  );

export async function setBudget(space: Space, name: string, budget: number | null, period: Period) {
  await ensureAgent(space, name);
  await space.store.run("UPDATE agents SET budget = ?, period = ? WHERE workspace = ? AND name = ?", budget, period, space.workspace, name);
}

export async function setPaused(space: Space, name: string, paused: boolean) {
  await getAgent(space, name);
  await space.store.run("UPDATE agents SET paused = ? WHERE workspace = ? AND name = ?", Number(paused), space.workspace, name);
}
