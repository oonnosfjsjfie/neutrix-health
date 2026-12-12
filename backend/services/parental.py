"""
Parental controls for under-18 accounts.
A child (their own patient profile says they are under 18) makes a 6-digit link code; a parent types it in Parental
controls and becomes that child's parent in Neutrix. Both become each other's trusted people (so the parent gets the
child's Distress alerts). The parent then decides:
  full      – the child can use the whole of Neutrix (True) or only the kids' set of pages (False)
  monitor   – the parent sees the child's activity: medicines taken today, latest readings, symptoms, last seen
  features  – switches for Emma (AI chat), Ask Doctor messages, uploading reports, food checker, refills/ordering,
              sharing & trusted people, 3D body
Only the server reads and writes (checked with the person's sign-in).
  parental/{childUid}: { parent, parentName, parentEmail, childName, controls, activity, at }
  parentalCodes/{code}: { child, name, exp }
  parentalKids/{parentUid}: { kids: { childUid: { name, at } } }
"""
import random
import time

from services.push import _db, send
from services.trusted import _user, _clean_name

DEFAULT = {"full": False, "monitor": True,
           "features": {"emma": True, "doctor": True, "upload": False, "food": True, "refills": False, "sharing": False, "body3d": True}}
FEATURES = set(DEFAULT["features"].keys())


def _now():
    return int(time.time() * 1000)


def _controls(c: dict) -> dict:
    c = c or {}
    f = {k: bool((c.get("features") or {}).get(k, DEFAULT["features"][k])) for k in FEATURES}
    return {"full": bool(c.get("full", DEFAULT["full"])), "monitor": bool(c.get("monitor", DEFAULT["monitor"])), "features": f}


_tok = {}      # token → (uid, time): checking a sign-in costs a call, so remember it for 10 minutes
_ctl = {}      # uid → (parental doc, time): the parent's choices, refreshed every 60 seconds


def blocked(id_token: str, feature: str):
    """The parent's name when this signed-in child may not use `feature` (else None)."""
    import hashlib
    now = time.time()
    k = hashlib.sha1(id_token.encode()).hexdigest()
    hit = _tok.get(k)
    if hit and now - hit[1] < 600:
        uid = hit[0]
    else:
        uid = _user(id_token)["uid"]
        _tok[k] = (uid, now)
        if len(_tok) > 5000:
            _tok.clear()
    c = _ctl.get(uid)
    if not c or now - c[1] > 60:
        d = _db().collection("parental").document(uid).get()
        c = ((d.to_dict() if d.exists else {}) or {}, now)
        _ctl[uid] = c
    p = c[0]
    if not p.get("parent"):
        # under 18 with no parent yet: every AI feature waits for a parent
        return UNLINKED if _is_minor(p) else None
    ctl = _controls(p.get("controls"))
    if feature == "kids" or ctl["full"] or ctl["features"].get(feature):
        return None
    return p.get("parentName") or "Your parent"


UNLINKED = "__unlinked__"


def _age(dob: str):
    try:
        import datetime
        d = datetime.date.fromisoformat(str(dob)[:10])
        t = datetime.date.today()
        return t.year - d.year - ((t.month, t.day) < (d.month, d.day))
    except Exception:
        return None


def _is_minor(p: dict) -> bool:
    """Marked under 18 on this account (stays until they turn 18 by the first birth date given, or a parent links and later removes it)."""
    if not p.get("minor"):
        return False
    a = _age(p.get("minorDob"))
    return a is None or a < 18


