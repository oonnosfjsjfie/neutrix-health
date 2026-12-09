"""
Phone push notifications for family sharing (Firebase Cloud Messaging), so they arrive even when the app is closed.

- Each phone app saves its push token at pushTokens/{uid} (only the owner can write it; see firestore.rules).
- nudge:  a family member sent the patient a reminder  -> the patient's phones.
- joined: someone used an invite code                  -> the patient's phones.
- alerts: the patient's phone saw a new red flag        -> every viewer's phones.
- distress: the patient pressed the Distress button -> every viewer's phones, with the live map link.
- sweep:  run every 30 minutes (GitHub Actions): doses past their time and still not ticked -> viewers' phones,
          and weather / air alerts for the person's own town (services/env_push.py).
Every message is sent once (what was sent is kept at pushState/{shareId}).
Needs FIREBASE_SERVICE_ACCOUNT on the server (the same key the admin tools use).
"""
import hashlib
import time
from datetime import datetime, timedelta, timezone

from services import admin_tools

IST = timezone(timedelta(hours=5, minutes=30))
SLOT_END = {"morning": 12, "afternoon": 16, "evening": 21}
SLOT_NAME = {"morning": "morning", "afternoon": "afternoon", "evening": "evening", "night": "night"}
_last_sweep = 0.0
_last_nudge: dict = {}


def configured() -> bool:
    return status()["configured"]


def status() -> dict:
    """Whether phone push can send, and if not, why (never shows the key itself)."""
    import os
    raw = os.getenv("FIREBASE_SERVICE_ACCOUNT", "").strip()
    if not raw:
        return {"configured": False, "reason": "FIREBASE_SERVICE_ACCOUNT is empty or missing on the server."}
    if "firebaseConfig" in raw or "measurementId" in raw or ("apiKey" in raw and "private_key" not in raw):
        return {"configured": False, "reason": "FIREBASE_SERVICE_ACCOUNT has the website config, not the service account key. "
                "Use Project settings -> Service accounts -> Generate new private key, and paste that downloaded .json file."}
    if "private_key" not in raw or "client_email" not in raw:
        return {"configured": False, "reason": "FIREBASE_SERVICE_ACCOUNT is not a full service account key (paste the whole downloaded .json file)."}
    try:
        admin_tools._init()
        return {"configured": True}
    except Exception as e:
        # never echo the value (or any part of it) back
        # step by step, so the reason is clear (messages that could hold the key are not shown)
        import json as _j
        m0 = str(e)
        steps = {"init": type(e).__name__ + ": " + ("(hidden)" if any(x in m0 for x in ("{", "KEY", "private", raw[:30])) else m0[:200])}
        try:
            v = _j.loads(raw); steps["parsed"] = type(v).__name__
            v = admin_tools.fix_key(v); steps["after_fix"] = type(v).__name__
            if isinstance(v, dict):
                steps["keys"] = sorted(v.keys())
                from firebase_admin import credentials
                try:
                    credentials.Certificate(v); steps["certificate"] = "ok"
                except Exception as e2:
                    m = str(e2)
                    steps["certificate"] = type(e2).__name__ + ": " + ("(hidden)" if "PRIVATE KEY" in m or len(m) > 400 else m[:300])
        except Exception as e3:
            steps["error"] = type(e3).__name__
        why = admin_tools.key_problem(raw) or ("The key could not be read (" + type(e).__name__ + ").")
        return {"configured": False, "reason": why, "steps": steps}


def _db():
    from firebase_admin import firestore
    return firestore.client(app=admin_tools._init())


def verify_user(id_token: str) -> str:
    """The signed-in person's uid (from their Firebase ID token)."""
    if not id_token:
        raise PermissionError("Please sign in again.")
    from google.oauth2 import id_token as google_id_token
    from google.auth.transport import requests as google_requests
    try:
        d = google_id_token.verify_firebase_token(id_token, google_requests.Request(), audience=admin_tools.firebase_project_id())
    except Exception as e:
        print(f"[push] token check failed: {e}")
        raise PermissionError("Your sign-in has expired. Please sign in again.")
    uid = (d or {}).get("user_id") or (d or {}).get("sub")
    if not uid:
        raise PermissionError("Please sign in again.")
    return uid


