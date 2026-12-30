import { Hono } from "hono";
import { choice, optional, text } from "../platform/fields";
import type { IconName } from "../platform/icons";
import { goTo, readForm, show } from "../platform/page";
import type { App } from "../platform/space";
import { Badge, Card, Dot, Empty, Head, Icon, Orb, Snippet, Time, type Tone } from "../platform/ui";
import { listAgents } from "../gate/agents";
import { answerRequest, getRequest, listRequests, money } from "../gate/requests";
import type { Request, Status } from "../gate/types";

export const requests = new Hono<App>();

export const STATUS: Record<Status, { tone: Tone; label: string; icon: IconName }> = {
  waiting: { tone: "waiting", label: "Waiting", icon: "hand" },
  allowed: { tone: "good", label: "Allowed", icon: "check" },
  refused: { tone: "bad", label: "Refused", icon: "ban" },
  expired: { tone: "calm", label: "Expired", icon: "timer-off" },
};

const RequestCard = ({ request, look }: { request: Request; look: number }) => (
  <section class="card request">
    <header>
      <Orb look={look} size={40} />
      <div>
        <h2>{request.action}</h2>
        <p class="muted small">{request.agent}, <Time at={request.created_at} /></p>
      </div>
      {request.amount > 0 && <span class="amount">{money(request.amount)}</span>}
    </header>
    {request.detail && <p class="brief">{request.detail}</p>}
    {request.status === "waiting" ? (
      <form method="post" action={`/requests/${request.id}`} class="stack tight">
        <input name="note" maxlength={500} aria-label="Note" placeholder="Add a note for the agent" />
        <div class="buttons">
          <button class="button good" name="answer" value="allow"><Icon name="check" size={16} />Allow</button>
          <button class="button quiet bad" name="answer" value="refuse"><Icon name="x" size={16} />Refuse</button>
        </div>
      </form>
    ) : (
      <p class="facts-line muted">
        <Badge tone={STATUS[request.status].tone} icon={STATUS[request.status].icon}>{STATUS[request.status].label}</Badge>
        {request.decided_by && <span class="fact"><Icon name={request.decided_by === "Rule" ? "list-checks" : "user"} size={14} />{request.decided_by}</span>}
        {request.reason && <span>{request.reason}</span>}
      </p>
    )}
  </section>
);

requests.get("/requests", async (c) => {
  const space = c.get("space");
  const [waiting, agents, recent] = await Promise.all([listRequests(space, { status: "waiting" }), listAgents(space), listRequests(space, { limit: 8 })]);
  const looks = new Map(agents.map(({ name, look }) => [name.toLowerCase(), look]));
  const settled = recent.filter(({ status }) => status !== "waiting");
  return show(
    c,
    "Requests",
    <div class="narrow" data-live="fast">
      <Head title="Requests" />
      {waiting.map((request) => <RequestCard request={request} look={looks.get(request.agent.toLowerCase()) ?? 0} />)}
      {!waiting.length && (recent.length ? <Empty title="Nothing needs you" /> : (
        <>
          <Empty title="No agent has asked yet"><a class="button" href="/settings">Connect an agent</a></Empty>
          <Snippet title="Tell your agent" value="Before you send, pay, delete or publish anything, call ask_permission. Continue only if the status is allowed." />
        </>
      ))}
      {settled.length > 0 && (
        <Card title="Just now" icon="history">
          <ul class="log">
            {settled.map((request) => (
              <li>
                <a class="between" href={`/requests/${request.id}`}>
                  <Dot {...STATUS[request.status]} size={28} />
                  <span class="grow">{request.action}<span class="muted small">{request.agent}</span></span>
                  {request.amount > 0 && <span>{money(request.amount)}</span>}
                </a>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>,
  );
});

requests.get("/requests/:id", async (c) => {
  const space = c.get("space");
  const request = await getRequest(space, c.req.param("id"));
  const agent = (await listAgents(space)).find(({ name }) => name.toLowerCase() === request.agent.toLowerCase());
  return show(
    c,
    request.action,
    <div class="narrow" data-live={request.status === "waiting" ? "fast" : ""}>
      <Head title={request.action} back={{ label: "Requests", href: "/requests" }} />
      <RequestCard request={request} look={agent?.look ?? 0} />
    </div>,
  );
});

requests.post("/requests/:id", async (c) => {
  const { answer, note } = await readForm(c, { answer: choice("Answer", ["allow", "refuse"]), note: optional(text("Note", { max: 500 })) });
  await answerRequest(c.get("space"), c.req.param("id"), answer === "allow", note);
  return goTo(c, "/requests", answer === "allow" ? "Allowed" : "Refused");
});
