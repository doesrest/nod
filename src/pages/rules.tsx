import { Hono } from "hono";
import { choice, optional, Problem, text } from "../platform/fields";
import type { IconName } from "../platform/icons";
import { goTo, readForm, show } from "../platform/page";
import type { App } from "../platform/space";
import { Badge, Card, Choice, Dot, Head, Icon, IconButton, type Option, type Tone } from "../platform/ui";
import { listAgents } from "../gate/agents";
import { money } from "../gate/requests";
import { addRule, listRules, moveRule, removeRule } from "../gate/rules";
import type { Decision, Rule } from "../gate/types";

export const rules = new Hono<App>();

const DECISIONS: Record<Decision, { label: string; icon: IconName; tone: Tone }> = {
  allow: { label: "Allow", icon: "check", tone: "good" },
  ask: { label: "Ask me", icon: "hand", tone: "waiting" },
  refuse: { label: "Refuse", icon: "ban", tone: "bad" },
};

const OPTIONS: Option[] = Object.entries(DECISIONS).map(([value, look]) => ({ value, ...look }));

export function toCents(value: string | undefined, field: string): number | undefined {
  if (!value) return undefined;
  const amount = Number(value.replace(/[$,\s]/g, ""));
  if (!Number.isFinite(amount) || amount < 0 || amount > 1_000_000) throw new Problem(400, "Enter an amount such as 25 or 9.90.", field);
  return Math.round(amount * 100);
}

const RuleRow = ({ rule, isFirst, isLast }: { rule: Rule; isFirst: boolean; isLast: boolean }) => (
  <li class="between">
    <Dot {...DECISIONS[rule.decision]} />
    <span class="grow rule">
      <code>{rule.action}</code>
      {rule.agent && <Badge tone="calm" icon="bot">{rule.agent}</Badge>}
      {rule.above !== null && <Badge tone="calm" icon="chevron-right">{money(rule.above)}</Badge>}
    </span>
    <span class="buttons tight">
      {!isFirst && <IconButton action={`/rules/${rule.id}/up`} label="Move up" icon="arrow-up" />}
      {!isLast && <IconButton action={`/rules/${rule.id}/down`} label="Move down" icon="arrow-down" />}
      <IconButton action={`/rules/${rule.id}/remove`} label="Remove" icon="trash-2" tone="bad" confirm="Remove this rule?" />
    </span>
  </li>
);

rules.get("/rules", async (c) => {
  const space = c.get("space");
  const [all, agents] = await Promise.all([listRules(space), listAgents(space)]);
  return show(
    c,
    "Rules",
    <div class="narrow">
      <Head title="Rules" lead="The first rule that fits decides. If none does, you’re asked." />
      <Card>
        <ul class="log flush">
          {all.map((rule, index) => <RuleRow rule={rule} isFirst={index === 0} isLast={index === all.length - 1} />)}
          <li class="between">
            <Dot {...DECISIONS.ask} />
            <span class="grow muted">Everything else</span>
          </li>
        </ul>
      </Card>
      <Card title="Add a rule" icon="plus">
        <form method="post" action="/rules" class="stack">
          <Choice name="decision" label="What happens" options={OPTIONS} />
          <div class="fields">
            <label>Action<input name="action" required maxlength={120} placeholder="refund.*" /></label>
            <label>Agent<input name="agent" maxlength={60} placeholder="Any agent" list="agents" /></label>
            <label>Above<input name="above" inputmode="decimal" maxlength={12} placeholder="Any amount" /></label>
          </div>
          <datalist id="agents">{agents.map(({ name }) => <option value={name} />)}</datalist>
          <button class="button"><Icon name="plus" size={16} />Add rule</button>
        </form>
      </Card>
    </div>,
  );
});

rules.post("/rules", async (c) => {
  const { decision, action, agent, above } = await readForm(c, {
    decision: choice("What happens", ["allow", "ask", "refuse"]),
    action: text("Action", { max: 120 }),
    agent: optional(text("Agent", { max: 60 })),
    above: optional(text("Amount", { max: 12 })),
  });
  await addRule(c.get("space"), { decision, action, agent, above: toCents(above, "above") });
  return goTo(c, "/rules", "Rule added");
});

rules.post("/rules/:id/remove", async (c) => {
  await removeRule(c.get("space"), c.req.param("id"));
  return goTo(c, "/rules", "Rule removed");
});

rules.post("/rules/:id/:direction{up|down}", async (c) => {
  await moveRule(c.get("space"), c.req.param("id"), c.req.param("direction") as "up" | "down");
  return goTo(c, "/rules");
});