VERIFY_FROM = 1796194800  # 2026-12-02 07:00 UTC: email + password accounts made after this must confirm their email


def web_token(id_token: str) -> str:
    """The Flutter app's pages (family sharing, live map) sign in to Firebase as the same person: a short-lived
    custom token for the uid in the app's own ID token. Unconfirmed new email accounts get none."""
    if not id_token:
        raise PermissionError("Please sign in again.")
    from google.oauth2 import id_token as google_id_token
    from google.auth.transport import requests as google_requests
    try:
        d = google_id_token.verify_firebase_token(id_token, google_requests.Request(), audience=admin_tools.firebase_project_id())
    except Exception as e:
        print(f"[auth] token check failed: {e}")
        raise PermissionError("Your sign-in has expired. Please sign in again.")
    uid = (d or {}).get("user_id") or (d or {}).get("sub")
    if not uid:
        raise PermissionError("Please sign in again.")
    provider = ((d or {}).get("firebase") or {}).get("sign_in_provider", "")
    if provider == "password" and not d.get("email_verified"):
        from firebase_admin import auth
        user = auth.get_user(uid, app=admin_tools._init())
        made = (user.user_metadata.creation_timestamp or 0) / 1000
        if made >= VERIFY_FROM:
            raise PermissionError("Please confirm your email first.")
    from firebase_admin import auth
    t = auth.create_custom_token(uid, app=admin_tools._init())
    return t.decode("utf-8") if isinstance(t, bytes) else str(t)


def _tokens(db, uid: str) -> list:
    snap = db.collection("pushTokens").document(uid).get()
    t = (snap.to_dict() or {}).get("tokens") if snap.exists else None
    return [x for x in (t or []) if isinstance(x, str) and x][:10]


def inbox_add(db, uid: str, title: str, body: str, key: str, page: str = "") -> None:
    """In-app notification centre (the bell): kept for the person at bell/{uid}/items (server only), read through /api/inbox, so it
    shows up on every device they sign in to, even one with notifications switched off or the app closed."""
    if not uid:
        return
    try:
        db.collection("bell").document(uid).collection("items").document(hashlib.sha1(key.encode()).hexdigest()[:24]).set(
            {"title": title[:140], "body": body[:400], "page": page[:120], "key": key[:200], "at": int(time.time() * 1000)})
    except Exception as e:
        print(f"[inbox] {e}")


def inbox_list(db, uid: str, since: int = 0) -> list:
    """Newest first, the last 30 days (older ones are deleted as we go)."""
    cutoff = int(time.time() * 1000) - 30 * 86400000
    out = []
    docs = list(db.collection("bell").document(uid).collection("items").limit(200).stream())
    docs.sort(key=lambda d: (d.to_dict() or {}).get("at", 0), reverse=True)
    for d in docs[:60]:
        x = d.to_dict() or {}
        if x.get("at", 0) < cutoff:
            try:
                d.reference.delete()
            except Exception:
                pass
            continue
        if x.get("at", 0) > since:
            out.append({"id": d.id, **{k: x.get(k) for k in ("title", "body", "page", "at")}})
    return out


def send(db, uid: str, title: str, body: str, key: str, page: str = "family.html", alarm: bool = False) -> int:
    """Sends to all of this person's phones; forgets tokens that no longer work. Returns how many got it."""
    from firebase_admin import messaging
    if not alarm:          # Distress has its own in-app alarm; everything else also goes to the in-app bell
        inbox_add(db, uid, title, body, key, page)
    tokens = _tokens(db, uid)
    if not tokens:
        return 0
    msg = messaging.MulticastMessage(
        tokens=tokens,
        notification=messaging.Notification(title=title[:120], body=body[:300]),
        data={"key": key[:200], "page": page, "title": title[:120], "body": body[:300], "kind": "distress" if alarm else ""},
        android=messaging.AndroidConfig(
            priority="high",
            notification=(messaging.AndroidNotification(channel_id="distress", tag=hashlib.sha1(key.encode()).hexdigest()[:20], sound="distress",
                                                        priority="max", visibility="public", default_vibrate_timings=False,
                                                        vibrate_timings_millis=[0, 800, 300, 800, 300, 800])
                          if alarm else
                          messaging.AndroidNotification(channel_id="family", tag=hashlib.sha1(key.encode()).hexdigest()[:20], sound="default")),
        ),
        # browsers (nx-webpush.js): the website's service worker shows it from the data above
        webpush=messaging.WebpushConfig(headers={"Urgency": "high", "TTL": "14400" if alarm else "43200"}),
    )
    res = messaging.send_each_for_multicast(msg, app=admin_tools._init())
    bad = [tokens[i] for i, r in enumerate(res.responses)
           if not r.success and r.exception and type(r.exception).__name__ in ("UnregisteredError", "SenderIdMismatchError", "InvalidArgumentError")]
    if bad:
        from firebase_admin import firestore
        db.collection("pushTokens").document(uid).set({"tokens": firestore.ArrayRemove(bad)}, merge=True)
    return res.success_count


