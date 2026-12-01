"""
Care plan as a flowchart: the discharge advice turned into an ordered recovery path
(Week 1 rest -> Week 2 stitches out -> Week 4 physio) with "if this happens, do that" branches.

The AI only USES what the reports say. Every step keeps the report words it came from ("from"), so the page can show
"Where it says this". When the report gives no timing for a step, "when" is left empty instead of guessed.
The page saves the answer on the device, so this runs only when the reports change.
"""
import json
import re

from google import genai
from google.genai import types

from services.ai_engine import MODELS
from services.body_map import _keys

PROMPT = """Read the medical reports below and turn the doctor's discharge and follow-up advice into a simple
recovery path for the patient, in {language}.

STRICT RULES:
- Use ONLY advice that is written in the reports. Never add advice, timings, tests or medicines that are not there.
- "steps": the recovery path in time order (at most 8). Each step:
  "when": the timing exactly as the report gives it, in simple words (e.g. "Day 1-7", "After 2 weeks", "On 12 Dec").
          If the report gives no timing for it, use "".
  "title": a short heading (max 6 words), e.g. "Rest at home", "Stitches removed", "Start physiotherapy".
  "do": 1-4 short, simple things to do in this step (max 15 words each).
  "from": the report's own words this step comes from, copied exactly in English (max 25 words).
- "warnings": when to get help (at most 6), only the ones the report mentions:
  "sign": the sign or symptom (short), "action": what the report says to do (e.g. "Call your doctor",
  "Go to the emergency department"), "urgent": true if the report says emergency/immediately, else false,
  "from": the report's own words, copied exactly in English (max 25 words).
- Use plain words a patient understands. Write "title", "do", "when", "sign" and "action" in {language}.
- If the reports have no discharge or follow-up advice, return {{"steps": [], "warnings": []}}.

REPORTS:
{report}

Answer ONLY with JSON:
{{"steps": [{{"when": "Week 1", "title": "Rest at home", "do": ["Walk slowly inside the house"], "from": "..."}}],
 "warnings": [{{"sign": "Fever", "action": "Call your doctor", "urgent": false, "from": "..."}}]}}"""


def _txt(v, n: int) -> str:
    return re.sub(r"\s+", " ", str(v or "")).strip()[:n]


def care_flow(report: str, language: str = "English") -> dict:
    report = (report or "").strip()[:30000]
    if not report:
        return {"steps": [], "warnings": []}
    language = "Malayalam" if str(language).lower().startswith("mal") else "English"
    config = types.GenerateContentConfig(response_mime_type="application/json", temperature=0.1, max_output_tokens=5000)
    last = None
    for key in _keys():
        client = genai.Client(api_key=key, http_options=types.HttpOptions(timeout=60_000))
        for model in ["gemini-3.1-flash-lite"] + [m for m in MODELS if m != "gemini-3.1-flash-lite"]:
            try:
                r = client.models.generate_content(model=model, contents=PROMPT.format(report=report, language=language), config=config)
                raw = (r.text or "").strip()
                m = re.search(r"\{.*\}", raw, re.S)
                data = json.loads(m.group(0) if m else raw)
                steps = []
                for s in (data.get("steps") or [])[:8]:
                    if not isinstance(s, dict) or not _txt(s.get("title"), 80):
                        continue
                    steps.append({
                        "when": _txt(s.get("when"), 40),
                        "title": _txt(s.get("title"), 80),
                        "do": [_txt(x, 160) for x in (s.get("do") or [])[:4] if _txt(x, 160)],
                        "from": _txt(s.get("from"), 240),
                    })
                warnings = []
                for w in (data.get("warnings") or [])[:6]:
                    if not isinstance(w, dict) or not _txt(w.get("sign"), 80):
                        continue
                    warnings.append({
                        "sign": _txt(w.get("sign"), 120),
                        "action": _txt(w.get("action"), 160) or ("Call your doctor" if language == "English" else "ഡോക്ടറെ വിളിക്കുക"),
                        "urgent": w.get("urgent") is True or str(w.get("urgent")).strip().lower() in ("true", "yes"),
                        "from": _txt(w.get("from"), 240),
                    })
                print(f"[care-flow] {model}: {len(steps)} steps, {len(warnings)} warnings")
                return {"steps": steps, "warnings": warnings, "language": language}
            except Exception as e:
                last = e
                msg = str(e)
                print(f"[care-flow] {model}: {msg[:150]}")
                if "429" in msg or "RESOURCE_EXHAUSTED" in msg:
                    break
                continue
    raise RuntimeError(str(last))
