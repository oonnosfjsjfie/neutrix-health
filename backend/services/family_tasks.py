"""
Family task list (optional, switched on with a button by the patient or anyone looking after them): shared jobs like
"buy the Metformin refill" or "take Appa to Friday's check-up", who does it, and a tick when done.

Stored at familyTasks/{shareId}; only the patient (share owner) and the people they share with (shares/{id}/viewers)
can read or change it, checked here with their sign-in. The others get a phone / browser notification when a job is
added or done.
"""
import secrets
import time

from services.push import _db, _viewer_names, send, verify_user

MAX_ITEMS = 60


def _who(db, share_id: str, uid: str):
    """(role, name, share) for this person, or PermissionError."""
    share = db.collection("shares").document(share_id).get()
    if not share.exists:
        raise PermissionError("This family sharing has ended.")
    d = share.to_dict() or {}
    if d.get("owner") == uid:
        return "owner", str(d.get("name") or "Patient")[:40], d
    v = db.collection("shares").document(share_id).collection("viewers").document(uid).get()
    if not v.exists:
        raise PermissionError("Not shared with you any more.")
    return "viewer", str((v.to_dict() or {}).get("name") or "Family")[:40], d


def _notify(db, share_id: str, share: dict, uid: str, title: str, body: str, key: str):
    """Tell everyone else in this family (patient + viewers) except the person who did it."""
    others = [vid for vid, _ in _viewer_names(db, share_id)]
    if share.get("owner"):
        others.append(share["owner"])
    for o in set(others):
        if o != uid:
            try:
                send(db, o, title, body, key, "family.html#tasks" if o == share.get("owner") else "caregiver.html#tasks")
            except Exception as e:
                print(f"[tasks] notify: {e}")


def get(id_token: str, share_id: str) -> dict:
    uid = verify_user(id_token)
    db = _db()
    role, _, _ = _who(db, share_id, uid)
    doc = db.collection("familyTasks").document(share_id).get()
    d = doc.to_dict() if doc.exists else {}
    return {"enabled": bool(d.get("enabled")), "items": d.get("items") or [], "role": role}


def change(id_token: str, share_id: str, body: dict) -> dict:
    uid = verify_user(id_token)
    db = _db()
    role, name, share = _who(db, share_id, uid)
    ref = db.collection("familyTasks").document(share_id)
    doc = ref.get()
    d = doc.to_dict() if doc.exists else {}
    items = list(d.get("items") or [])
    enabled = bool(d.get("enabled"))
    action = str(body.get("action") or "")
    patient = str(share.get("name") or "them")[:40]
    if action in ("enable", "disable"):
        enabled = action == "enable"
    elif action == "add":
        text = str(body.get("text") or "").strip()[:140]
        if not text:
            raise ValueError("Write what needs doing.")
        if len([i for i in items if not i.get("done")]) >= MAX_ITEMS:
            raise ValueError("The list is full. Tick or delete some first.")
        item = {"id": secrets.token_hex(5), "text": text, "who": str(body.get("who") or "").strip()[:40], "due": str(body.get("due") or "")[:10],
                "by": name, "byUid": uid, "at": int(time.time() * 1000), "done": False}
        items.append(item)
        enabled = True
        _notify(db, share_id, share, uid, f"📝 {name} added a task", f"{text}{' · ' + item['who'] if item['who'] else ''} ({patient}'s care)", f"task|{item['id']}|add")
    elif action in ("done", "undo", "delete", "take"):
        tid = str(body.get("id") or "")
        it = next((i for i in items if i.get("id") == tid), None)
        if not it:
            raise ValueError("That task is not there any more.")
        if action == "delete":
            items = [i for i in items if i.get("id") != tid]
        elif action == "take":
            it["who"] = name
        else:
            it["done"] = action == "done"
            it["doneBy"] = name if it["done"] else ""
            it["doneAt"] = int(time.time() * 1000) if it["done"] else 0
            if it["done"]:
                _notify(db, share_id, share, uid, f"✅ {name} did a task", f"{it.get('text', '')} ({patient}'s care)", f"task|{tid}|done")
    else:
        raise ValueError("Unknown action.")
    # done tasks older than 30 days drop off
    cutoff = (time.time() - 30 * 86400) * 1000
    items = [i for i in items if not (i.get("done") and (i.get("doneAt") or 0) < cutoff)][-(MAX_ITEMS * 2):]
    ref.set({"enabled": enabled, "items": items, "owner": share.get("owner", ""), "updatedAt": int(time.time() * 1000)})
    return {"enabled": enabled, "items": items, "role": role}
