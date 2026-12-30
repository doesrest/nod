# Nod for TypeScript

Ask for permission before your agent does something that matters. It has no dependencies and runs in Node, browsers and Workers.

```ts
import { Nod } from "@doesrest/nod";

const nod = new Nod({ key: process.env.NOD_KEY!, url: "http://localhost:3000" });
const request = await nod.requests.decide({ agent: "Support", action: "refund.create", detail: "Order 1042 arrived broken", amount: 18000 });
if (request.status === "allowed") await refund();
```

Leave out `url` to use the hosted version at nod.does.rest.

`decide` waits until a rule or a person has answered. Always check that `status` is `allowed`. It can also be `refused`, `expired` or, after `timeout`, still `waiting`. Amounts are in cents.

Mistakes throw a `NodError` with `status`, `message` and, for input errors, `field`.
