from __future__ import annotations

import json
import time
from typing import Any
from urllib.error import HTTPError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

__all__ = ["Nod", "NodError"]


class NodError(Exception):
    def __init__(self, status: int, message: str, field: str | None = None):
        super().__init__(message)
        self.status = status
        self.field = field


class Nod:
    def __init__(self, key: str, url: str = "https://nod.does.rest", timeout: float = 60):
        self._key = key
        self._url = url.rstrip("/")
        self._timeout = timeout
        self.requests = _Requests(self)
        self.rules = _Rules(self)
        self.agents = _Agents(self)

    def request(self, method: str, path: str, *, query: dict[str, Any] | None = None, body: dict[str, Any] | None = None) -> Any:
        chosen = {name: value for name, value in (query or {}).items() if value is not None}
        given = {name: value for name, value in (body or {}).items() if value is not None}
        request = Request(
            f"{self._url}/v1{path}{'?' + urlencode(chosen) if chosen else ''}",
            method=method,
            data=json.dumps(given).encode() if body is not None else None,
            headers={"Authorization": f"Bearer {self._key}", "Content-Type": "application/json"},
        )
        try:
            with urlopen(request, timeout=self._timeout) as response:
                return json.load(response)
        except HTTPError as error:
            raise _to_error(error) from None


def _to_error(error: HTTPError) -> NodError:
    try:
        details = json.load(error)["error"]
    except (ValueError, KeyError):
        details = {}
    message = details.get("message", f"The server answered with status {error.code}.")
    return NodError(error.code, message, details.get("field"))


class _Part:
    def __init__(self, client: Nod):
        self._request = client.request


class _Requests(_Part):
    def ask(self, agent: str, *, action: str, detail: str | None = None, amount: int | None = None, wait: int | None = None) -> dict[str, Any]:
        return self._request("POST", "/requests", body={"agent": agent, "action": action, "detail": detail, "amount": amount, "wait": wait})

    def get(self, request: str) -> dict[str, Any]:
        return self._request("GET", f"/requests/{quote(request, safe='')}")

    def list(self, *, status: str | None = None, agent: str | None = None, before: int | None = None, limit: int | None = None) -> list[dict[str, Any]]:
        return self._request("GET", "/requests", query={"status": status, "agent": agent, "before": before, "limit": limit})["requests"]

    def answer(self, request: str, *, allow: bool, note: str | None = None) -> dict[str, Any]:
        return self._request("POST", f"/requests/{quote(request, safe='')}/answer", body={"allow": allow, "note": note})

    def decide(self, agent: str, *, action: str, detail: str | None = None, amount: int | None = None, every: float = 2, timeout: float = 1800) -> dict[str, Any]:
        deadline = time.monotonic() + timeout
        request = self.ask(agent, action=action, detail=detail, amount=amount, wait=20)
        while request["status"] == "waiting" and time.monotonic() < deadline:
            time.sleep(every)
            request = self.get(request["id"])
        return request


class _Rules(_Part):
    def list(self) -> list[dict[str, Any]]:
        return self._request("GET", "/rules")["rules"]

    def add(self, action: str, *, decision: str, agent: str | None = None, above: int | None = None) -> dict[str, Any]:
        return self._request("POST", "/rules", body={"agent": agent, "action": action, "above": above, "decision": decision})

    def move(self, rule: str, *, direction: str) -> list[dict[str, Any]]:
        return self._request("POST", f"/rules/{quote(rule, safe='')}/move", body={"direction": direction})["rules"]

    def remove(self, rule: str) -> bool:
        return self._request("DELETE", f"/rules/{quote(rule, safe='')}")["removed"]


class _Agents(_Part):
    def list(self) -> list[dict[str, Any]]:
        return self._request("GET", "/agents")["agents"]

    def set(self, agent: str, *, paused: bool | None = None, budget: int | None = None, period: str | None = None) -> dict[str, Any]:
        return self._request("PATCH", f"/agents/{quote(agent, safe='')}", body={"paused": paused, "budget": budget, "period": period})