def act(id_token: str, body: dict) -> dict:
    me = _user(id_token)
    db = _db()
    uid = me["uid"]
    name = _clean_name(body.get("name"), me["email"])
    action = str(body.get("action") or "status")
    mine = db.collection("parental").document(uid)

    # ---------- child side ----------
    if action == "minor":      # the app found this account's own birth date says under 18
        d = mine.get()
        d = (d.to_dict() if d.exists else {}) or {}
        a = _age(body.get("dob"))
        if a is not None and 0 <= a < 18 and not d.get("minor"):
            mine.set({"minor": True, "minorDob": str(body.get("dob"))[:10], "minorSince": _now(), "childName": name}, merge=True)
        action = "status"

    if action == "status":
        d = mine.get()
        d = (d.to_dict() if d.exists else {}) or {}
        if not d.get("parent"):
            return {"linked": False, "minor": _is_minor(d)}
        return {"linked": True, "minor": _is_minor(d), "parentName": d.get("parentName") or "", "parentUid": d.get("parent"),
                "controls": _controls(d.get("controls"))}

    if action == "code":
        if mine.get().to_dict() and (mine.get().to_dict() or {}).get("parent"):
            raise ValueError("You are already linked to a parent.")
        for old in db.collection("parentalCodes").where("child", "==", uid).stream():
            old.reference.delete()
        code = f"{random.randint(0, 999999):06d}"
        db.collection("parentalCodes").document(code).set({"child": uid, "name": name, "email": me["email"], "exp": _now() + 24 * 3600 * 1000})
        return {"code": code, "exp": _now() + 24 * 3600 * 1000}

    if action == "ping":       # the child's app reports what the parent may see (only when monitoring is on)
        d = mine.get()
        d = (d.to_dict() if d.exists else {}) or {}
        if not d.get("parent"):
            return {"saved": False}
        a = body.get("activity") or {}
        if a.get("tried"):     # tried to open something switched off (or removed the lock): the parent always sees this
            tries = ([{"what": str(a.get("tried"))[:60], "at": _now()}] + list(d.get("attempts") or []))[:8]
            mine.set({"attempts": tries}, merge=True)
            if "lock removed" in str(a.get("tried")):
                try:
                    send(db, d["parent"], f"⚠️ {d.get('childName') or 'Your child'} tried to get around parental controls",
                         f"They tried to open {str(a.get('tried'))[:40]}. It stayed locked.", f"tamper|{uid}|{_now() // 600000}", "parent.html")
                except Exception as e:
                    print(f"[parental] notify: {e}")
            if not a.get("page") or len(a) <= 2:
                return {"saved": True}
        if not _controls(d.get("controls"))["monitor"]:
            return {"saved": False}
        clean = {"at": _now(), "page": str(a.get("page") or "")[:40],
                 "doses": {k: int(a.get("doses", {}).get(k) or 0) for k in ("taken", "due")} if isinstance(a.get("doses"), dict) else {},
                 "reading": {k: str(v)[:20] for k, v in (a.get("reading") or {}).items() if k in ("bp", "sugar", "pulse", "spo2", "temp", "weight", "at")},
                 "symptoms": [str(s)[:60] for s in (a.get("symptoms") or [])][:6],
                 "issue": str(a.get("issue") or "")[:80], "streak": int(a.get("streak") or 0)}
        mine.set({"activity": clean, "childName": name}, merge=True)
        return {"saved": True}

    # ---------- parent side ----------
    if action == "link":
        code = "".join(ch for ch in str(body.get("code") or "") if ch.isdigit())[:6]
        ref = db.collection("parentalCodes").document(code)
        c = ref.get()
        c = (c.to_dict() if c.exists else None)
        if not c or c.get("exp", 0) < _now():
            raise ValueError("That code is wrong or has expired. Ask your child to make a new one.")
        child = c["child"]
        if child == uid:
            raise ValueError("That's your own code.")
        child_name = _clean_name(c.get("name"), c.get("email") or "")
        now = _now()
        batch = db.batch()
        batch.set(db.collection("parental").document(child), {"parent": uid, "parentName": name, "parentEmail": me["email"], "childName": child_name,
                                                             "controls": DEFAULT, "at": now}, merge=True)
        batch.set(db.collection("parentalKids").document(uid), {"kids": {child: {"name": child_name, "at": now}}}, merge=True)
        # trusted both ways, so Distress reaches the parent
        batch.set(db.collection("trusted").document(uid), {"name": name, "email": me["email"], "people": {child: {"name": child_name, "email": c.get("email") or "", "status": "accepted", "at": now}}}, merge=True)
        batch.set(db.collection("trusted").document(child), {"people": {uid: {"name": name, "email": me["email"], "status": "accepted", "at": now}}}, merge=True)
        batch.delete(ref)
        batch.commit()
        try:
            send(db, child, f"👨‍👩‍👧 {name} is now your parent in Neutrix", "They can help keep your health safe. Your Distress alerts reach them too.", f"parent|{uid}", "parent.html")
        except Exception as e:
            print(f"[parental] notify: {e}")
        return {"ok": True, "child": child, "childName": child_name}

    if action == "kids":
        d = db.collection("parentalKids").document(uid).get()
        kids = ((d.to_dict() if d.exists else {}) or {}).get("kids") or {}
        out = []
        for cid, k in kids.items():
            p = db.collection("parental").document(cid).get()
            p = (p.to_dict() if p.exists else {}) or {}
            if p.get("parent") != uid:
                continue
            ctl = _controls(p.get("controls"))
            out.append({"uid": cid, "name": p.get("childName") or k.get("name") or "", "controls": ctl,
                        "activity": (p.get("activity") or None) if ctl["monitor"] else None, "since": p.get("at"),
                        "attempts": p.get("attempts") or []})
        return {"kids": out}

    child = str(body.get("child") or "")
    ref = db.collection("parental").document(child or "-")
    p = ref.get()
    p = (p.to_dict() if p.exists else {}) or {}
    if action == "unlink" and child == "" and p == {}:
        raise ValueError("Who?")
    if p.get("parent") != uid:
        raise PermissionError("Only the parent can change this.")
    if action == "set":
        ctl = _controls({**_controls(p.get("controls")), **(body.get("controls") or {}),
                         "features": {**_controls(p.get("controls"))["features"], **((body.get("controls") or {}).get("features") or {})}})
        ref.set({"controls": ctl, **({} if ctl["monitor"] else {"activity": None})}, merge=True)
        _ctl.pop(child, None)
        try:
            send(db, child, "👨‍👩‍👧 Your parent changed your Neutrix settings", "Open Neutrix to see what changed.", f"parentset|{_now() // 60000}", "parent.html")
        except Exception as e:
            print(f"[parental] notify: {e}")
        return {"controls": ctl}
    if action == "unlink":
        from google.cloud.firestore_v1 import DELETE_FIELD
        ref.delete()
        db.collection("parentalKids").document(uid).set({"kids": {child: DELETE_FIELD}}, merge=True)
        try:
            send(db, child, "👨‍👩‍👧 Parental controls were turned off", "You can use Neutrix fully now.", f"parentoff|{_now()}", "index.html")
        except Exception as e:
            print(f"[parental] notify: {e}")
        return {"ok": True}
    raise ValueError("Unknown action.")
