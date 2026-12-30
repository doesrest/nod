import { action } from "../platform/actions";
import { choice, flag, number, optional, text } from "../platform/fields";
import { listAgents, setBudget, setPaused, showAgent } from "./agents";
import { answerRequest, askPermission, getRequest, listRequests, showRequest } from "./requests";
import { addRule, listRules, moveRule, removeRule, showRule } from "./rules";

const MAX_CENTS = 100_000_000;

const agentName = text("The agent’s name", { max: 60 });
const actionName = text("What the agent wants to do, such as refund.create", { max: 120 });

export const agentTools = [
  action({
    name: "ask_permission",
    title: "Ask for permission",
    description: "Ask before doing something that matters. Continue only if the status is allowed. If it’s waiting, a person has to decide, so check again with get_request.",
    method: "post",
    path: "/requests",
    fields: {
      agent: agentName,
      action: actionName,
      detail: optional(text("What exactly will happen, in words a person can judge", { max: 4000 })),
      amount: optional(number("The amount in US cents, if money is involved", { max: MAX_CENTS })),
      wait: optional(number("How many seconds to wait for a person before returning", { max: 25 })),
    },
    run: async (space, input) => showRequest(await askPermission(space, input)),
  }),
  action({
    name: "get_request",
    title: "Get a request",
    description: "See whether a request was allowed, refused or is still waiting.",
    method: "get",
    path: "/requests/:request",
    fields: { request: text("The request’s id") },
    run: async (space, { request }) => showRequest(await getRequest(space, request)),
  }),
  action({
    name: "list_requests",
    title: "List requests",
    description: "The newest requests first.",
    method: "get",
    path: "/requests",
    fields: {
      status: optional(choice("Only this status", ["waiting", "allowed", "refused", "expired"])),
      agent: optional(agentName),
      before: optional(number("Only requests from before this time, in milliseconds", { max: Number.MAX_SAFE_INTEGER })),
      limit: optional(number("How many", { min: 1, max: 200 })),
    },
    run: async (space, input) => ({ requests: (await listRequests(space, input)).map(showRequest) }),
  }),
  action({
    name: "list_rules",
    title: "List rules",
    description: "The rules in order. The first one that fits decides. If none fits, a person is asked.",
    method: "get",
    path: "/rules",
    fields: {},
    run: async (space) => ({ rules: (await listRules(space)).map(showRule) }),
  }),
  action({
    name: "list_agents",
    title: "List agents",
    description: "Every agent with its budget and what it has spent.",
    method: "get",
    path: "/agents",
    fields: {},
    run: async (space) => ({ agents: (await listAgents(space)).map(showAgent) }),
  }),
];

const personActions = [
  action({
    name: "answer_request",
    title: "Answer a request",
    description: "Allow or refuse a waiting request.",
    method: "post",
    path: "/requests/:request/answer",
    fields: { request: text("The request’s id"), allow: flag("Allow it"), note: optional(text("A note for the agent", { max: 500 })) },
    run: async (space, { request, allow, note }) => showRequest(await answerRequest(space, request, allow, note)),
  }),
  action({
    name: "add_rule",
    title: "Add a rule",
    description: "Decide in advance. New rules go to the end of the list.",
    method: "post",
    path: "/rules",
    fields: {
      agent: optional(text("Only for this agent", { max: 60 })),
      action: text("The action. A star stands for anything, such as refund.*", { max: 120 }),
      above: optional(number("Only when the amount is above this many cents", { max: MAX_CENTS })),
      decision: choice("What happens", ["allow", "ask", "refuse"]),
    },
    run: async (space, input) => showRule(await addRule(space, input)),
  }),
  action({
    name: "move_rule",
    title: "Move a rule",
    description: "Move a rule up or down, because the first one that fits decides.",
    method: "post",
    path: "/rules/:rule/move",
    fields: { rule: text("The rule’s id"), direction: choice("Where to", ["up", "down"]) },
    run: async (space, { rule, direction }) => {
      await moveRule(space, rule, direction);
      return { rules: (await listRules(space)).map(showRule) };
    },
  }),
  action({
    name: "remove_rule",
    title: "Remove a rule",
    description: "Remove a rule.",
    method: "delete",
    path: "/rules/:rule",
    fields: { rule: text("The rule’s id") },
    destructive: true,
    run: async (space, { rule }) => {
      await removeRule(space, rule);
      return { removed: true };
    },
  }),
  action({
    name: "set_agent",
    title: "Set an agent’s limits",
    description: "Pause an agent, or set the most it may spend. Leave out the budget for no limit.",
    method: "patch",
    path: "/agents/:agent",
    fields: {
      agent: agentName,
      paused: flag("Refuse everything this agent asks for"),
      budget: optional(number("The most it may spend, in US cents", { max: MAX_CENTS })),
      period: optional(choice("How often the budget starts again", ["day", "month"])),
    },
    run: async (space, { agent, paused, budget, period = "month" }) => {
      await setBudget(space, agent, budget ?? null, period);
      await setPaused(space, agent, paused);
      return showAgent((await listAgents(space)).find(({ name }) => name.toLowerCase() === agent.toLowerCase())!);
    },
  }),
];

export const apiActions = [...agentTools, ...personActions];