def _once(db, share_id: str, key: str) -> bool:
    """True the first time this message is seen for this share (then remembered)."""
    from google.cloud import firestore as gfs
    ref = db.collection("pushState").document(share_id)
    h = hashlib.sha1(key.encode()).hexdigest()[:16]

    @gfs.transactional
    def tx(t):
        snap = ref.get(transaction=t)
        sent = (snap.to_dict() or {}).get("sent", {}) if snap.exists else {}
        if h in sent:
            return False
        # keep it small: only the last 3 days
        cutoff = time.time() - 3 * 86400
        sent = {k: v for k, v in sent.items() if isinstance(v, (int, float)) and v > cutoff}
        sent[h] = time.time()
        t.set(ref, {"sent": sent})
        return True

    return tx(db.transaction())


def _viewer_names(db, share_id: str):
    return [(d.id, (d.to_dict() or {}).get("name", "")) for d in db.collection("shares").document(share_id).collection("viewers").stream()]


def nudge(id_token: str, share_id: str) -> dict:
    uid = verify_user(id_token)
    db = _db()
    v = db.collection("shares").document(share_id).collection("viewers").document(uid).get()
    if not v.exists:
        raise PermissionError("Not shared with you any more.")
    if time.time() - _last_nudge.get(uid, 0) < 20:
        return {"sent": 0, "note": "wait a moment"}
    _last_nudge[uid] = time.time()
    vd = v.to_dict() or {}
    share = db.collection("shares").document(share_id).get().to_dict() or {}
    text = str((vd.get("nudge") or {}).get("text") or "Thinking of you")[:160]
    name = str(vd.get("name") or "Your family")[:60]
    n = send(db, share.get("owner", ""), f"💌 {name} sent you a reminder", text, f"nudge|{uid}|{int(time.time())}", "schedule.html")
    return {"sent": n}


def joined(id_token: str, share_id: str) -> dict:
    uid = verify_user(id_token)
    db = _db()
    v = db.collection("shares").document(share_id).collection("viewers").document(uid).get()
    if not v.exists:
        raise PermissionError("Not on the list.")
    share = db.collection("shares").document(share_id).get().to_dict() or {}
    if not _once(db, share_id, f"joined|{uid}"):
        return {"sent": 0}
    name = str((v.to_dict() or {}).get("name") or "A family member")[:60]
    return {"sent": send(db, share.get("owner", ""), f"👀 {name} can now see your medicines", "You can stop it for them any time in Family Sharing.", f"joined|{uid}")}


def alerts(id_token: str, share_id: str) -> dict:
    """The patient's phone: tell every viewer about red flags not sent before."""
    uid = verify_user(id_token)
    db = _db()
    share = db.collection("shares").document(share_id).get().to_dict() or {}
    if share.get("owner") != uid:
        raise PermissionError("Not your sharing.")
    who = str(share.get("name") or "Your family member")[:40]
    sent = 0
    for a in (share.get("alerts") or [])[:5]:
        if not _once(db, share_id, f"alert|{a}"):
            continue
        for vid, _ in _viewer_names(db, share_id):
            sent += send(db, vid, f"⚠️ {who}: needs attention", str(a), f"alert|{share_id}|{a}", "caregiver.html")
    return {"sent": sent}


