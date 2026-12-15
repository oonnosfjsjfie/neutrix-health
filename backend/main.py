import os
import time
import re
import json
import uvicorn
from pathlib import Path
from fastapi.responses import RedirectResponse, Response, FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from typing import List, Optional
from pydantic import BaseModel
from fastapi import FastAPI, UploadFile, Form, File
from fastapi.middleware.cors import CORSMiddleware
from services.email_sender import send_doctor_email, send_team_email
from services import admin_tools
from services import push
from fastapi import Header, Request
from services.ai_engine import (
    process_documents_to_summary,
    answer_question,
    generate_medicine_plan,
    generate_checkups,
    generate_schedule,
    generate_exercises,
    generate_progress_report,
    check_photo,
    extract_visuals,
    friendly_error,
    translate_markdown,
    compare_reports,
)

app = FastAPI(title="Neutrix Core Engine APIs")


def _keep_relay_warm():
    """The AI relay (US server) sleeps after 15 idle minutes on the free plan; ping it every 10 minutes so Emma answers fast."""
    import threading, time, urllib.request
    base = (os.getenv("GOOGLE_GEMINI_BASE_URL") or "").rstrip("/")
    if not base or "googleapis.com" in base:
        return

    def loop():
        while True:
            try:
                urllib.request.urlopen(base.split("/", 3)[0] + "//" + base.split("/", 3)[2] + "/healthz", timeout=60).read()
            except Exception:
                pass
            time.sleep(600)

    threading.Thread(target=loop, daemon=True).start()


_keep_relay_warm()

# Always check for a newer version of pages, scripts and styles (the browser re-uses its copy
# only if nothing changed, using the ETag), so updates show up without pressing Ctrl + F5.
@app.middleware("http")
async def no_stale_pages(request, call_next):
    response = await call_next(request)
    path = request.url.path
    if path == "/" or path.endswith((".html", ".js", ".css", ".webmanifest", ".json")):
        response.headers["Cache-Control"] = "no-cache"
    return response


# Parental controls on the server too: a request from a linked under-18 account (it carries their sign-in) to a
# feature their parent switched off is refused, whatever the page does. (services/parental.py)
_PARENT_FEATURE = {
    "/api/assistant": "emma", "/api/assistant/voice": "emma", "/api/assistant/live": "emma", "/api/assistant/voice/stream": "emma", "/api/ask": "emma",
    "/api/food-estimate": "food", "/api/summarize": "upload", "/api/visuals": "upload", "/api/check-photo": "upload", "/api/compare": "upload",
    "/api/body-map": "body3d", "/api/refill-quote": "refills", "/api/send-email": "doctor", "/api/progress-report": "doctor",
    # always on for children with a parent (kids' pages), but locked until a parent links
    "/api/medicine-plan": "kids", "/api/checkups": "kids", "/api/schedule": "kids", "/api/exercises": "kids", "/api/care-flow": "kids",
    "/api/lab-trends": "kids", "/api/pill-check": "kids", "/api/injury-check": "kids",
}


@app.middleware("http")
async def parental_guard(request, call_next):
    feature = _PARENT_FEATURE.get(request.url.path) if request.method == "POST" else None
    auth = request.headers.get("authorization", "")
    if feature and auth.lower().startswith("bearer "):
        try:
            from services import parental
            import asyncio
            blocked = await asyncio.to_thread(parental.blocked, auth[7:].strip(), feature)
        except Exception as e:
            print(f"[parental] guard: {e}")
            blocked = None
        if blocked:
            msg = ("Neutrix is locked until a parent links to your account (you are under 18)." if blocked == "__unlinked__"
                   else f"{blocked} turned this off for your account.")
            return JSONResponse({"ok": False, "blocked": True, "unlinked": blocked == "__unlinked__", "message": msg, "error": msg}, status_code=403)
    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------- Summary (one or more reports + optional pharmacy bills) ----------
@app.post("/api/summarize")
def summarize_documents(
    files: Optional[List[UploadFile]] = File(None),
    bills: Optional[List[UploadFile]] = File(None),
    language: str = Form("English"),
    previous_text: str = Form(""),
    previous_bill_text: str = Form("")
):
    # previous_text / previous_bill_text are sent when the user adds more files
    # to reports they uploaded earlier, so the summary covers all of them.
    documents = [(f.filename, f.file.read()) for f in (files or [])]
    bill_docs = [(b.filename, b.file.read()) for b in (bills or [])]

    result = process_documents_to_summary(
        documents, bill_docs, language, previous_text, previous_bill_text
    )
    return {
        "filenames": [f.filename for f in (files or [])],
        "bill_filenames": [b.filename for b in (bills or [])],
        "transcription": result["transcription"],
        "bill_text": result["bill_text"],
        "summary": result["summary"],
        "ok": result["ok"],
    }


