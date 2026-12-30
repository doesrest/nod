CREATE TABLE keys (
  id TEXT PRIMARY KEY,
  workspace TEXT NOT NULL,
  name TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('agent', 'full')),
  hash TEXT NOT NULL UNIQUE,
  hint TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  used_at INTEGER
);
CREATE INDEX keys_by_workspace ON keys (workspace, created_at);

CREATE TABLE agents (
  workspace TEXT NOT NULL,
  name TEXT NOT NULL COLLATE NOCASE,
  look INTEGER NOT NULL,
  paused INTEGER NOT NULL DEFAULT 0,
  budget INTEGER,
  period TEXT NOT NULL DEFAULT 'month' CHECK (period IN ('day', 'month')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (workspace, name)
);

CREATE TABLE rules (
  id TEXT PRIMARY KEY,
  workspace TEXT NOT NULL,
  position INTEGER NOT NULL,
  agent TEXT COLLATE NOCASE,
  action TEXT NOT NULL,
  above INTEGER,
  decision TEXT NOT NULL CHECK (decision IN ('allow', 'ask', 'refuse')),
  created_at INTEGER NOT NULL
);
CREATE INDEX rules_by_workspace ON rules (workspace, position);

CREATE TABLE requests (
  id TEXT PRIMARY KEY,
  workspace TEXT NOT NULL,
  agent TEXT NOT NULL COLLATE NOCASE,
  action TEXT NOT NULL,
  detail TEXT,
  amount INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('waiting', 'allowed', 'refused', 'expired')),
  reason TEXT,
  decided_by TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  decided_at INTEGER
);
CREATE INDEX requests_by_time ON requests (workspace, created_at);
CREATE INDEX requests_waiting ON requests (status, expires_at);
CREATE INDEX requests_by_agent ON requests (workspace, agent, status, decided_at);
