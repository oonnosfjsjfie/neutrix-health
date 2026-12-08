"""
Weekly family summary: every Sunday evening (6-8 PM India time) each family member who looks after someone gets
one message: doses taken this week, the days with missed doses, the Healing Score, medicines running out and
anything that needed attention. Built from what the patient's app already shares (shares/{id}); nothing new is
collected. Sent once per week per person (pushState). Called from push.sweep() every 30 minutes.
"""
from datetime import datetime, timedelta

from services.push import IST, _db, _once, _viewer_names, send

DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def _day_name(key: str) -> str:
    try:
        return DAYS[datetime.strptime(key, "%Y-%m-%d").weekday()]
    except Exception:
        return key


def summary_text(d: dict, now: datetime) -> str:
    who = str(d.get("name") or "They")[:40]
    parts = []
    today = now.strftime("%Y-%m-%d")
    # the 6 finished days (today's evening doses may still be to come)
    week = [w for w in (d.get("week") or []) if isinstance(w, dict) and str(w.get("d", "")) < today]
    due = sum(int(w.get("due") or 0) for w in week)
    taken = sum(int(w.get("taken") or 0) for w in week)
    last = str(d.get("day") or "")
    try:
        gap = (now.date() - datetime.strptime(last, "%Y-%m-%d").date()).days
    except Exception:
        gap = 99
    if gap >= 3:
        parts.append(f"{who} hasn't opened Neutrix for {gap} days, so this week's doses aren't known. A call may help.")
    elif due:
        pct = round(100 * taken / due)
        missed = [_day_name(w.get("d", "")) for w in week if int(w.get("due") or 0) > int(w.get("taken") or 0)]
        line = f"{taken} of {due} doses taken ({pct}%)."
        if missed and pct < 100:
            line += f" Missed some on {', '.join(missed[:4])}{' and more' if len(missed) > 4 else ''}."
        elif pct == 100:
            line += " Every dose, well done!"
        parts.append(line)
    heal = [h for h in (d.get("healWeek") or []) if isinstance(h, (int, float)) and h >= 0]
    if heal:
        parts.append(f"Healing Score about {round(sum(heal) / len(heal))}/100 ({len(heal)} check-in{'s' if len(heal) > 1 else ''}).")
    low = [str(x) for x in (d.get("low") or [])][:3]
    if low:
        parts.append(f"Running out soon: {', '.join(low)}.")
    alerts = [str(x) for x in (d.get("alerts") or [])][:2]
    if alerts:
        parts.append(f"Needs attention: {'; '.join(a[:80] for a in alerts)}.")
    if not parts:
        parts.append("No medicine schedule shared yet.")
    return " ".join(parts)


def sweep() -> dict:
    now = datetime.now(IST)
    if now.weekday() != 6 or not (18 <= now.hour < 20):
        return {"weekly_sent": 0}
    db = _db()
    year, week, _ = now.isocalendar()
    sent = 0
    for doc in db.collection("shares").stream():
        d = doc.to_dict() or {}
        if d.get("v") != 2:
            continue
        viewers = _viewer_names(db, doc.id)
        if not viewers:
            continue
        who = str(d.get("name") or "Your family member")[:40]
        body = summary_text(d, now)
        for vid, _ in viewers:
            key = f"weekly|{year}-{week}|{vid}"
            if _once(db, doc.id, key):
                sent += send(db, vid, f"📅 {who}'s week", body, f"weekly|{doc.id}|{year}-{week}", "caregiver.html")
    return {"weekly_sent": sent}
