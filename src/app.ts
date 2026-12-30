import { Hono } from "hono";
import { agentTools, apiActions } from "./gate/actions";
import { countWaiting } from "./gate/requests";
import { agents } from "./pages/agents";
import { log } from "./pages/log";
import { requests } from "./pages/requests";
import { rules } from "./pages/rules";
import { createServer } from "./platform/app";
import type { Access } from "./platform/session";
import type { App } from "./platform/space";

export { work } from "./gate/requests";

const start = new Hono<App>().get("/", (c) => c.redirect("/requests"));

export const createApp = (access: Access, more: Hono<App>[] = []) => createServer({ access, api: apiActions, tools: agentTools, pages: [start, requests, rules, agents, log, ...more], waiting: countWaiting });