# ---------- Pictures inside PDF reports (X-rays, scans, ECG) ----------
@app.post("/api/visuals")
def report_visuals(files: List[UploadFile] = File(...), report_text: str = Form("")):
    docs = [(f.filename, f.file.read()) for f in files]
    try:
        return {"visuals": extract_visuals(docs, report_text), "ok": True}
    except Exception as e:
        print(f"[visuals] error: {e}")
        return {"visuals": [], "ok": False, "message": friendly_error(e)}


# ---------- Check a photo of a report before it is used ----------
@app.post("/api/check-photo")
def check_report_photo(file: UploadFile = File(...)):
    data = file.file.read()
    if len(data) > 15 * 1024 * 1024:
        return {"status": "unreadable", "problems": ["too_big"], "doc_type": "", "readable_percent": 0, "ok": True}
    try:
        return check_photo(data, file.filename or "photo.jpg")
    except Exception as e:
        print(f"[photo-check] error: {e}")
        return {"status": "error", "message": friendly_error(e), "ok": False}


# ---------- Injury check from a photo (optional) ----------
@app.post("/api/injury-check")
def injury_check_route(file: UploadFile = File(...), where: str = Form(""), what: str = Form(""), context: str = Form("{}"),
                       language: str = Form("English"), previous: Optional[UploadFile] = File(None)):
    from services.injury import check_injury
    import json as _json
    data = file.file.read()
    if len(data) > 12 * 1024 * 1024:
        return {"ok": False, "message": "That photo is too big."}
    prev = previous.file.read() if previous is not None else None
    try:
        ctx = _json.loads(context or "{}")
    except Exception:
        ctx = {}
    try:
        return check_injury(data, file.filename or "photo.jpg", where[:60], what[:200], ctx if isinstance(ctx, dict) else {}, language,
                            prev if prev and len(prev) < 6 * 1024 * 1024 else None, previous.filename if previous is not None else "")
    except Exception as e:
        print(f"[injury] error: {e}")
        return {"ok": False, "message": friendly_error(e)}


# ---------- Phone push notifications for family sharing (work even when the app is closed) ----------
class PushRequest(BaseModel):
    share: str
    kind: str  # nudge | joined | alerts


@app.get("/api/push/status")
def push_status():
    return {"ok": True, **push.status()}


@app.post("/api/push/family")
def push_family(req: PushRequest, authorization: str = Header("")):
    token = authorization.split(" ", 1)[1] if authorization.lower().startswith("bearer ") else ""
    share = "".join(c for c in req.share if c.isalnum())[:20]
    try:
        fn = {"nudge": push.nudge, "joined": push.joined, "alerts": push.alerts, "distress": push.distress}.get(req.kind)
        if not fn or len(share) != 20:
            return {"ok": False, "message": "Unknown request."}
        return {"ok": True, **fn(token, share)}
    except admin_tools.AdminNotConfigured as e:
        return {"ok": False, "message": str(e), "setup": True}
    except PermissionError as e:
        return {"ok": False, "message": str(e)}
    except Exception as e:
        print(f"[push] {req.kind} failed: {e}")
        return {"ok": False, "message": "Could not send."}


class DistressToRequest(BaseModel):
    dz: str
    to: list[str] = []


@app.post("/api/push/distress-to")
def push_distress_to(req: DistressToRequest, authorization: str = Header("")):
    """Distress sent straight to Neutrix users by email: the alarm on their phones (the in-app alert is already saved)."""
    token = authorization.split(" ", 1)[1] if authorization.lower().startswith("bearer ") else ""
    try:
        return {"ok": True, **push.distress_to(token, req.dz, req.to)}
    except admin_tools.AdminNotConfigured as e:
        return {"ok": False, "message": str(e), "setup": True}
    except PermissionError as e:
        return {"ok": False, "message": str(e)}
    except Exception as e:
        print(f"[push] distress-to failed: {e}")
        return {"ok": False, "message": "Could not send."}


@app.post("/api/auth/web-token")
def auth_web_token(authorization: str = Header("")):
    """The Flutter app's pages sign in to Firebase as the same person (family sharing, live map)."""
    token = authorization.split(" ", 1)[1] if authorization.lower().startswith("bearer ") else ""
    try:
        return {"ok": True, "token": push.web_token(token)}
    except admin_tools.AdminNotConfigured as e:
        return {"ok": False, "message": str(e), "setup": True}
    except PermissionError as e:
        return {"ok": False, "message": str(e)}
    except Exception as e:
        print(f"[auth] web token failed: {e}")
        return {"ok": False, "message": "Could not sign in the page."}


