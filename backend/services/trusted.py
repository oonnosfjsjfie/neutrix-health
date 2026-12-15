"""
Trusted people: like adding a friend. Type someone's email (their Neutrix account), they get a request and accept it,
then each sees the other with the name from their own patient profile. Friends or family, anyone you trust.
Used by Distress: "Send to trusted people" sends the same in-app alarm as typing their email.

Stored at trusted/{uid}: { people: { otherUid: { name, email, status: sent | incoming | accepted, at, offers } }, name, email }.

Being trusted does NOT let anyone see your health. Each person has a "Share my health with them" switch (off by default).
Turning it on makes a one-time family-sharing code for that medical issue on the sharer's phone; the server hands it
to that person only ("offers" under the sharer in THEIR doc), and their Neutrix uses it by itself, exactly as if they
had typed the code in "Looking after". Turning it off removes them from that issue's viewers.
Only the server reads and writes it (checked with the person's sign-in); both sides are changed together.
"""
import time

from services import admin_tools
from services.push import _db, send

MAX = 30


def _user(id_token: str) -> dict:
    """uid + email from the Firebase sign-in."""
    if not id_token:
        raise PermissionError("Please sign in again.")
    from google.oauth2 import id_token as google_id_token
    from google.auth.transport import requests as google_requests
    try:
        d = google_id_token.verify_firebase_token(id_token, google_requests.Request(), audience=admin_tools.firebase_project_id())
    except Exception:
        raise PermissionError("Your sign-in has expired. Please sign in again.")
    uid = d.get("user_id") or d.get("sub")
    if not uid:
        raise PermissionError("Please sign in again.")
    return {"uid": uid, "email": str(d.get("email") or "").lower(), "email_verified": bool(d.get("email_verified"))}


def _clean_name(n, email: str) -> str:
    n = str(n or "").strip()[:60]
    return n if n and n.lower() not in ("not provided", "someone") else (email.split("@")[0] if email else "Neutrix user")


def _docs(db, a: str, b: str):
    ra, rb = db.collection("trusted").document(a), db.collection("trusted").document(b)
    da, dbb = ra.get(), rb.get()
    return ra, rb, (da.to_dict() if da.exists else {}) or {}, (dbb.to_dict() if dbb.exists else {}) or {}


def _out(d: dict) -> dict:
    people = d.get("people") or {}
    rows = []
    for k, v in people.items():
        r = {"uid": k, **{x: v.get(x) for x in ("name", "email", "status", "at")}}
        offers = v.get("offers") or {}
        if offers and v.get("status") == "accepted":
            r["offers"] = [{"code": c, "issue": str((o or {}).get("issue") or "")[:80]} for c, o in offers.items()][:10]
        rows.append(r)
    rows.sort(key=lambda r: ({"incoming": 0, "accepted": 1, "sent": 2}.get(r.get("status"), 3), str(r.get("name") or "").lower()))
    return {"people": rows}


