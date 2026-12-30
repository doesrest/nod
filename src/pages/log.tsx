import { Hono } from "hono";
import { choice, number, optional, parseFields } from "../platform/fields";
import { show } from "../platform/page";
import type { App } from "../platform/space";
import { Dot, Empty, Head, Icon, Time } from "../platform/ui";
import { listRequests, money } from "../gate/requests";
import type { Request } from "../gate/types";
import { STATUS } from "./requests";

export const log = new Hono<App>();

const PAGE = 50;
const STATUSES = ["allowed", "refused", "expired", "waiting"] as const;

const toCell = (value: string | number | null) => {
  const safe = String(value ?? "").replace(/^[=+\-@\t\r]/, "'$&");
  return `"${safe.replaceAll('"', '""')}"`;
};

const toCsv = (requests: Request[]) =>
  [
    ["Time", "Agent", "Action", "Detail", "Amount in USD", "Status", "Decided by", "Reason"],
    ...requests.map((request) => [new Date(request.created_at).toISOString(), request.agent, request.action, request.detail, request.amount / 100, request.status, request.decided_by, request.reason]),
  ]
    .map((row) => row.map(toCell).join(","))
    .join("\r\n");

log.get("/log", async (c) => {
  const { status, before } = parseFields({ status: optional(choice("Status", STATUSES)), before: optional(number("Before", { max: Number.MAX_SAFE_INTEGER })) }, c.req.query());
  const found = await listRequests(c.get("space"), { status, before, limit: PAGE });
  const last = found.at(-1);
  return show(
    c,
    "Log",
    <>
      <Head title="Log">
        <a class="button quiet" href="/log.csv" download="nod-log.csv"><Icon name="download" size={16} />CSV</a>
      </Head>
      <nav class="chips links" aria-label="Filter">
        <a href="/log" aria-current={status ? undefined : "page"}>All</a>
        {STATUSES.map((value) => <a href={`/log?status=${value}`} aria-current={value === status ? "page" : undefined}><Icon name={STATUS[value].icon} size={14} />{STATUS[value].label}</a>)}
      </nav>
      {found.length ? (
        <ul class="rows entries">
          {found.map((request) => (
            <li>
              <a href={`/requests/${request.id}`}>
                <Dot {...STATUS[request.status]} />
                <span class="row-title">{request.action}</span>
                <span class="muted">{request.agent}</span>
                <span>{request.amount ? money(request.amount) : ""}</span>
                <span class="muted small"><Time at={request.created_at} /></span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="Nothing here yet" />
      )}
      {found.length === PAGE && last && <a class="button quiet more" href={`/log?${new URLSearchParams({ ...(status && { status }), before: String(last.created_at) })}`}>Older</a>}
    </>,
  );
});

log.get("/log.csv", async (c) => {
  const found = await listRequests(c.get("space"), { limit: 10_000 });
  return c.body(toCsv(found), 200, { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="nod-log.csv"' });
});
