"""
Identity checks for the patient profile, and customer-care calls.

1. Aadhaar match: the details the person typed (name, date of birth, gender, Aadhaar number) are compared with a photo
   of their Aadhaar card or their e-Aadhaar PDF. e-Aadhaar PDFs are locked with a password (the first 4 letters of the
   name in CAPITALS + year of birth, e.g. ASHA1962): we try that from what they typed, else ask them for it.
   The document is read once and never stored; only "verified", the name/date on the card and the LAST 4 digits are kept.
   This is a document match, not UIDAI e-KYC (that needs a licensed UIDAI partner).
2. Phone: a one-time code by SMS (or a voice call) through Twilio Verify.
3. Email: a 6-digit code by email (the same mail sender as doctor emails), 10 minutes, 5 tries.
   Results live in verified/{uid} (only this server writes it).
4. Customer-care calls: a browser calls through Twilio Voice; Twilio rings the support number the admin typed on the
   Admin page. The caller never sees that number, and the phone sees the Neutrix (Twilio) number, not the caller.

Settings on the server (Render → Environment):
  TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN          the Twilio account
  TWILIO_VERIFY_SID                               a Verify service (for phone codes)
  TWILIO_API_KEY, TWILIO_API_SECRET               an API key (for browser calls)
  TWILIO_TWIML_APP_SID                            a TwiML App whose Voice URL is https://<server>/api/call/voice
  TWILIO_CALLER_ID                                the Twilio phone number your phone will see
"""
import base64
import difflib
import hashlib
import hmac
import json
import os
import random
import re
import time

import requests

from services.push import _db
from services.trusted import _user

TW = lambda k: os.getenv(k, "").strip()


def _now():
    return int(time.time() * 1000)


def _vref(uid):
    return _db().collection("verified").document(uid)


def status(id_token: str) -> dict:
    me = _user(id_token)
    d = _vref(me["uid"]).get()
    d = (d.to_dict() if d.exists else {}) or {}
    return {"email": d.get("email") or None, "phone": d.get("phone") or None, "people": d.get("people") or {},
            "accountEmail": me.get("email"), "phoneReady": bool(TW("TWILIO_ACCOUNT_SID") and TW("TWILIO_AUTH_TOKEN") and TW("TWILIO_VERIFY_SID"))}


# =====================================================================================================================
# Aadhaar
# =====================================================================================================================
_VD = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6], [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
       [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1], [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
       [8, 7, 6, 5, 9, 3, 2, 1, 0, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]]
_VP = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
       [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1], [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]]


def aadhaar_valid(num: str) -> bool:
    """A real Aadhaar number: 12 digits, does not start with 0 or 1, and passes the Verhoeff check digit."""
    d = re.sub(r"\D", "", num or "")
    if len(d) != 12 or d[0] in "01":
        return False
    c = 0
    for i, ch in enumerate(reversed(d)):
        c = _VD[c][_VP[i % 8][int(ch)]]
    return c == 0


def _norm_name(s):
    s = re.sub(r"[^a-z ]", " ", (s or "").lower())
    s = re.sub(r"\b(mr|mrs|ms|dr|shri|smt|kum)\b", " ", s)
    return " ".join(sorted(s.split()))


def _name_score(a, b):
    a, b = _norm_name(a), _norm_name(b)
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    # initials ("A Menon" vs "Asha Menon") count a little
    return difflib.SequenceMatcher(None, a, b).ratio()


def _gender(s):
    s = (s or "").strip().lower()
    if s.startswith(("m", "पु")) or "male" == s:
        return "male"
    if s.startswith(("f", "म")) or "female" in s:
        return "female"
    if s.startswith(("t", "o")):
        return "other"
    return ""


def _dob(s):
    """→ ('YYYY-MM-DD' or '', 'YYYY' or '')"""
    s = (s or "").strip()
    m = re.search(r"(\d{4})-(\d{2})-(\d{2})", s)
    if m:
        return f"{m.group(1)}-{m.group(2)}-{m.group(3)}", m.group(1)
    m = re.search(r"(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})", s)
    if m:
        return f"{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}", m.group(3)
    m = re.search(r"(19|20)\d{2}", s)
    return "", (m.group(0) if m else "")