class EnvWatchRequest(BaseModel):
    lat: Optional[float] = None
    lon: Optional[float] = None
    keys: List[str] = []
    ml: bool = False


@app.post("/api/env/watch")
def env_watch(req: EnvWatchRequest, authorization: str = Header("")):
    """The app saves the person's town + condition keys, so weather / air alerts can come as push when the app is closed."""
    token = authorization.split(" ", 1)[1] if authorization.lower().startswith("bearer ") else ""
    try:
        from services import env_push
        return {"ok": True, **env_push.watch(token, req.dict())}
    except PermissionError as e:
        return {"ok": False, "message": str(e)}
    except Exception as e:
        print(f"[env] watch failed: {e}")
        return {"ok": False, "message": "Could not save."}


class I18nRequest(BaseModel):
    lang: str
    texts: List[str] = []


_i18n_hits: dict = {}


@app.post("/api/i18n")
def i18n(req: I18nRequest, request: Request):
    """Hindi / Tamil: translate the English text the app is showing (services/i18n.py)."""
    import time as _t
    who = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "?")).split(",")[0].strip()
    now = _t.time()
    q = [x for x in _i18n_hits.get(who, []) if now - x < 60]
    if len(q) >= 40:
        return {"ok": False, "message": "Too many requests, try again in a minute.", "t": {}}
    q.append(now)
    _i18n_hits[who] = q
    if len(_i18n_hits) > 5000:
        _i18n_hits.clear()
    try:
        from services import i18n as tr
        return {"ok": True, "t": tr.translate(req.lang, req.texts)}
    except ValueError as e:
        return {"ok": False, "message": str(e), "t": {}}
    except Exception as e:
        print(f"[i18n] failed: {e}")
        return {"ok": False, "message": "Could not translate right now.", "t": {}}


class FamilyTaskRequest(BaseModel):
    share: str
    action: str = ""
    id: Optional[str] = None
    text: Optional[str] = None
    who: Optional[str] = None
    due: Optional[str] = None


def _bearer(authorization: str) -> str:
    return authorization.split(" ", 1)[1] if authorization.lower().startswith("bearer ") else ""


@app.get("/api/family/tasks")
def family_tasks_get(share: str, authorization: str = Header("")):
    """Family task list (optional): what needs doing for the patient, who does it, ticked when done."""
    from services import family_tasks
    try:
        return {"ok": True, **family_tasks.get(_bearer(authorization), share)}
    except PermissionError as e:
        return {"ok": False, "message": str(e)}
    except Exception as e:
        print(f"[tasks] get: {e}")
        return {"ok": False, "message": "Could not load the tasks."}


@app.post("/api/family/tasks")
def family_tasks_change(req: FamilyTaskRequest, authorization: str = Header("")):
    from services import family_tasks
    try:
        return {"ok": True, **family_tasks.change(_bearer(authorization), req.share, req.dict())}
    except (PermissionError, ValueError) as e:
        return {"ok": False, "message": str(e)}
    except Exception as e:
        print(f"[tasks] change: {e}")
        return {"ok": False, "message": "Could not save. Try again."}


class TrustedRequest(BaseModel):
    action: str = "list"
    email: Optional[str] = None
    uid: Optional[str] = None
    name: Optional[str] = None
    code: Optional[str] = None      # health-sharing code (offer / unoffer / took)
    issue: Optional[str] = None     # the medical issue being shared (its title)


@app.post("/api/trusted")
def trusted_people(req: TrustedRequest, authorization: str = Header("")):
    """Trusted people (like friends): request by email, accept, remove; used by Distress "Send to trusted people"."""
    from services import trusted
    try:
        return {"ok": True, **trusted.act(_bearer(authorization), req.dict())}
    except (PermissionError, ValueError) as e:
        return {"ok": False, "message": str(e)}
    except Exception as e:
        print(f"[trusted] {e}")
        return {"ok": False, "message": "Could not save. Try again."}


# ---------- Identity checks (Aadhaar match, phone and email codes) and customer-care calls: services/verify.py ----------
def _verify_call(fn, *a):
    try:
        return fn(*a)
    except (PermissionError, ValueError) as e:
        return {"ok": False, "message": str(e)}
    except Exception as e:
        print(f"[verify] {fn.__name__}: {e}")
        return {"ok": False, "message": "Something went wrong. Please try again."}