def act(id_token: str, body: dict) -> dict:
    me = _user(id_token)
    db = _db()
    uid = me["uid"]
    my_name = _clean_name(body.get("name"), me["email"])
    action = str(body.get("action") or "list")
    mine_ref = db.collection("trusted").document(uid)
    snap = mine_ref.get()
    mine = (snap.to_dict() if snap.exists else {}) or {}

    if action == "list":
        # keep my name (from my profile) up to date for the people who have me
        if my_name and (mine.get("name") != my_name or mine.get("email") != me["email"]):
            mine_ref.set({"name": my_name, "email": me["email"]}, merge=True)
            for other in (mine.get("people") or {}):
                try:
                    db.collection("trusted").document(other).set({"people": {uid: {"name": my_name}}}, merge=True)
                except Exception as e:
                    print(f"[trusted] rename: {e}")
        return _out(mine)

    if action == "request":
        email = str(body.get("email") or "").strip().lower()
        if "@" not in email:
            raise ValueError("Type their email.")
        if email == me["email"]:
            raise ValueError("That's your own email.")
        u = db.collection("userByEmail").document(email).get()
        other = u.to_dict().get("uid") if u.exists else None
        if not other or other == uid:
            raise ValueError("No Neutrix account with that email yet. Ask them to sign in to Neutrix once, then try again.")
        if len(mine.get("people") or {}) >= MAX:
            raise ValueError(f"You can have up to {MAX} trusted people.")
        ra, rb, da, dbb = _docs(db, uid, other)
        theirs_me = (dbb.get("people") or {}).get(uid) or {}
        mine_them = (da.get("people") or {}).get(other) or {}
        their_name = _clean_name(dbb.get("name") or (u.to_dict() or {}).get("name"), email)
        now = int(time.time() * 1000)
        if mine_them.get("status") == "accepted":
            return _out(da)
        if mine_them.get("status") == "incoming":       # they asked me already: this accepts it
            body = {**body, "action": "accept", "uid": other}
            return act(id_token, body)
        batch = db.batch()
        batch.set(ra, {"name": my_name, "email": me["email"], "people": {other: {"name": their_name, "email": email, "status": "sent", "at": now}}}, merge=True)
        batch.set(rb, {"people": {uid: {"name": my_name, "email": me["email"], "status": "incoming", "at": now}}}, merge=True)
        batch.commit()
        if theirs_me.get("status") != "incoming":
            try:
                send(db, other, f"🤝 {my_name} wants to add you as a trusted person",
                     "Open the menu under your picture → Trusted people to accept. Then you can send each other Distress alerts in one tap.", f"trusted|{uid}", "trusted.html")
            except Exception as e:
                print(f"[trusted] notify: {e}")
        return _out(mine_ref.get().to_dict() or {})

    other = str(body.get("uid") or "")
    if not other:
        raise ValueError("Who?")
    ra, rb, da, dbb = _docs(db, uid, other)
    mine_them = (da.get("people") or {}).get(other)
    if not mine_them:
        raise ValueError("They are not in your list any more.")
    from google.cloud.firestore_v1 import DELETE_FIELD
    if action == "accept":
        if mine_them.get("status") != "incoming":
            raise ValueError("There is no request from them to accept.")
        now = int(time.time() * 1000)
        batch = db.batch()
        batch.set(ra, {"name": my_name, "email": me["email"], "people": {other: {"status": "accepted", "at": now}}}, merge=True)
        batch.set(rb, {"people": {uid: {"name": my_name, "email": me["email"], "status": "accepted", "at": now}}}, merge=True)
        batch.commit()
        try:
            send(db, other, f"🤝 {my_name} accepted", "You are now each other's trusted people in Neutrix.", f"trusted|{uid}|ok", "trusted.html")
        except Exception as e:
            print(f"[trusted] notify: {e}")
    elif action in ("offer", "unoffer"):
        # share / stop sharing my health (one medical issue) with them: the code goes into THEIR doc, under me
        if mine_them.get("status") != "accepted":
            raise ValueError("They need to accept you first.")
        code = "".join(ch for ch in str(body.get("code") or "") if ch.isalnum())[:12]
        if len(code) != 10:
            raise ValueError("Bad sharing code.")
        if action == "offer":
            issue = str(body.get("issue") or "")[:80]
            rb.set({"people": {uid: {"offers": {code: {"issue": issue, "at": int(time.time() * 1000)}}}}}, merge=True)
            try:
                send(db, other, f"🩺 {my_name} shared their health with you",
                     (f"{issue}. " if issue else "") + "Open Neutrix → Looking after to see how they're doing.", f"trusted|{uid}|share|{code}", "caregiver.html")
            except Exception as e:
                print(f"[trusted] notify: {e}")
        elif rb.get().exists:
            rb.update({f"people.{uid}.offers.{code}": DELETE_FIELD})
    elif action == "took":
        # I (the receiver) used, or could not use, a code they offered: clear it from my list
        code = "".join(ch for ch in str(body.get("code") or "") if ch.isalnum())[:12]
        if code:
            ra.update({f"people.{other}.offers.{code}": DELETE_FIELD})
    elif action in ("decline", "remove", "cancel"):
        batch = db.batch()
        batch.update(ra, {f"people.{other}": DELETE_FIELD})
        if rb.get().exists:
            batch.update(rb, {f"people.{uid}": DELETE_FIELD})
        batch.commit()
    else:
        raise ValueError("Unknown action.")
    return _out(mine_ref.get().to_dict() or {})