def _pdf_password_guess(name, dob):
    letters = re.sub(r"[^A-Za-z]", "", name or "").upper()
    _, yob = _dob(dob)
    return (letters[:4] + yob) if len(letters) >= 1 and yob else ""


def _read_card(data: bytes, filename: str, password: str, typed: dict) -> dict:
    """→ {"fields": {...}} or {"needs_password": True, "wrong": bool} or {"error": "..."}"""
    from services.ai_engine import generate, parse_json, image_mime
    from google.genai import types

    ask = """This should be an Indian Aadhaar card (or e-Aadhaar). Read it and return ONLY JSON:
{"is_aadhaar": true|false, "name": "name in English as printed", "dob": "DD/MM/YYYY or empty", "yob": "YYYY if only the year is printed, else empty",
 "gender": "Male|Female|Transgender|", "aadhaar_number": "the 12 digits as printed (keep X for masked digits)",
 "looks_edited": true|false (signs the image was digitally changed, or text pasted on), "readable": true|false}
Never guess digits you cannot read; use X for them."""
    is_pdf = data[:5] == b"%PDF-" or (filename or "").lower().endswith(".pdf")
    if is_pdf:
        import pymupdf
        try:
            doc = pymupdf.open(stream=data, filetype="pdf")
        except Exception:
            return {"error": "This PDF could not be opened."}
        if doc.needs_pass:
            tried = [p for p in [password, _pdf_password_guess(typed.get("name"), typed.get("dob"))] if p]
            ok = any(doc.authenticate(p) for p in dict.fromkeys(tried))
            if not ok:
                return {"needs_password": True, "wrong": bool(password)}
        text = "\n".join(p.get_text() for p in doc)[:8000]
        if len(text.strip()) > 80:
            r = parse_json(generate(ask + "\n\nTEXT OF THE DOCUMENT:\n" + text, json_mode=True)) or {}
            r["source"] = "e-Aadhaar PDF"
            return {"fields": r}
        # a scanned PDF: look at the first page as a picture
        pix = doc[0].get_pixmap(dpi=170)
        data, mime = pix.tobytes("png"), "image/png"
    else:
        mime = image_mime(filename or "card.jpg", data)
        if not mime:
            return {"error": "That file is not a photo or PDF."}
    r = parse_json(generate([types.Part.from_bytes(data=data, mime_type=mime), ask], json_mode=True)) or {}
    r["source"] = "photo of Aadhaar" if not is_pdf else "scanned e-Aadhaar"
    return {"fields": r}


def _age(dob_iso: str, yob: str = "") -> int | None:
    """Age in whole years today, from 'YYYY-MM-DD' (or only the birth year)."""
    import datetime as _dt
    t = _dt.date.today()
    try:
        if dob_iso:
            y, m, d = (int(x) for x in dob_iso.split("-"))
            return t.year - y - ((t.month, t.day) < (m, d))
        if yob:
            return t.year - int(yob)
    except Exception:
        pass
    return None