@app.post("/api/verify/status")
def verify_status(authorization: str = Header("")):
    from services import verify
    return _verify_call(lambda: {"ok": True, **verify.status(_bearer(authorization))})


@app.post("/api/verify/aadhaar")
def verify_aadhaar(file: UploadFile = File(...), password: str = Form(""), name: str = Form(""), dob: str = Form(""), gender: str = Form(""),
                   number: str = Form(""), person: str = Form("me"), authorization: str = Header("")):
    from services import verify
    data = file.file.read()
    if len(data) > 10 * 1024 * 1024:
        return {"ok": False, "message": "That file is too big (10 MB at most)."}
    return _verify_call(verify.aadhaar, _bearer(authorization), data, file.filename or "", password[:40],
                        {"name": name, "dob": dob, "gender": gender, "number": number}, person)


class CodeRequest(BaseModel):
    phone: Optional[str] = None
    email: Optional[str] = None
    code: Optional[str] = None
    channel: Optional[str] = "sms"


@app.post("/api/verify/phone/start")
def verify_phone_start(req: CodeRequest, authorization: str = Header("")):
    from services import verify
    return _verify_call(verify.phone_start, _bearer(authorization), req.phone or "", req.channel or "sms")


@app.post("/api/verify/phone/check")
def verify_phone_check(req: CodeRequest, authorization: str = Header("")):
    from services import verify
    return _verify_call(verify.phone_check, _bearer(authorization), req.phone or "", req.code or "")


@app.post("/api/verify/email/start")
def verify_email_start(req: CodeRequest, authorization: str = Header("")):
    from services import verify
    return _verify_call(verify.email_start, _bearer(authorization), req.email or "")


@app.post("/api/verify/email/check")
def verify_email_check(req: CodeRequest, authorization: str = Header("")):
    from services import verify
    return _verify_call(verify.email_check, _bearer(authorization), req.code or "")


# Customer care: the browser calls, the support phone rings (it sees the Neutrix number; the caller never sees the support number)
_call_rate = {}


@app.get("/api/call/status")
def call_status():
    from services import verify
    try:
        r = verify.call_ready()
        return {"ok": True, "enabled": r["enabled"], "hours": r["hours"]}
    except Exception as e:
        print(f"[call] status: {e}")
        return {"ok": True, "enabled": False}


class CallTokenRequest(BaseModel):
    name: Optional[str] = ""
    email: Optional[str] = ""


@app.post("/api/call/token")
def call_token(req: CallTokenRequest, request: Request, authorization: str = Header("")):
    from services import verify
    ip = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "")).split(",")[0].strip()
    now = time.time()
    hits = [t for t in _call_rate.get(ip, []) if now - t < 3600]
    if len(hits) >= 10:
        return {"ok": False, "message": "Too many calls from here. Please try again later."}
    _call_rate[ip] = hits + [now]
    who, email = (req.name or "")[:40], (req.email or "")[:80]
    if authorization:
        try:
            u = __import__("services.trusted", fromlist=["_user"])._user(_bearer(authorization))
            email = email or u.get("email", "")
        except Exception:
            pass
    import secrets
    return _verify_call(verify.call_token, "web-" + secrets.token_hex(6), {"name": who or "a Neutrix user", "email": email})


def _public_url(request: Request) -> str:
    proto = request.headers.get("x-forwarded-proto", request.url.scheme)
    host = request.headers.get("x-forwarded-host", request.headers.get("host", request.url.netloc))
    return f"{proto}://{host}"


async def _twilio_form(request: Request):
    from services import verify
    form = dict((await request.form()).items())
    url = _public_url(request) + request.url.path + (("?" + request.url.query) if request.url.query else "")
    if not verify.twilio_signature_ok(url, form, request.headers.get("x-twilio-signature", "")):
        print(f"[call] bad Twilio signature for {url}")
        return None
    return form


@app.post("/api/call/voice")
async def call_voice(request: Request):
    from services import verify
    form = await _twilio_form(request)
    if form is None:
        return Response("Forbidden", status_code=403)
    return Response(verify.voice_twiml(form, _public_url(request)), media_type="application/xml")


@app.post("/api/call/whisper")
async def call_whisper(request: Request):
    from services import verify
    form = await _twilio_form(request)
    if form is None:
        return Response("Forbidden", status_code=403)
    return Response(verify.whisper_twiml(request.query_params.get("name", "")), media_type="application/xml")


