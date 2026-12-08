"""
Neutrix Gemini relay (runs on Render in Oregon, USA).

Why: Google's Gemini API refuses requests from our main server's region (Render Singapore:
"User location is not supported for the API use"). The main server sets
GOOGLE_GEMINI_BASE_URL to this relay, and the relay passes each request on to Google unchanged.

- Only Gemini API paths are passed on (v1beta / v1alpha / v1 under generativelanguage.googleapis.com).
- Optional RELAY_TOKEN: when set, requests must start with /<RELAY_TOKEN>/ (put the same path in the
  main server's GOOGLE_GEMINI_BASE_URL). The relay holds no API keys: callers send their own.
- Small per-address rate limit so it can't be used as a free open relay.
"""
import os
import time
from collections import defaultdict, deque

import asyncio

import httpx
import websockets
from fastapi import FastAPI, Request, Response, WebSocket

GOOGLE = "https://generativelanguage.googleapis.com"
TOKEN = (os.getenv("RELAY_TOKEN") or "").strip()
PER_MIN = int(os.getenv("RELAY_PER_MIN") or "240")
ALLOWED = ("v1beta/", "v1alpha/", "v1/", "upload/")
WS_PREFIX = "ws/google.ai.generativelanguage."
HOP = {"host", "content-length", "connection", "keep-alive", "transfer-encoding", "accept-encoding", "x-forwarded-for",
       "x-forwarded-proto", "x-forwarded-host", "x-real-ip", "forwarded", "true-client-ip", "cf-connecting-ip", "x-request-start"}

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
client = httpx.AsyncClient(timeout=httpx.Timeout(120.0, connect=15.0))
hits: dict = defaultdict(deque)


@app.get("/")
def home():
    return {"ok": True, "service": "neutrix gemini relay"}


@app.get("/healthz")
def health():
    return {"ok": True}


@app.api_route("/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
async def relay(path: str, request: Request):
    if TOKEN:
        if not path.startswith(TOKEN + "/"):
            return Response(status_code=404)
        path = path[len(TOKEN) + 1:]
    if not path.startswith(ALLOWED):
        return Response(status_code=404)
    who = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "?")).split(",")[0].strip()
    q, now = hits[who], time.time()
    while q and now - q[0] > 60:
        q.popleft()
    if len(q) >= PER_MIN:
        return Response('{"error":{"code":429,"message":"Relay busy, try again in a minute."}}', status_code=429, media_type="application/json")
    q.append(now)
    headers = {k: v for k, v in request.headers.items() if k.lower() not in HOP}
    url = f"{GOOGLE}/{path}" + (f"?{request.url.query}" if request.url.query else "")
    r = await client.request(request.method, url, headers=headers, content=await request.body())
    out = {k: v for k, v in r.headers.items() if k.lower() not in HOP and k.lower() != "content-encoding"}
    return Response(content=r.content, status_code=r.status_code, headers=out)


@app.websocket("/{path:path}")
async def relay_ws(path: str, ws: WebSocket):
    """Live (voice) sessions: pass the websocket through to Google both ways."""
    if TOKEN:
        if not path.startswith(TOKEN + "/"):
            await ws.close(code=1008)
            return
        path = path[len(TOKEN) + 1:]
    if not path.startswith(WS_PREFIX):
        await ws.close(code=1008)
        return
    await ws.accept()
    url = "wss://generativelanguage.googleapis.com/" + path + (f"?{ws.url.query}" if ws.url.query else "")
    extra = {k: v for k, v in ws.headers.items() if k.lower().startswith("x-goog") or k.lower() in ("user-agent",)}
    try:
        async with websockets.connect(url, additional_headers=extra, max_size=None) as up:
            async def down():
                async for msg in up:
                    if isinstance(msg, bytes):
                        await ws.send_bytes(msg)
                    else:
                        await ws.send_text(msg)

            async def upward():
                while True:
                    m = await ws.receive()
                    if m.get("type") == "websocket.disconnect":
                        break
                    if m.get("bytes") is not None:
                        await up.send(m["bytes"])
                    elif m.get("text") is not None:
                        await up.send(m["text"])

            tasks = [asyncio.create_task(down()), asyncio.create_task(upward())]
            done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
            for t in pending:
                t.cancel()
    except Exception:
        pass
    try:
        await ws.close()
    except Exception:
        pass