def aadhaar(id_token: str, data: bytes, filename: str, password: str, typed: dict, person: str = "me") -> dict:
    """The Aadhaar number is read FROM the card (never typed). The card's name and age are checked against the patient profile."""
    me = _user(id_token)
    typed = {k: str(typed.get(k) or "")[:80] for k in ("name", "dob")}
    got = _read_card(data, filename, password, typed)
    if got.get("needs_password"):
        return {"ok": False, "needs_password": True, "wrong": got.get("wrong"),
                "message": "Wrong password." if got.get("wrong") else "This e-Aadhaar PDF is locked."}
    if got.get("error"):
        return {"ok": False, "message": got["error"]}
    f = got["fields"]
    if not f.get("is_aadhaar") or f.get("readable") is False:
        return {"ok": False, "message": "This doesn't look like a clear Aadhaar card. Try a sharper photo of the front, or your e-Aadhaar PDF."}

    # the number, as printed on the card (masked digits stay X)
    card_digits = re.sub(r"[^\dX]", "", str(f.get("aadhaar_number") or "").upper())[:12]
    full = card_digits if re.fullmatch(r"\d{12}", card_digits) else ""
    if full and not aadhaar_valid(full):
        return {"ok": False, "message": "The Aadhaar number on this card couldn't be read correctly. Try a sharper photo, or your e-Aadhaar PDF."}
    if len(card_digits) != 12 or not re.fullmatch(r"\d{4}", card_digits[-4:]):
        return {"ok": False, "message": "Couldn't read the Aadhaar number on this card. Try a sharper photo of the front, or your e-Aadhaar PDF."}
    shown = " ".join(card_digits[i:i + 4] for i in (0, 4, 8))

    checks = []
    ns = _name_score(typed["name"], f.get("name"))
    checks.append({"field": "name", "typed": typed["name"], "card": f.get("name") or "", "ok": ns >= 0.86, "close": 0.7 <= ns < 0.86})
    tdob, tyob = _dob(typed["dob"])
    cdob, cyob = _dob(f.get("dob") or "")
    cyob = cyob or (f.get("yob") or "")
    t_age, c_age = _age(tdob, tyob), _age(cdob, cyob)
    if cdob:
        age_ok = t_age is not None and t_age == c_age
    else:   # only the birth year is printed: allow the birthday not having come yet this year
        age_ok = t_age is not None and c_age is not None and c_age - 1 <= t_age <= c_age
    checks.append({"field": "age", "typed": "" if t_age is None else str(t_age), "card": "" if c_age is None else str(c_age), "ok": age_ok})

    verified = all(c["ok"] for c in checks) and not f.get("looks_edited")
    if verified:
        person = re.sub(r"[^\w-]", "", person or "me")[:40] or "me"
        _vref(me["uid"]).set({"people": {person: {"aadhaar": {"verified": True, "name": f.get("name") or "", "dob": f.get("dob") or f.get("yob") or "",
                                                              "last4": card_digits[-4:], "source": f.get("source"), "at": _now()}}}}, merge=True)
    return {"ok": True, "verified": verified, "checks": checks, "number": shown, "edited": bool(f.get("looks_edited")), "source": f.get("source"),
            "message": "Verified: your name and age match your Aadhaar." if verified else
            ("This card looks edited, so it can't be used." if f.get("looks_edited") else
             "Your name or age doesn't match your Aadhaar. Fix them in your profile and check again.")}


# =====================================================================================================================
# Phone (Twilio Verify) and email codes
# =====================================================================================================================
def _phone_e164(p: str) -> str:
    d = re.sub(r"[^\d+]", "", p or "")
    if d.startswith("+"):
        return d if 10 <= len(d) <= 16 else ""
    d = d.lstrip("0")
    if len(d) == 10:
        return "+91" + d
    if len(d) == 12 and d.startswith("91"):
        return "+" + d
    return ""


def _limit(uid, kind, per_min=1, per_hour=5):
    ref = _db().collection("verifyCodes").document(f"{uid}_{kind}_rate")
    d = ref.get()
    d = (d.to_dict() if d.exists else {}) or {}
    times = [t for t in (d.get("t") or []) if _now() - t < 3600000]
    if any(_now() - t < 60000 * per_min for t in times[-1:]) or len(times) >= per_hour:
        raise ValueError("Please wait a minute before asking for another code.")
    ref.set({"t": times + [_now()]})


def phone_start(id_token: str, phone: str, channel: str = "sms") -> dict:
    me = _user(id_token)
    to = _phone_e164(phone)
    if not to:
        return {"ok": False, "message": "Type the phone number with its country code, e.g. +91 98765 43210."}
    if not (TW("TWILIO_ACCOUNT_SID") and TW("TWILIO_AUTH_TOKEN") and TW("TWILIO_VERIFY_SID")):
        return {"ok": False, "setup": True, "message": "Phone verification isn't switched on yet (Twilio is not set up on the server)."}
    _limit(me["uid"], "phone")
    r = requests.post(f"https://verify.twilio.com/v2/Services/{TW('TWILIO_VERIFY_SID')}/Verifications",
                      data={"To": to, "Channel": "call" if channel == "call" else "sms"}, auth=(TW("TWILIO_ACCOUNT_SID"), TW("TWILIO_AUTH_TOKEN")), timeout=20)
    if r.status_code >= 300:
        print(f"[verify] twilio start {r.status_code}: {r.text[:200]}")
        return {"ok": False, "message": "Could not send the code. Check the number and try again."}
    return {"ok": True, "to": to[:-4].replace(to[3:-4], "•" * len(to[3:-4])) + to[-4:]}