@app.post("/api/call/done")
async def call_done(request: Request):
    from services import verify
    form = await _twilio_form(request)
    if form is None:
        return Response("Forbidden", status_code=403)
    return Response(verify.done_twiml(form.get("DialCallStatus", "")), media_type="application/xml")


class SupportRequest(BaseModel):
    number: Optional[str] = ""
    enabled: bool = True
    hours: Optional[str] = ""


@app.post("/api/admin/support")
def admin_support(req: Optional[SupportRequest] = None, authorization: str = Header("")):
    """Admin: the phone number customer-care calls ring (never shown to callers). Empty body = just read."""
    from services import verify
    token = authorization.split(" ", 1)[1] if authorization.lower().startswith("bearer ") else ""
    try:
        admin_tools.verify_admin(token)
        if req is not None and (req.number is not None):
            verify.set_support(req.number or "", req.enabled, req.hours or "")
        return {"ok": True, **verify.admin_support()}
    except admin_tools.AdminNotConfigured as e:
        return {"ok": False, "message": str(e)}
    except (PermissionError, ValueError) as e:
        return {"ok": False, "message": str(e)}
    except Exception as e:
        print(f"[admin] support: {e}")
        return {"ok": False, "message": "Could not save. Try again."}


class ParentalRequest(BaseModel):
    action: str = "status"
    name: Optional[str] = None
    code: Optional[str] = None
    child: Optional[str] = None
    controls: Optional[dict] = None
    activity: Optional[dict] = None


@app.post("/api/parental")
def parental_route(req: ParentalRequest, authorization: str = Header("")):
    """Parental controls for under-18 accounts: link a parent, what the child can use, what the parent can see."""
    from services import parental
    try:
        return {"ok": True, **parental.act(_bearer(authorization), req.dict())}
    except (PermissionError, ValueError) as e:
        return {"ok": False, "message": str(e)}
    except Exception as e:
        print(f"[parental] {e}")
        return {"ok": False, "message": "Could not save. Try again."}


@app.get("/api/inbox")
def inbox(since: int = 0, authorization: str = Header("")):
    """The in-app bell: everything Neutrix sent this person (requests, shares, reminders, family alerts, weekly)."""
    from services import trusted, push
    try:
        me = trusted._user(_bearer(authorization))
        return {"ok": True, "items": push.inbox_list(push._db(), me["uid"], int(since or 0))}
    except PermissionError as e:
        return {"ok": False, "message": str(e)}
    except Exception as e:
        print(f"[inbox] {type(e).__name__}: {e}")
        return {"ok": False, "message": "Could not load.", "why": f"{type(e).__name__}: {str(e)[:160]}"}


@app.get("/api/abdm/status")
def abdm_status():
    """Whether the ABHA / ABDM records import is switched on (keys set after NHA approval)."""
    from services import abdm
    return {"ok": True, **abdm.status()}


@app.get("/api/push/sweep")
def push_sweep():
    """Run every 30 minutes by GitHub Actions: doses past their time and not ticked -> family's phones."""
    try:
        return {"ok": True, **push.sweep()}
    except admin_tools.AdminNotConfigured as e:
        return {"ok": False, "message": str(e), "setup": True}
    except Exception as e:
        print(f"[push] sweep failed: {e}")
        return {"ok": False, "message": str(e)[:200]}


# ---------- Admin: delete a user completely (data + sign-in account) ----------
class DeleteUserRequest(BaseModel):
    uid: str


@app.post("/api/admin/delete-user")
def admin_delete_user(req: DeleteUserRequest, authorization: str = Header("")):
    token = authorization.split(" ", 1)[1] if authorization.lower().startswith("bearer ") else ""
    try:
        admin = admin_tools.verify_admin(token)
        result = admin_tools.delete_user_completely(req.uid.strip(), admin)
        return {"ok": True, **result}
    except admin_tools.AdminNotConfigured as e:
        return {"ok": False, "message": str(e), "setup": True}
    except (PermissionError, ValueError) as e:
        return {"ok": False, "message": str(e)}
    except Exception as e:
        print(f"[admin] delete failed: {e}")
        return {"ok": False, "message": f"Could not delete this user: {e}"}


# ---------- Admin: email registered people (one email each, nobody sees the other addresses) ----------
class AdminEmailRequest(BaseModel):
    to: List[str]
    subject: str = ""
    body: str


