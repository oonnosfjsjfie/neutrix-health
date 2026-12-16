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


# ---------- Aadhaar QR code (printed on every card and e-Aadhaar) ----------
_QR_ADDR = ["careof", "district", "landmark", "house", "location", "pincode", "postoffice", "state", "street", "subdistrict", "vtc"]


def qr_decode_text(t: str) -> dict | None:
    """The text of an Aadhaar QR code → {"kind", "name", "dob", "yob", "gender", "last4", "address": {...}} or None.
    Secure QR (2019+): a big decimal number → gzip → fields split by byte 255 (UIDAI's 'Secure QR Code' layout).
    Old QR: XML with uid/name/dob/gender and address."""
    import zlib
    t = (t or "").strip()
    if t.startswith("<") and "uid" in t.lower():
        g = lambda k: (re.search(r'\b' + k + r'\s*=\s*"([^"]*)"', t, re.I) or [None, ""])[1]
        uid = re.sub(r"\D", "", g("uid"))
        gen = {"M": "Male", "F": "Female", "T": "Transgender"}.get(g("gender").upper()[:1], g("gender"))
        return {"kind": "old", "name": g("name"), "dob": g("dob").replace("-", "/"), "yob": g("yob") or g("dob")[-4:], "gender": gen,
                "last4": uid[-4:] if uid else "", "address": {k: g(x) for k, x in [("careof", "co"), ("house", "house"), ("street", "street"),
                ("landmark", "lm"), ("location", "loc"), ("vtc", "vtc"), ("district", "dist"), ("state", "state"), ("pincode", "pc")]}}
    if not (t.isdigit() and len(t) > 200):
        return None
    try:
        n = int(t)
        body = zlib.decompress(n.to_bytes((n.bit_length() + 7) // 8, "big"), 16 + zlib.MAX_WBITS)
    except Exception:
        return None
    parts = [x.decode("iso-8859-1", "ignore").strip() for x in body[:-256].split(b"\xff")]
    for i, x in enumerate(parts[:8]):
        if re.fullmatch(r"\d{2}[-/]\d{2}[-/]\d{4}", x) and i >= 2:
            ref = re.sub(r"\D", "", parts[i - 2])
            gen = {"M": "Male", "F": "Female", "T": "Transgender"}.get((parts[i + 1] if i + 1 < len(parts) else "")[:1].upper(), "")
            addr = {k: (parts[i + 2 + j] if i + 2 + j < len(parts) else "") for j, k in enumerate(_QR_ADDR)}
            return {"kind": "secure", "name": parts[i - 1], "dob": x.replace("-", "/"), "yob": x[-4:], "gender": gen,
                    "last4": ref[:4] if len(ref) >= 4 else "", "address": addr}
    return None


def _qr_fields(img_bytes: bytes) -> dict | None:
    """Find and decode the Aadhaar QR code in a picture, or None."""
    try:
        import io, zxingcpp
        from PIL import Image
        im = Image.open(io.BytesIO(img_bytes)).convert("L")
        for scale in (1, 0.5, 2):
            pic = im if scale == 1 else im.resize((max(1, int(im.width * scale)), max(1, int(im.height * scale))))
            for r in zxingcpp.read_barcodes(pic):
                got = qr_decode_text(r.text)
                if got:
                    return got
    except Exception as e:
        print(f"[verify] qr: {e}")
    return None


def _pdf_signature(data: bytes, doc) -> dict:
    """The original e-Aadhaar PDF is digitally signed by UIDAI. → {"signed": bool, "changed_after": bool}"""
    signed = False
    try:
        signed = doc.get_sigflags() >= 1
    except Exception:
        pass
    br = re.findall(rb"/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]", data)
    signed = signed or bool(br)
    changed = False
    if br:
        a, b, c, d = (int(x) for x in br[-1])
        # a signature covers the whole file; anything added after it means the PDF was changed after UIDAI signed it
        changed = (c + d) < len(data.rstrip(b"\r\n\x00 ")) - 2
    return {"signed": signed, "changed_after": changed}


def _read_card(data: bytes, filename: str, password: str, typed: dict) -> dict:
    """→ {"fields": {...}} or {"needs_password": True, "wrong": bool} or {"error": "...", "code": "..."}"""
    from services.ai_engine import generate, parse_json, image_mime
    from google.genai import types

    ask = """This should be an Indian Aadhaar card (or e-Aadhaar). Read it very carefully and return ONLY JSON:
{"is_aadhaar": true|false, "side": "front|back|both|unknown", "name": "name in English exactly as printed", "dob": "DD/MM/YYYY or empty",
 "yob": "YYYY if only the year is printed, else empty", "gender": "Male|Female|Transgender|",
 "aadhaar_number": "the 12 digits as printed (keep X for masked digits)",
 "unclear": ["any of: name, dob, number - fields you could not read with certainty (blur, glare, cut off, low light)"],
 "looks_edited": true|false, "edit_signs": "if looks_edited: short reason, e.g. 'name in a different font', 'photo pasted on', 'digits misaligned'",
 "readable": true|false}
looks_edited is true only for real signs of tampering: text in a different font/size/colour from the rest, letters not on the same line,
patches or smudged backgrounds behind text, a photo pasted on, numbers that don't match each other. Glare, blur or a photocopy are NOT edits.
Never guess letters or digits you cannot read: put the field in "unclear" and use X for unreadable digits."""
    is_pdf = data[:5] == b"%PDF-" or (filename or "").lower().endswith(".pdf")
    extra = {}
    if is_pdf:
        import pymupdf
        try:
            doc = pymupdf.open(stream=data, filetype="pdf")
        except Exception:
            return {"error": "This PDF could not be opened. Download your e-Aadhaar again from myaadhaar.uidai.gov.in.", "code": "bad_pdf"}
        if doc.needs_pass:
            tried = [p for p in [password, _pdf_password_guess(typed.get("name"), typed.get("dob"))] if p]
            ok = any(doc.authenticate(p) for p in dict.fromkeys(tried))
            if not ok:
                return {"needs_password": True, "wrong": bool(password)}
        text = "\n".join(p.get_text() for p in doc)[:8000]
        page_png = doc[0].get_pixmap(dpi=200).tobytes("png")
        extra["qr"] = _qr_fields(page_png)
        if len(text.strip()) > 80:
            sig = _pdf_signature(data, doc)
            extra.update(sig)
            low = re.sub(r"\s+", " ", text.lower())

            def wrong(r):   # reading check: what was read must really be in the document's text
                miss = []
                if r.get("name") and not all(w in low for w in re.findall(r"[a-z]+", (r.get("name") or "").lower())):
                    miss.append("name")
                dob = (r.get("dob") or r.get("yob") or "")
                if dob and dob not in text and dob.replace("/", "-") not in text:
                    miss.append("dob")
                num4 = re.sub(r"\D", "", str(r.get("aadhaar_number") or ""))[-4:]
                if num4 and num4 not in re.sub(r"\D", "", text):
                    miss.append("number")
                return miss
            r = parse_json(generate(ask + "\n\nTEXT OF THE DOCUMENT:\n" + text, json_mode=True)) or {}
            miss = wrong(r)
            if miss:   # read it again, copying exactly from the text
                r2 = parse_json(generate(ask + "\nCopy every value letter for letter from the text below; your last reading had mistakes in: "
                                         + ", ".join(miss) + "\n\nTEXT OF THE DOCUMENT:\n" + text, json_mode=True)) or {}
                if len(wrong(r2)) < len(miss):
                    r, miss = r2, wrong(r2)
            r["unclear"] = list(dict.fromkeys((r.get("unclear") or []) + miss))
            r["source"] = "e-Aadhaar PDF"
            r.update(extra)
            return {"fields": r}
        data, mime = page_png, "image/png"   # a scanned PDF: look at the page as a picture
    else:
        mime = image_mime(filename or "card.jpg", data)
        if not mime:
            return {"error": "That file isn't a photo or a PDF. Use a JPG/PNG photo of your Aadhaar card, or the e-Aadhaar PDF.", "code": "bad_file"}
        extra["qr"] = _qr_fields(data)
    r = parse_json(generate([types.Part.from_bytes(data=data, mime_type=mime), ask], json_mode=True)) or {}
    r["source"] = "photo of Aadhaar" if not is_pdf else "scanned e-Aadhaar"
    r.update(extra)
    return {"fields": r}


def aadhaar_qr(id_token: str, qr_text: str, typed: dict, person: str = "me") -> dict:
    """Verify from the Aadhaar QR code scanned in the browser (the raw QR text is decoded here, on the server)."""
    me = _user(id_token)
    q = qr_decode_text(qr_text)
    if not q or not q.get("name") or not (q.get("dob") or q.get("yob")):
        return {"ok": False, "code": "qr_unknown", "message": "That isn't an Aadhaar QR code we can read.",
                "tip": "Scan the big square QR code on your Aadhaar card, e-Aadhaar or m-Aadhaar."}
    return _compare(me, {"name": q["name"], "dob": q.get("dob") or "", "yob": q.get("yob") or "", "aadhaar_number": "XXXXXXXX" + (q.get("last4") or "XXXX"),
                         "source": "Aadhaar QR code", "qr": q}, typed, person)


def _real_date(iso: str) -> bool:
    import datetime as _dt
    try:
        d = _dt.date.fromisoformat(iso)
        return d <= _dt.date.today()
    except Exception:
        return False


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
        return {"ok": False, "code": got.get("code") or "read", "message": got["error"]}
    return _compare(me, got["fields"], typed, person)


def _compare(me: dict, f: dict, typed: dict, person: str) -> dict:
    """Card details (from the card or its QR code) → checks against the profile; saves the result when it all matches."""
    typed = {k: str(typed.get(k) or "")[:80] for k in ("name", "dob")}
    fail = lambda code, msg, tip="": {"ok": False, "code": code, "message": msg, "tip": tip}
    RETAKE = "Put the card on a dark table, hold the phone straight above it in good light (no flash glare), and make sure all four corners are in the photo."

    qr = f.get("qr")
    if qr and qr.get("name") and (qr.get("dob") or qr.get("yob")):
        # the side with the QR code: UIDAI's copy of the details is in it, so the front isn't needed
        f["is_aadhaar"] = True
        if f.get("side") == "back" or not f.get("name") or not (f.get("dob") or f.get("yob")):
            f["name"], f["dob"], f["yob"] = qr["name"], qr.get("dob") or "", qr.get("yob") or ""
            f["unclear"] = [u for u in (f.get("unclear") or []) if u == "number"]
            f["side"] = "qr"
        if not re.search(r"\d{4}\s*$", str(f.get("aadhaar_number") or "")) and qr.get("last4"):
            f["aadhaar_number"] = "XXXXXXXX" + qr["last4"]
            f["unclear"] = [u for u in (f.get("unclear") or []) if u != "number"]
    # 1. is it an Aadhaar at all, and the right side?
    if not f.get("is_aadhaar"):
        return fail("not_aadhaar", "This doesn't look like an Aadhaar card.", "Upload the front of your Aadhaar card, or your e-Aadhaar PDF from myaadhaar.uidai.gov.in.")
    if f.get("side") == "back" or (not f.get("name") and not f.get("dob")):
        return fail("back_side", "We couldn't read the QR code on this side of the card.", "Take a photo of the side with the QR code (the big square barcode), close up and in good light, so the whole QR code is sharp. Or use “Scan QR code” to scan it with your camera.")
    if f.get("readable") is False:
        return fail("unreadable", "The card is too blurry or dark to read.", RETAKE)

    # 2. fake or edited?
    if f.get("source") == "e-Aadhaar PDF":
        if f.get("changed_after"):
            return fail("pdf_changed", "This e-Aadhaar PDF was changed after UIDAI signed it, so it can't be used.",
                        "Download a fresh copy from myaadhaar.uidai.gov.in and upload that file without opening it in an editor.")
        if not f.get("signed"):
            return fail("pdf_unsigned", "This PDF isn't the original e-Aadhaar from UIDAI (it has no UIDAI digital signature). It may have been edited or re-saved.",
                        "Download your e-Aadhaar from myaadhaar.uidai.gov.in and upload that file as it is. Or upload a photo of your physical card.")
    if f.get("looks_edited"):
        why = (f.get("edit_signs") or "").strip().rstrip(".")
        return fail("edited", "This card looks edited" + (f" ({why})" if why else "") + ", so it can't be used.",
                    "Use a photo of your original card, or the e-Aadhaar PDF from myaadhaar.uidai.gov.in. If your card really is unedited, try a clearer photo.")
    if qr:   # the QR code holds UIDAI's own copy of the details: the printed text must agree with it
        if qr.get("name") and f.get("name") and _name_score(qr["name"], f["name"]) < 0.86:
            return fail("qr_mismatch", "The name printed on this card doesn't match the name in its QR code. The card may have been edited.",
                        "Use your original card or the e-Aadhaar PDF from myaadhaar.uidai.gov.in.")
        qd, qy = _dob(qr.get("dob") or ""); pd, py = _dob(f.get("dob") or "")
        if (qd and pd and qd != pd) or (qr.get("yob") and (py or f.get("yob")) and str(qr.get("yob")) != (py or str(f.get("yob")))):
            return fail("qr_mismatch", "The date of birth printed on this card doesn't match its QR code. The card may have been edited.",
                        "Use your original card or the e-Aadhaar PDF from myaadhaar.uidai.gov.in.")
        pr4 = re.sub(r"\D", "", str(f.get("aadhaar_number") or ""))[-4:]
        if qr.get("last4") and pr4 and qr["last4"] != pr4:
            return fail("qr_mismatch", "The Aadhaar number printed on this card doesn't match its QR code. The card may have been edited.",
                        "Use your original card or the e-Aadhaar PDF from myaadhaar.uidai.gov.in.")
        # trust the QR's copy over the photo for anything the photo couldn't read
        f["name"] = f.get("name") or qr.get("name")
        f["dob"] = f.get("dob") or qr.get("dob")
        f["unclear"] = [u for u in (f.get("unclear") or []) if not ((u == "name" and qr.get("name")) or (u == "dob" and (qr.get("dob") or qr.get("yob"))))]

    # 3. reading mistakes
    unclear = [u for u in (f.get("unclear") or []) if u in ("name", "dob", "number")]
    if unclear:
        what = {"name": "your name", "dob": "your date of birth", "number": "the Aadhaar number"}
        lst = [what[u] for u in unclear]
        return fail("unclear", "We couldn't read " + (", ".join(lst[:-1]) + " and " + lst[-1] if len(lst) > 1 else lst[0]) + " clearly on the card.",
                    RETAKE if f.get("source") != "e-Aadhaar PDF" else "Download your e-Aadhaar again from myaadhaar.uidai.gov.in and upload that file.")
    cdob, cyob = _dob(f.get("dob") or "")
    cyob = cyob or (f.get("yob") or "")
    c_age = _age(cdob, cyob)
    if c_age is None or c_age < 0 or c_age > 120 or (cdob and not _real_date(cdob)):
        return fail("unclear", "We couldn't read a proper date of birth on the card.", RETAKE)
    if f.get("name") and not re.fullmatch(r"[A-Za-z .'\-]{2,80}", f["name"].strip()):
        return fail("unclear", "We couldn't read the name on the card properly.", RETAKE)

    # the number, as printed on the card (masked digits stay X)
    card_digits = re.sub(r"[^\dX]", "", str(f.get("aadhaar_number") or "").upper())[:12]
    full = card_digits if re.fullmatch(r"\d{12}", card_digits) else ""
    if full and not aadhaar_valid(full):
        return fail("bad_number", "The Aadhaar number we read from the card isn't a valid Aadhaar number, so a digit was probably misread (or the card is not genuine).", RETAKE)
    if len(card_digits) != 12 or not re.fullmatch(r"\d{4}", card_digits[-4:]):
        return fail("unclear", "We couldn't read the Aadhaar number on the card.", RETAKE)
    shown = " ".join(card_digits[i:i + 4] for i in (0, 4, 8))

    checks = []
    ns = _name_score(typed["name"], f.get("name"))
    checks.append({"field": "name", "typed": typed["name"], "card": f.get("name") or "", "ok": ns >= 0.86, "close": 0.7 <= ns < 0.86,
                   "tip": "" if ns >= 0.86 else "Type your full name in the profile exactly as it is on the card: " + (f.get("name") or "").title()})
    tdob, tyob = _dob(typed["dob"])
    t_age = _age(tdob, tyob)
    if cdob:
        age_ok = t_age is not None and t_age == c_age
    else:   # only the birth year is printed: allow the birthday not having come yet this year
        age_ok = t_age is not None and c_age is not None and c_age - 1 <= t_age <= c_age
    checks.append({"field": "age", "typed": "" if t_age is None else str(t_age), "card": "" if c_age is None else str(c_age), "ok": age_ok,
                   "tip": "" if age_ok else "Check the date of birth in your profile. The card says " + (f.get("dob") or f.get("yob") or "") + "."})

    verified = all(c["ok"] for c in checks)
    if verified:
        person = re.sub(r"[^\w-]", "", person or "me")[:40] or "me"
        _vref(me["uid"]).set({"people": {person: {"aadhaar": {"verified": True, "name": f.get("name") or "", "dob": f.get("dob") or f.get("yob") or "",
                                                              "last4": card_digits[-4:], "source": f.get("source"), "at": _now()}}}}, merge=True)
    bad = [c["field"] for c in checks if not c["ok"]]
    return {"ok": True, "verified": verified, "checks": checks, "number": shown, "source": f.get("source"),
            "qr": bool(qr), "qr_details": ({k: qr.get(k) for k in ("name", "dob", "gender", "last4", "address")} if qr else None), "signed": bool(f.get("signed")),
            "message": "Verified: your name and age match your Aadhaar." if verified else
            ("Your name and age don't match your Aadhaar." if len(bad) == 2 else
             "Your name doesn't match your Aadhaar." if bad == ["name"] else "Your age doesn't match your Aadhaar.")
            + ("" if verified else " Fix it in your profile above, then check again.")}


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


CODE_MS = 2 * 60 * 1000      # an email code works for 2 minutes


def email_start(id_token: str, email: str) -> dict:
    from services.email_sender import send_team_email, EMAIL_RE
    me = _user(id_token)
    email = (email or "").strip().lower()
    if not EMAIL_RE.match(email):
        return {"ok": False, "message": "That email address doesn't look right."}
    # every email is checked with a code from Neutrix (also Google accounts)
    _limit(me["uid"], "email", per_hour=8)
    code = f"{random.SystemRandom().randint(0, 999999):06d}"
    _db().collection("verifyCodes").document(f"{me['uid']}_email").set({
        "email": email, "hash": hashlib.sha256((code + me["uid"]).encode()).hexdigest(), "exp": _now() + CODE_MS, "tries": 0})
    ok, msg = send_team_email(email, f"{code} is your Neutrix verification code",
                              f"Hello,\n\nYour Neutrix Health verification code is:\n\n        {code}\n\n"
                              f"Type it in Neutrix to verify your email. It works for 2 minutes only.\n\n"
                              f"Never share this code with anyone. Neutrix will never ask you for it by phone.\n"
                              f"If you didn't ask for this code, you can ignore this email.")
    if not ok:
        print(f"[verify] email: {msg}")
        return {"ok": False, "message": "Could not send the email. Try again in a moment."}
    return {"ok": True, "expires_in": CODE_MS // 1000, "message": f"We sent a 6-digit code to {email}. It works for 2 minutes."}


def email_check(id_token: str, code: str) -> dict:
    me = _user(id_token)
    ref = _db().collection("verifyCodes").document(f"{me['uid']}_email")
    d = ref.get()
    d = (d.to_dict() if d.exists else {}) or {}
    if not d or d.get("exp", 0) < _now():
        return {"ok": False, "expired": True, "message": "That code has expired (codes work for 2 minutes). Tap Send again for a new one."}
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
