<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/wordmark-white.svg">
    <img src="docs/wordmark.svg" alt="Nod" height="44">
  </picture>
</p>

Nothing big without your nod.

Nod decides what AI agents may do. An agent asks before it pays, sends, deletes or publishes. Your rules answer at once, and only what they don’t cover waits for you.

![Requests waiting for an answer](docs/screen.png)

## What you get

- **Rules in plain sight.** Allow, ask or refuse by action, agent and amount. The first rule that fits decides.
- **Budgets.** Give an agent an amount for each day or month. Above it, everything with a price stops.
- **Pause.** Stop one agent with one click. It’s refused until you start it again.
- **A log you can export.** Every request, who decided and why, as CSV.
- **Any agent.** It’s one MCP tool or one API call.

## Run it with Docker

```sh
git clone https://github.com/doesrest/nod.git
cd nod
docker compose up -d
docker compose logs
```

The log shows your access key. Open http://localhost:3000 and sign in with it.

Everything lives in one volume. To put it on a domain, set `APP_URL` to the address people use and place a proxy with HTTPS in front.

## Run it without Docker

You need Node 22.19 or newer.

```sh
npm ci
npm run build
npm start
```

## Run it on Cloudflare

It also runs on Workers, with D1 for data and a queue for work.

```sh
npm ci
npx wrangler d1 create nod
npx wrangler queues create nod-work
```

Put the database id and your address into `wrangler.jsonc`, then set two secrets of at least 24 characters and deploy:

```sh
npx wrangler secret put APP_SECRET
npx wrangler secret put ACCESS_KEY
npm run worker:deploy
```

You sign in with `ACCESS_KEY`.

## Settings

| Name | What it does | Without it |
|---|---|---|
| `APP_URL` | The address people use | `http://localhost:3000` |
| `ACCESS_KEY` | Signs you in | Created on the first start |
| `APP_SECRET` | Protects sessions | Created on the first start |
| `DATA_DIR` | Where the database lives | `./data` |
| `NOTIFY_URL` | A web address that hears about new requests, such as a Slack or Discord webhook | No notifications |
| `PORT` | The port to listen on | `3000` |

Keep `APP_SECRET` safe. If it changes, everyone has to sign in again.

## Use it from code

Create a key under Settings, then:

```ts
import { Nod } from "@doesrest/nod";

const nod = new Nod({ key: process.env.NOD_KEY!, url: "http://localhost:3000" });
const request = await nod.requests.decide({ agent: "Support", action: "refund.create", detail: "Order 1042 arrived broken", amount: 18000 });
if (request.status === "allowed") await refund();
```

There is an SDK for [TypeScript](sdk/typescript) and for [Python](sdk/python), an API described at `/openapi.json`, and an MCP server at `/mcp`. [How it works](docs/how-it-works.md) explains the parts.

## Hosted version

[Nod](https://nod.does.rest) runs this for you and adds what teams need. It’s part of [DoesRest](https://does.rest).

## License

The server is licensed under the [GNU Affero General Public License 3.0](LICENSE). You can use it for anything, including your business. If you change it and let others use it over a network, share your changes under the same license. If that doesn’t work for you, write to developers@mossmont.com about a commercial license.

The SDKs are under the MIT license, so you can use them in any project.
