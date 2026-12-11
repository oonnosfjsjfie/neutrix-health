"""Injury check from a photo (optional; only when the person chooses to use it).
Looks at a photo of a cut, burn, bruise, swelling, rash, bite or a surgical wound and says, in plain words, how
serious it looks, what first aid to do now, and when to see a doctor. Uses what we know about the person (on blood
thinners, diabetes, recent surgery, a child) to be more careful. Can compare with an earlier photo of the same
injury to say if it is healing. Never a diagnosis; when unsure it errs towards seeing a doctor.
"""
import json

from google.genai import types

from services.ai_engine import generate, parse_json, image_mime

LEVELS = ("self_care", "see_doctor", "urgent", "emergency")
KINDS = ("cut", "scrape", "burn", "bruise", "swelling", "rash", "bite", "blister", "surgical_wound", "eye", "other", "not_injury")


def check_injury(data: bytes, name: str, where: str = "", what: str = "", context: dict = None,
                 language: str = "English", previous: bytes = None, previous_name: str = "") -> dict:
    mime = image_mime(name, data)
    if not mime:
        return {"ok": False, "message": "That file is not a photo."}
    ctx = context or {}
    lang = language if language in ("English", "Malayalam", "Hindi", "Tamil") else "English"
    prompt = f"""You are a careful first-aid helper in a patient app in India. Look at the photo of a possible injury.
Where on the body (person says): {where or 'not said'}
What happened (person says): {what or 'not said'}
About the person: {json.dumps(ctx)[:800]}
{"A SECOND photo (the earlier one of the same injury) is attached after the first. Compare them for healing." if previous else ""}

Return ONLY JSON:
{{"is_injury": true|false,
 "kind": one of {list(KINDS)},
 "level": one of {list(LEVELS)},
 "title": "3-7 words, e.g. 'Small shallow cut on finger'",
 "looks_like": "2-3 simple sentences on what you can see (size, depth, colour, swelling, signs of infection)",
 "red_flags_seen": ["signs in the photo that need care, e.g. deep wound edges apart, spreading redness, pus, blackened skin, large blister"],
 "first_aid": ["4-7 short steps to do now, in order"],
 "see_doctor_if": ["3-6 signs that mean see a doctor"],
 "healing": "1 sentence on how long it usually takes to heal and what normal healing looks like",
 "compare": null or {{"trend": "better"|"same"|"worse", "note": "1-2 sentences"}},
 "photo_problem": null or "blurry"|"too_dark"|"too_far"|"not_skin"}}

Rules:
- level "emergency": heavy bleeding that won't stop, very deep or gaping wound, bone visible, large/deep burn or burn on face/hands/genitals/joints, eye injury, signs of serious infection with fever, animal bite to face. "urgent": needs a doctor today (likely stitches, animal or human bite, burn bigger than the palm, wound on someone on blood thinners that keeps bleeding, infected-looking wound, diabetic foot wound, a surgical wound that is red, open, or leaking). "see_doctor": should be seen in the next 1-2 days. "self_care": minor, can be cared for at home.
- Be MORE careful (go one level up when in doubt) for: blood thinners, diabetes, recent surgery (especially near the operation wound), children, elderly.
- Dog/cat/monkey bites: always at least "urgent" (rabies vaccine in India).
- Never name a disease with certainty; describe what you see. If the photo is not of skin/an injury, set is_injury false and photo_problem.
- Write every text field in {lang}, in simple words a worried family member understands."""
    parts = [types.Part.from_bytes(data=data, mime_type=mime)]
    if previous:
        pm = image_mime(previous_name or "prev.jpg", previous)
        if pm:
            parts.append(types.Part.from_bytes(data=previous, mime_type=pm))
    parts.append(prompt)
    r = parse_json(generate(parts, json_mode=True)) or {}
    level = r.get("level") if r.get("level") in LEVELS else "see_doctor"
    kind = r.get("kind") if r.get("kind") in KINDS else "other"
    lst = lambda k, n: [str(x)[:220] for x in (r.get(k) or []) if str(x).strip()][:n]
    comp = r.get("compare") if isinstance(r.get("compare"), dict) else None
    if comp:
        comp = {"trend": comp.get("trend") if comp.get("trend") in ("better", "same", "worse") else "same", "note": str(comp.get("note") or "")[:300]}
    return {"ok": True, "is_injury": bool(r.get("is_injury", True)), "kind": kind, "level": level,
            "title": str(r.get("title") or "")[:80], "looks_like": str(r.get("looks_like") or "")[:600],
            "red_flags_seen": lst("red_flags_seen", 6), "first_aid": lst("first_aid", 8), "see_doctor_if": lst("see_doctor_if", 6),
            "healing": str(r.get("healing") or "")[:300], "compare": comp,
            "photo_problem": r.get("photo_problem") if r.get("photo_problem") in ("blurry", "too_dark", "too_far", "not_skin") else None}