@app.post("/api/admin/send-email")
def admin_send_email(req: AdminEmailRequest, authorization: str = Header("")):
    token = authorization.split(" ", 1)[1] if authorization.lower().startswith("bearer ") else ""
    try:
        admin = admin_tools.verify_admin(token)
    except admin_tools.AdminNotConfigured as e:
        return {"ok": False, "message": str(e)}
    except PermissionError as e:
        return {"ok": False, "message": str(e)}
    recipients = list(dict.fromkeys(a.strip().lower() for a in req.to if a and a.strip()))
    if not recipients:
        return {"ok": False, "message": "Choose at least one person."}
    if len(recipients) > 50:
        return {"ok": False, "message": "Send to 50 people or fewer at a time."}
    if not req.body.strip():
        return {"ok": False, "message": "Write a message first."}
    results = []
    for address in recipients:
        ok, message = send_team_email(address, req.subject, req.body, reply_to=admin.get("email", ""))
        results.append({"to": address, "ok": ok, "message": message})
    sent = sum(1 for r in results if r["ok"])
    print(f"[admin] {admin.get('email')} emailed {sent}/{len(results)} people")
    return {"ok": sent > 0, "sent": sent, "failed": len(results) - sent, "results": results,
            "message": f"Sent to {sent} of {len(results)}."}


# ---------- Calendar file for medicine reminders (iPhone opens it from a real address) ----------
@app.post("/api/calendar-file")
def calendar_file(ics: str = Form(...)):
    # Hands the calendar file made on the page straight back (nothing is saved)
    if not ics.startswith("BEGIN:VCALENDAR") or len(ics) > 100_000:
        return Response("Not a calendar file", status_code=400)
    return Response(ics, media_type="text/calendar; charset=utf-8",
                    headers={"Content-Disposition": 'inline; filename="Neutrix_medicine_reminders.ics"'})


# ---------- Chat ----------
class ChatMessage(BaseModel):
    role: str
    text: str


class AskRequest(BaseModel):
    question: str
    report_text: str = ""
    language: str = "English"
    history: List[ChatMessage] = []
    app_context: str = ""
    page: str = ""


@app.post("/api/ask")
def ask_question(req: AskRequest):
    print(f"[ask] Question: {req.question}")
    history = [m.model_dump() for m in req.history]
    from services import ai_engine
    ai_engine.LAST_CHAT_INFO.clear()
    answer = answer_question(req.question, req.report_text, history, req.language,
                             app_context=req.app_context, page=req.page)
    return {"answer": answer, "info": dict(ai_engine.LAST_CHAT_INFO)}


# ---------- Neutrix Assistant (voice + text helper that can use the website) ----------
class AssistantRequest(BaseModel):
    message: str = ""
    history: list = []
    page: dict = {}
    results: str = ""
    detail: bool = False
    language: str = "English"
    signed_in: bool = False
    device: str = "web"
    name: str = ""


@app.get("/api/assistant/ping")
def assistant_ping():
    # Called when a page opens, so a sleeping free server is awake before the user talks
    return {"ok": True}


class VoiceRequest(BaseModel):
    text: str
    voice: str = ""


@app.post("/api/assistant/voice")
def assistant_voice(req: VoiceRequest):
    # Human-sounding voice for the assistant's replies (WAV). 503 = use the device's own voice.
    from fastapi.responses import Response as _Resp
    from services.voice import speak
    try:
        return _Resp(content=speak(req.text, req.voice), media_type="audio/wav",
                     headers={"Cache-Control": "public, max-age=604800"})
    except Exception as e:
        return _Resp(content=str(e)[:200], status_code=503, media_type="text/plain")


class BodyMapRequest(BaseModel):
    report: str
    language: str = "English"
    sex: str = "neutral"


@app.post("/api/body-map")
def body_map_route(req: BodyMapRequest):
    # 3D body view: which parts of the body the report is about, with simple explanations
    from services.body_map import body_map
    try:
        return body_map(req.report, req.language, req.sex)
    except Exception as e:
        return JSONResponse({"error": str(e)[:300]}, status_code=503)


class PillCheckRequest(BaseModel):
    image: str            # data URL or base64 (jpeg / png / webp)
    medicines: list = []  # "Atorvastatin 40 mg" ...


@app.post("/api/pill-check")
def pill_check_route(req: PillCheckRequest):
    # Medicine photo check: read the printed label and compare it with the patient's medicine list
    import base64
    from services.pill_check import pill_check
    m = re.match(r"^data:(image/(?:jpeg|png|webp));base64,(.*)$", req.image or "", re.S)
    mime, b64 = (m.group(1), m.group(2)) if m else ("image/jpeg", req.image or "")
    try:
        data = base64.b64decode(b64, validate=False)
    except Exception:
        return JSONResponse({"error": "bad image"}, status_code=400)
    if len(data) < 1000 or len(data) > 6_000_000:
        return JSONResponse({"error": "image size"}, status_code=400)
    try:
        return pill_check(data, mime, [str(x) for x in req.medicines][:40])
    except Exception as e:
        return JSONResponse({"error": str(e)[:300]}, status_code=503)


