import { Hono } from "hono";
import { choice, flag, optional, text } from "../platform/fields";
import { goTo, readForm, show } from "../platform/page";
import type { App } from "../platform/space";
import { Badge, Button, Card, Choice, Empty, Head, Meter, Orb, type Option } from "../platform/ui";
import { getAgent, listAgents, setBudget, setPaused, type AgentWithSpending } from "../gate/agents";
import { money } from "../gate/requests";
import { toCents } from "./rules";

export const agents = new Hono<App>();

const PERIODS: Option[] = [
  { value: "month", label: "Each month", icon: "calendar-days" },
  { value: "day", label: "Each day", icon: "sun" },
];

const pathOf = (name: string) => `/agents/${encodeURIComponent(name)}`;

const AgentCard = ({ agent }: { agent: AgentWithSpending }) => (
  <section class="card">
    <header>
      <Orb look={agent.look} size={44} />
      <div>
        <h2>{agent.name}</h2>
        <p class="facts-line">
          <Badge tone="good" icon="check">{agent.allowed}</Badge>
          <Badge tone="bad" icon="ban">{agent.refused}</Badge>
        </p>
      </div>
      <Button
        action={`${pathOf(agent.name)}/pause`}
        label={agent.paused ? "Resume" : "Pause"}
        icon={agent.paused ? "play" : "pause"}
        kind="quiet small"
        values={{ paused: String(!agent.paused) }}
      />
    </header>
    {agent.paused ? <p class="notice bad">Paused. Everything it asks for is refused.</p> : null}
    {agent.budget !== null && (
      <div class="stack tight">
        <Meter value={agent.spent} max={agent.budget} label={`Budget of ${agent.name}`} />
        <p class="between small muted"><span>{money(agent.spent)} spent</span><span>{money(agent.budget)} {agent.period === "day" ? "a day" : "a month"}</span></p>
      </div>
    )}
    <a class="button quiet small" href={pathOf(agent.name)}>{agent.budget === null ? "Set a budget" : "Change the budget"}</a>
  </section>
);

agents.get("/agents", async (c) => {
  const all = await listAgents(c.get("space"));
  return show(
    c,
    "Agents",
    <>
      <Head title="Agents" />
      {all.length ? <div class="grid">{all.map((agent) => <AgentCard agent={agent} />)}</div> : <Empty title="Agents appear when they first ask"><a class="button" href="/settings">Connect an agent</a></Empty>}
    </>,
  );
});

agents.get("/agents/:name", async (c) => {
  const agent = await getAgent(c.get("space"), c.req.param("name"));
  return show(
    c,
    agent.name,
    <div class="narrow">
      <Head title={<span class="with-orb"><Orb look={agent.look} size={44} />{agent.name}</span>} back={{ label: "Agents", href: "/agents" }} />
      <Card title="Budget" icon="wallet">
        <form method="post" action={pathOf(agent.name)} class="stack">
          <label>
            The most it may spend, in dollars
            <input name="budget" inputmode="decimal" maxlength={12} value={agent.budget === null ? "" : String(agent.budget / 100)} placeholder="No limit" />
          </label>
          <Choice name="period" label="Starts again" options={PERIODS} selected={agent.period} />
          <button class="button">Save</button>
        </form>
      </Card>
    </div>,
  );
});

agents.post("/agents/:name", async (c) => {
  const { budget, period } = await readForm(c, { budget: optional(text("Budget", { max: 12 })), period: choice("Starts again", ["day", "month"]) });
  await setBudget(c.get("space"), c.req.param("name"), toCents(budget, "budget") ?? null, period);
  return goTo(c, "/agents", "Budget saved");
});

agents.post("/agents/:name/pause", async (c) => {
  const { paused } = await readForm(c, { paused: flag("Paused") });
  await setPaused(c.get("space"), c.req.param("name"), paused);
  return goTo(c, "/agents", paused ? "Paused" : "Resumed");
});
