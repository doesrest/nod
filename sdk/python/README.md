# Nod for Python

Ask for permission before your agent does something that matters. It needs Python 3.10 and nothing else.

```python
import os
from doesrest_nod import Nod

nod = Nod(os.environ["NOD_KEY"], url="http://localhost:3000")
request = nod.requests.decide("Support", action="refund.create", detail="Order 1042 arrived broken", amount=18000)
if request["status"] == "allowed":
    refund()
```

Leave out `url` to use the hosted version at nod.does.rest.

`decide` waits until a rule or a person has answered. Always check that `status` is `allowed`. It can also be `refused`, `expired` or, after `timeout`, still `waiting`. Amounts are in cents.

Mistakes raise a `NodError` with `status` and, for input errors, `field`.
