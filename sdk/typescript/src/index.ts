export type RequestStatus = "waiting" | "allowed" | "refused" | "expired";
export type Decision = "allow" | "ask" | "refuse";

export interface PermissionRequest {
  id: string;
  agent: string;
  action: string;
  detail: string | null;
  amount: number | null;
  status: RequestStatus;
  reason: string | null;
  decidedBy: string | null;
  createdAt: number;
  expiresAt: number;
  decidedAt: number | null;
}

export interface Rule {
  id: string;
  agent: string | null;
  action: string;
  above: number | null;
  decision: Decision;
}

export interface Agent {
  name: string;
  paused: boolean;
  budget: number | null;
  period: "day" | "month";
  spent: number;
}

export class NodError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = "NodError";
  }
}

export interface Options {
  key: string;
  url?: string;
  fetch?: typeof fetch;
}

function toQuery(filter: Record<string, string | number | boolean | undefined>): string {
  const chosen = Object.entries(filter).flatMap(([name, value]) => (value === undefined ? [] : [[name, String(value)]]));
  return chosen.length ? `?${new URLSearchParams(chosen)}` : "";
}

export class Nod {
  private readonly key: string;
  private readonly url: string;
  private readonly fetch: typeof fetch;

  constructor({ key, url = "https://nod.does.rest", fetch: customFetch = fetch }: Options) {
    this.key = key;
    this.url = url.replace(/\/+$/, "");
    this.fetch = customFetch;
  }

  private async request<T>(method: string, path: string, body?: object): Promise<T> {
    const response = await this.fetch.call(globalThis, `${this.url}/v1${path}`, {
      method,
      headers: { Authorization: `Bearer ${this.key}`, "Content-Type": "application/json" },
      ...(body && { body: JSON.stringify(body) }),
    });
    const answer = (await response.json().catch(() => null)) as any;
    if (!response.ok) throw new NodError(response.status, answer?.error?.message ?? `The server answered with status ${response.status}.`, answer?.error?.field);
    return answer as T;
  }

  readonly requests = {
    ask: (input: { agent: string; action: string; detail?: string; amount?: number; wait?: number }) => this.request<PermissionRequest>("POST", "/requests", input),
    get: (request: string) => this.request<PermissionRequest>("GET", `/requests/${encodeURIComponent(request)}`),
    list: async (filter: { status?: "waiting" | "allowed" | "refused" | "expired"; agent?: string; before?: number; limit?: number } = {}) => (await this.request<{ requests: PermissionRequest[] }>("GET", `/requests${toQuery(filter)}`)).requests,
    answer: (request: string, input: { allow: boolean; note?: string }) => this.request<PermissionRequest>("POST", `/requests/${encodeURIComponent(request)}/answer`, input),
    decide: async (input: { agent: string; action: string; detail?: string; amount?: number }, { every = 2000, timeout = 30 * 60_000 }: { every?: number; timeout?: number } = {}): Promise<PermissionRequest> => {
      const deadline = Date.now() + timeout;
      let request = await this.requests.ask({ wait: 20, ...input });
      while (request.status === "waiting" && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, every));
        request = await this.requests.get(request.id);
      }
      return request;
    },
  };

  readonly rules = {
    list: async () => (await this.request<{ rules: Rule[] }>("GET", "/rules")).rules,
    add: (input: { agent?: string; action: string; above?: number; decision: "allow" | "ask" | "refuse" }) => this.request<Rule>("POST", "/rules", input),
    move: async (rule: string, input: { direction: "up" | "down" }) => (await this.request<{ rules: Rule[] }>("POST", `/rules/${encodeURIComponent(rule)}/move`, input)).rules,
    remove: async (rule: string) => (await this.request<{ removed: boolean }>("DELETE", `/rules/${encodeURIComponent(rule)}`)).removed,
  };

  readonly agents = {
    list: async () => (await this.request<{ agents: Agent[] }>("GET", "/agents")).agents,
    set: (agent: string, input: { paused?: boolean; budget?: number; period?: "day" | "month" } = {}) => this.request<Agent>("PATCH", `/agents/${encodeURIComponent(agent)}`, input),
  };
}
