export type Decision = "allow" | "ask" | "refuse";
export type Status = "waiting" | "allowed" | "refused" | "expired";
export type Period = "day" | "month";

export interface Agent {
  workspace: string;
  name: string;
  look: number;
  paused: number;
  budget: number | null;
  period: Period;
  created_at: number;
}

export interface Rule {
  id: string;
  position: number;
  agent: string | null;
  action: string;
  above: number | null;
  decision: Decision;
}

export interface Request {
  id: string;
  workspace: string;
  agent: string;
  action: string;
  detail: string | null;
  amount: number;
  status: Status;
  reason: string | null;
  decided_by: string | null;
  created_at: number;
  expires_at: number;
  decided_at: number | null;
}