class LabTrendsRequest(BaseModel):
    report: str


@app.post("/api/lab-trends")
def lab_trends_route(req: LabTrendsRequest):
    # My Improvements: every numeric test result in the reports with its date (copied, never calculated)
    from services.lab_trends import lab_trends
    try:
        return lab_trends(req.report)
    except Exception as e:
        return JSONResponse({"error": str(e)[:300]}, status_code=503)


class RefillQuoteRequest(BaseModel):
    medicines: list = []
    bill_text: str = ""


@app.post("/api/refill-quote")
def refill_quote_route(req: RefillQuoteRequest):
    # Refills: price per tablet (from their own bill, else a typical MRP) for the in-app order
    from services.refill_quote import refill_quote
    try:
        return refill_quote(req.medicines, req.bill_text)
    except Exception as e:
        return JSONResponse({"error": str(e)[:300]}, status_code=503)


class CareFlowRequest(BaseModel):
    report: str
    language: str = "English"


@app.post("/api/care-flow")
def care_flow_route(req: CareFlowRequest):
    # Care plan as a flowchart: the report's own discharge advice as ordered steps + "when to get help" branches
    from services.care_flow import care_flow
    try:
        return care_flow(req.report, req.language)
    except Exception as e:
        return JSONResponse({"error": str(e)[:300]}, status_code=503)


class FoodEstimateRequest(BaseModel):
    name: str


@app.post("/api/food-estimate")
def food_estimate_route(req: FoodEstimateRequest):
    # Food Checker: estimated nutrients for a food that is not in the food list (the page's rules decide if it is safe)
    from services.food_estimate import food_estimate
    try:
        return food_estimate(req.name)
    except Exception as e:
        return JSONResponse({"error": str(e)[:300]}, status_code=503)


@app.post("/api/assistant/live")
def assistant_live(origin: str = Header(default=""), referer: str = Header(default="")):
    # A short-lived pass for Gemini Live (real-time voice). The API key itself never leaves the server.
    # Only handed to pages of this website / the app (stops other sites using the key).
    src = origin or referer
    if src and not any(h in src for h in ("neutrix-health.onrender.com", "localhost", "127.0.0.1", "capacitor://", "https://localhost")):
        return JSONResponse({"error": "not allowed"}, status_code=403)
    from services.live import start
    try:
        return start()
    except Exception as e:
        return JSONResponse({"error": str(e)[:300]}, status_code=503)


@app.post("/api/assistant/voice/stream")
def assistant_voice_stream(req: VoiceRequest):
    # Same voice, sent piece by piece so it starts talking straight away (raw 16-bit PCM, 24 kHz, mono)
    from fastapi.responses import Response as _Resp, StreamingResponse
    from services.voice import stream
    try:
        pieces = stream(req.text, req.voice)
    except Exception as e:
        return _Resp(content=str(e)[:300], status_code=503, media_type="text/plain")
    return StreamingResponse(pieces, media_type="audio/L16; rate=24000; channels=1",
                             headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})


@app.post("/api/assistant")
def assistant(req: AssistantRequest):
    from services.assistant import assistant_turn
    return assistant_turn(req.model_dump())


# ---------- Medicine plan, check-ups, schedule ----------
class PlanRequest(BaseModel):
    report_text: str
    bill_text: str = ""
    language: str = "English"


@app.post("/api/medicine-plan")
def medicine_plan(req: PlanRequest):
    print("[plan] Generating medicine plan...")
    text, ok = generate_medicine_plan(req.report_text, req.bill_text, req.language)
    return {"plan": text, "ok": ok}


@app.post("/api/checkups")
def checkups(req: PlanRequest):
    print("[checkups] Mapping check-ups...")
    text, ok = generate_checkups(req.report_text, req.language)
    return {"checkups": text, "ok": ok}


@app.post("/api/schedule")
def schedule(req: PlanRequest):
    print("[schedule] Building daily schedule...")
    doses, message, ok = generate_schedule(req.report_text, req.bill_text)
    return {"doses": doses, "message": message, "ok": ok}


class ExerciseRequest(BaseModel):
    report_text: str