def phone_check(id_token: str, phone: str, code: str) -> dict:
    me = _user(id_token)
    to = _phone_e164(phone)
    code = re.sub(r"\D", "", code or "")[:10]
    if not to or len(code) < 4:
        return {"ok": False, "message": "Type the code from the SMS."}
    r = requests.post(f"https://verify.twilio.com/v2/Services/{TW('TWILIO_VERIFY_SID')}/VerificationCheck",
                      data={"To": to, "Code": code}, auth=(TW("TWILIO_ACCOUNT_SID"), TW("TWILIO_AUTH_TOKEN")), timeout=20)
    ok = r.status_code < 300 and (r.json() or {}).get("status") == "approved"
    if ok:
        _vref(me["uid"]).set({"phone": {"number": to, "at": _now()}}, merge=True)
    return {"ok": ok, "message": "Phone number verified." if ok else "That code is wrong or has expired."}


def email_start(id_token: str, email: str) -> dict:
    from services.email_sender import send_team_email, EMAIL_RE
    me = _user(id_token)
    email = (email or "").strip().lower()
    if not EMAIL_RE.match(email):
        return {"ok": False, "message": "That email address doesn't look right."}
    # the account's own Google email is already verified by Google
    if email == (me.get("email") or "").lower() and me.get("email_verified"):
        _vref(me["uid"]).set({"email": {"address": email, "at": _now(), "by": "google"}}, merge=True)
        return {"ok": True, "verified": True, "message": "Already verified by your Google sign-in."}
    _limit(me["uid"], "email")
    code = f"{random.SystemRandom().randint(0, 999999):06d}"
    _db().collection("verifyCodes").document(f"{me['uid']}_email").set({
        "email": email, "hash": hashlib.sha256((code + me["uid"]).encode()).hexdigest(), "exp": _now() + 600000, "tries": 0})
    ok, msg = send_team_email(email, f"Your Neutrix code: {code}",
                              f"Your Neutrix Health verification code is:\n\n    {code}\n\nIt works for 10 minutes. If you didn't ask for it, you can ignore this email.")
    if not ok:
        print(f"[verify] email: {msg}")
        return {"ok": False, "message": "Could not send the email. Try again in a moment."}
    return {"ok": True, "message": f"We sent a 6-digit code to {email}."}


def email_check(id_token: str, code: str) -> dict:
    me = _user(id_token)
    ref = _db().collection("verifyCodes").document(f"{me['uid']}_email")
    d = ref.get()
    d = (d.to_dict() if d.exists else {}) or {}
    if not d or d.get("exp", 0) < _now():
        return {"ok": False, "message": "That code has expired. Ask for a new one."}
    if d.get("tries", 0) >= 5:
        return {"ok": False, "message": "Too many tries. Ask for a new code."}
    good = hmac.compare_digest(d.get("hash", ""), hashlib.sha256((re.sub(r"\D", "", code or "") + me["uid"]).encode()).hexdigest())
    if not good:
        ref.set({"tries": d.get("tries", 0) + 1}, merge=True)
        return {"ok": False, "message": "That code is wrong."}
    ref.delete()
    _vref(me["uid"]).set({"email": {"address": d["email"], "at": _now(), "by": "code"}}, merge=True)
    return {"ok": True, "message": "Email verified."}


# =====================================================================================================================
# Customer-care calls (Twilio Voice)
# =====================================================================================================================
def _support():
    d = _db().collection("config").document("support").get()
    return (d.to_dict() if d.exists else {}) or {}


def call_ready() -> dict:
    missing = [k for k in ("TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_API_KEY", "TWILIO_API_SECRET", "TWILIO_TWIML_APP_SID", "TWILIO_CALLER_ID") if not TW(k)]
    s = _support()
    return {"enabled": not missing and bool(s.get("number")) and s.get("enabled", True) is not False, "missing": missing,
            "hasNumber": bool(s.get("number")), "hours": s.get("hours") or ""}


