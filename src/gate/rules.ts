import { newId } from "../platform/crypto";
import { Problem } from "../platform/fields";
import type { Space } from "../platform/space";
import type { Decision, Rule } from "./types";

const MAX_RULES = 200;

export const showRule = ({ id, agent, action, above, decision }: Rule) => ({ id, agent, action, above, decision });

export const listRules = ({ store, workspace }: Space) => store.all<Rule>("SELECT * FROM rules WHERE workspace = ? ORDER BY position", workspace);

const matchesAction = (pattern: string, action: string) => {
  const parts = pattern.toLowerCase().split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`^${parts.join(".*")}$`).test(action.toLowerCase());
};

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function findRule(rules: Rule[], request: { agent: string; action: string; amount: number }): Rule | undefined {
  return rules.find(
    (rule) => (rule.agent === null || sameName(rule.agent, request.agent)) && matchesAction(rule.action, request.action) && (rule.above === null || request.amount > rule.above),
  );
}

export async function addRule({ store, workspace }: Space, { agent, action, above, decision }: { agent?: string; action: string; above?: number; decision: Decision }): Promise<Rule> {
  const { total, last } = (await store.first<{ total: number; last: number | null }>("SELECT count(*) AS total, max(position) AS last FROM rules WHERE workspace = ?", workspace))!;
  if (total >= MAX_RULES) throw new Problem(409, `You can have up to ${MAX_RULES} rules.`);
  const rule: Rule = { id: newId("rule"), position: (last ?? 0) + 1, agent: agent ?? null, action, above: above ?? null, decision };
  await store.run(
    "INSERT INTO rules (id, workspace, position, agent, action, above, decision, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    rule.id, workspace, rule.position, rule.agent, rule.action, rule.above, rule.decision, Date.now(),
  );
  return rule;
}

async function getRule({ store, workspace }: Space, id: string): Promise<Rule> {
  const rule = await store.first<Rule>("SELECT * FROM rules WHERE id = ? AND workspace = ?", id, workspace);
  if (!rule) throw new Problem(404, "This rule doesn’t exist.");
  return rule;
}

export async function moveRule(space: Space, id: string, direction: "up" | "down") {
  const rule = await getRule(space, id);
  const { store, workspace } = space;
  const other =
    direction === "up"
      ? await store.first<Rule>("SELECT * FROM rules WHERE workspace = ? AND position < ? ORDER BY position DESC LIMIT 1", workspace, rule.position)
      : await store.first<Rule>("SELECT * FROM rules WHERE workspace = ? AND position > ? ORDER BY position LIMIT 1", workspace, rule.position);
  if (!other) return;
  await store.batch([
    store.query("UPDATE rules SET position = ? WHERE id = ?", other.position, rule.id),
    store.query("UPDATE rules SET position = ? WHERE id = ?", rule.position, other.id),
  ]);
}

export async function removeRule(space: Space, id: string) {
  await getRule(space, id);
  await space.store.run("DELETE FROM rules WHERE id = ?", id);
}