def distress(id_token: str, share_id: str) -> dict:
    """The patient pressed the Distress button: every viewer gets the live map link (once per Distress)."""
    uid = verify_user(id_token)
    db = _db()
    share = db.collection("shares").document(share_id).get().to_dict() or {}
    if share.get("owner") != uid:
        raise PermissionError("Not your sharing.")
    dz = share.get("distress") or {}
    did = str(dz.get("id") or "")
    if not did or not did.isalnum() or len(did) != 24:
        return {"sent": 0}
    live = db.collection("distress").document(did).get().to_dict() or {}
    if live.get("owner") != uid or not live.get("active"):
        return {"sent": 0}
    if not _once(db, share_id, f"distress|{did}"):
        return {"sent": 0}
    who = str(share.get("name") or "Your family member")[:40]
    page = f"distress.html?id={did}"
    sent = 0
    for vid, _ in _viewer_names(db, share_id):
        sent += send(db, vid, f"🆘 {who} pressed the Distress button", "Tap to see where they are right now (live map).", f"distress|{did}", page, alarm=True)
    return {"sent": sent}


def distress_to(id_token: str, dz: str, to: list) -> dict:
    """The patient sent their Distress to Neutrix users by email: ring their phones. Only people who really got an
    in-app alert for this Distress from this person (inbox/{uid}/items) are rung, once each."""
    uid = verify_user(id_token)
    db = _db()
    did = "".join(c for c in str(dz) if c.isalnum())[:24]
    live = db.collection("distress").document(did).get().to_dict() or {}
    if len(did) != 24 or live.get("owner") != uid or not live.get("active"):
        raise PermissionError("This Distress is not on.")
    who = str(live.get("name") or "Someone")[:40]
    sent = 0
    for t in [str(x) for x in (to or [])][:10]:
        t = "".join(c for c in t if c.isalnum())[:128]
        if not t:
            continue
        got = list(db.collection("inbox").document(t).collection("items").where("dz", "==", did).where("from", "==", uid).limit(1).stream())
        if not got or not _once(db, "dz_" + did, f"to|{t}"):
            continue
        sent += send(db, t, f"🆘 {who} pressed the Distress button", "Tap to see where they are right now (live map).",
                     f"distress|{did}|{t}", f"distress.html?id={did}", alarm=True)
    return {"sent": sent}


def sweep() -> dict:
    """Every 30 minutes: doses past their time and still not ticked -> family. At most every 10 minutes."""
    global _last_sweep
    if time.time() - _last_sweep < 600:
        return {"skipped": True}
    _last_sweep = time.time()
    db = _db()
    now = datetime.now(IST)
    today = now.strftime("%Y-%m-%d")
    sent = 0
    for doc in db.collection("shares").stream():
        d = doc.to_dict() or {}
        if d.get("v") != 2 or d.get("day") != today:
            continue
        late = [p for p in (d.get("pending") or []) if isinstance(p, dict) and now.hour >= SLOT_END.get(p.get("s"), 99)]
        if not late:
            continue
        viewers = _viewer_names(db, doc.id)
        if not viewers:
            continue
        who = str(d.get("name") or "Your family member")[:40]
        by_slot = {}
        for p in late:
            by_slot.setdefault(p.get("s"), []).append(str(p.get("m") or ""))
        for slot, meds in by_slot.items():
            if not _once(db, doc.id, f"late|{today}|{slot}"):
                continue
            body = f"{who} hasn't ticked the {SLOT_NAME.get(slot, slot)} medicines yet: {', '.join(meds[:3])}{' +' + str(len(meds) - 3) if len(meds) > 3 else ''}. A gentle call can help."
            for vid, _ in viewers:
                sent += send(db, vid, f"⏰ {who}: dose not taken", body, f"late|{doc.id}|{today}|{slot}", "caregiver.html")
    out = {"sent": sent}
    try:
        from services import env_push
        out.update(env_push.sweep())
    except Exception as e:
        print(f"[env] sweep failed: {e}")
        out["env_error"] = str(e)[:120]
    try:
        from services import weekly_push
        out.update(weekly_push.sweep())
    except Exception as e:
        print(f"[weekly] sweep failed: {e}")
        out["weekly_error"] = str(e)[:120]
    return out
