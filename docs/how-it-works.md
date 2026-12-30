# How it works

## How a request is decided

1. **A paused agent** is refused.
2. **A budget** that the amount would exceed refuses it. Amounts of allowed and waiting requests both count, so many small requests at once can’t slip past.
3. **The first rule that fits** allows it, refuses it or asks a person. A rule can name an agent, an action with stars such as `refund.*`, and an amount above which it applies.
4. **No rule fits:** a person is asked.

A request that nobody answers expires after 24 hours and counts as refused.

## What Nod can’t do

Nod answers. It doesn’t stand between your agent and its tools, so an agent that ignores the answer can still act. For things that must never happen without a person, let the code behind the tool ask Nod instead of trusting the agent to ask, or give the agent no direct access.

## Who can decide

An agent’s key can ask, read its requests and see the rules. It can’t answer, add rules or change budgets, so an agent can’t approve itself. The dashboard and a key for your own code can.

## Where things are stored

One SQLite database holds everything. On your own server it’s `data.db` in `DATA_DIR`. To back it up, copy it while the server is stopped, or run `sqlite3 data.db ".backup copy.db"` at any time. On Workers it’s a D1 database.