@app.post("/api/exercises")
def exercises(req: ExerciseRequest):
    print("[exercises] Looking for exercises in the reports...")
    items, restrictions_en, restrictions_ml, message, ok = generate_exercises(req.report_text)
    return {"exercises": items, "restrictions_en": restrictions_en,
            "restrictions_ml": restrictions_ml, "message": message, "ok": ok}


class ProgressRequest(BaseModel):
    facts: dict


@app.post("/api/progress-report")
def progress_report(req: ProgressRequest):
    print("[progress] Writing the overall progress report...")
    report, ok = generate_progress_report(req.facts)
    return {"report": report, "ok": ok}


# ---------- Compare a new report with earlier ones ----------
@app.post("/api/compare")
def compare(
    files: List[UploadFile] = File(...),
    previous_text: str = Form(""),
    language: str = Form("English")
):
    new_docs = [(f.filename, f.file.read()) for f in files]
    new_text, comparison, ok = compare_reports(previous_text, new_docs, language)
    return {
        "filenames": [f.filename for f in files],
        "new_text": new_text,
        "comparison": comparison,
        "ok": ok,
    }


# ---------- Ask Doctor: send the message to the doctor's email ----------
class EmailRequest(BaseModel):
    to: str
    subject: str = ""
    body: str
    patient_name: str = ""
    reply_to: str = ""


@app.post("/api/send-email")
def send_email(req: EmailRequest):
    ok, message = send_doctor_email(req.to, req.subject, req.body, req.patient_name, req.reply_to)
    return {"ok": ok, "message": message}


# ---------- Translation ----------
class TranslateRequest(BaseModel):
    text: str
    target_language: str


@app.post("/api/translate")
def translate(req: TranslateRequest):
    print(f"[translate] -> {req.target_language} ({len(req.text)} chars)")
    text, ok = translate_markdown(req.text, req.target_language)
    return {"text": text, "ok": ok}


# ---------- The website itself ----------
# The backend also serves the frontend folder, so the whole app works from ONE address
# (http://127.0.0.1:8000 on your computer, or a public link when it is put online).
FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"


@app.get("/", include_in_schema=False)
def open_website():
    return RedirectResponse(url="/home.html")


# Firebase web settings (accounts + online saving) come from the FIREBASE_CONFIG
# environment variable, so the key is not stored in GitHub.
# Paste Firebase's whole "const firebaseConfig = {...}" snippet (or JSON) into it.
@app.get("/firebase-config.js", include_in_schema=False)
def firebase_config():
    raw = os.getenv("FIREBASE_CONFIG", "")
    pairs = dict(re.findall(r'["\']?(\w+)["\']?\s*:\s*["\']([^"\']*)["\']', raw))
    if not pairs.get("apiKey"):
        static = FRONTEND_DIR / "firebase-config.js"
        if static.is_file():
            return FileResponse(static, media_type="application/javascript")
        return Response("window.NEUTRIX_FIREBASE_CONFIG = {};", media_type="application/javascript")
    body = "window.NEUTRIX_FIREBASE_CONFIG = " + json.dumps(pairs) + ";"
    return Response(body, media_type="application/javascript", headers={"Cache-Control": "no-cache"})


# ---------- Android app (Trusted Web Activity) ----------
# The app shows this website full screen. Android checks this file to confirm the app and the
# website belong together (otherwise it shows an address bar). The fingerprint is public.
APP_LINK_FILE = Path(__file__).resolve().parent.parent / "android" / "app-link.json"

@app.get("/.well-known/assetlinks.json", include_in_schema=False)
def android_asset_links():
    try:
        info = json.loads(APP_LINK_FILE.read_text())
    except Exception:
        info = {}
    package = os.getenv("ANDROID_PACKAGE", info.get("package_name", "com.neutrinos.neutrixhealth"))
    prints = [p.strip() for p in os.getenv("ANDROID_CERT_SHA256", "").split(",") if p.strip()] or info.get("sha256_cert_fingerprints", [])
    body = [{
        "relation": ["delegate_permission/common.handle_all_urls"],
        "target": {"namespace": "android_app", "package_name": package, "sha256_cert_fingerprints": prints}
    }]
    return Response(json.dumps(body), media_type="application/json")


@app.get("/manifest.webmanifest", include_in_schema=False)
def web_manifest():
    return FileResponse(FRONTEND_DIR / "manifest.webmanifest", media_type="application/manifest+json")


if FRONTEND_DIR.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")


if __name__ == "__main__":
    # PORT is set automatically by hosting sites like Render; 8000 on your computer.
    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("main:app", host="127.0.0.1" if "PORT" not in os.environ else "0.0.0.0", port=port, reload=False)
    