def _b64(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def call_token(identity: str, params: dict) -> dict:
    """A 1-hour Twilio access token that lets this browser place ONE kind of call: to our support line."""
    if not call_ready()["enabled"]:
        return {"ok": False, "message": "Calls aren't available right now."}
    now = int(time.time())
    key, secret = TW("TWILIO_API_KEY"), TW("TWILIO_API_SECRET")
    header = {"typ": "JWT", "alg": "HS256", "cty": "twilio-fpa;v=1"}
    payload = {"jti": f"{key}-{now}", "iss": key, "sub": TW("TWILIO_ACCOUNT_SID"), "iat": now, "nbf": now - 5, "exp": now + 3600,
               "grants": {"identity": identity, "voice": {"incoming": {"allow": False},
                                                          "outgoing": {"application_sid": TW("TWILIO_TWIML_APP_SID"), "params": params}}}}
    signing = _b64(json.dumps(header, separators=(",", ":")).encode()) + "." + _b64(json.dumps(payload, separators=(",", ":")).encode())
    sig = _b64(hmac.new(secret.encode(), signing.encode(), hashlib.sha256).digest())
    return {"ok": True, "token": signing + "." + sig}


def twilio_signature_ok(url: str, params: dict, signature: str) -> bool:
    token = TW("TWILIO_AUTH_TOKEN")
    if not token:
        return False
    s = url + "".join(k + str(params[k]) for k in sorted(params))
    want = base64.b64encode(hmac.new(token.encode(), s.encode(), hashlib.sha1).digest()).decode()
    return hmac.compare_digest(want, signature or "")


def _xml(s):
    return (s or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def voice_twiml(params: dict, base: str) -> str:
    """What Twilio does when a browser calls: ring the support phone (it sees the Neutrix number), and tell the person
    who picks up who is calling before connecting."""
    s = _support()
    number = s.get("number") or ""
    who = re.sub(r"[^\w .@-]", "", str(params.get("name") or "a Neutrix user"))[:40]
    try:
        _db().collection("calls").add({"at": _now(), "name": who, "email": str(params.get("email") or "")[:80], "sid": params.get("CallSid", "")})
    except Exception as e:
        print(f"[call] log: {e}")
    if not number or s.get("enabled") is False:
        return '<?xml version="1.0" encoding="UTF-8"?><Response><Say>Sorry, customer care is not available right now. Please try again later.</Say></Response>'
    from urllib.parse import quote
    whisper = f"{base}/api/call/whisper?name={quote(who)}"
    return ('<?xml version="1.0" encoding="UTF-8"?><Response>'
            f'<Dial callerId="{_xml(TW("TWILIO_CALLER_ID"))}" answerOnBridge="true" timeout="30" action="{_xml(base)}/api/call/done">'
            f'<Number url="{_xml(whisper)}">{_xml(number)}</Number></Dial></Response>')


def whisper_twiml(name: str) -> str:
    n = _xml(re.sub(r"[^\w .@-]", "", name or "a Neutrix user")[:40])
    return f'<?xml version="1.0" encoding="UTF-8"?><Response><Say>Neutrix customer care call from {n}. Connecting now.</Say></Response>'


def done_twiml(dial_status: str) -> str:
    if dial_status in ("no-answer", "busy", "failed"):
        return ('<?xml version="1.0" encoding="UTF-8"?><Response><Say>Sorry, nobody could take your call right now. '
                'Please try again in a little while, or use Report a problem in the app.</Say><Hangup/></Response>')
    return '<?xml version="1.0" encoding="UTF-8"?><Response><Hangup/></Response>'


def set_support(number: str, enabled: bool, hours: str) -> dict:
    n = _phone_e164(number) if number else ""
    if number and not n:
        raise ValueError("Type the number with its country code, e.g. +91 98765 43210.")
    _db().collection("config").document("support").set({"number": n, "enabled": bool(enabled), "hours": (hours or "")[:80], "at": _now()}, merge=True)
    return {"number": n, "enabled": bool(enabled), "hours": hours or ""}


def admin_support() -> dict:
    s = _support()
    calls = []
    try:
        for d in _db().collection("calls").order_by("at", direction="DESCENDING").limit(15).stream():
            calls.append(d.to_dict())
    except Exception as e:
        print(f"[call] list: {e}")
    return {"number": s.get("number") or "", "enabled": s.get("enabled", True) is not False, "hours": s.get("hours") or "", "ready": call_ready(), "calls": calls}
