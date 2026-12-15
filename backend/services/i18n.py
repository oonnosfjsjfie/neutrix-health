"""
Hindi and Tamil for the whole website and apps.

The apps are written in English (and Malayalam). When someone picks Hindi or Tamil, the app sends the English text it
is showing here and gets it back translated (Gemini), then keeps the result on the phone.

- Short text (buttons, labels, headings: up to 160 characters) is also kept on the server (i18nCache), keyed by a
  hash of the text, so the next person gets it instantly and for free. Only someone who already has the exact text can
  look it up, so nothing personal can be read out of the cache.
- Longer text (summaries, report explanations, which can be personal) is translated and returned, never stored.
"""
import hashlib
import json
import re

from google.genai import types

from services.ai_engine import client, generate

LANGS = {"Hindi": "Hindi (हिन्दी, Devanagari script)", "Tamil": "Tamil (தமிழ், Tamil script)", "Malayalam": "Malayalam (മലയാളം, Malayalam script)"}
SHORT = 160


def _key(lang: str, text: str) -> str:
    # "v2": entries saved before translations were matched by number (some were paired with the wrong text) are skipped
    return hashlib.sha1(f"v6|{lang}|{text}".encode()).hexdigest()[:32]


def _db():
    try:
        from services.push import _db as db
        return db()
    except Exception:
        return None


# Hand-made wording (like the Malayalam): fixed Hindi / Tamil for the main menus, titles and buttons, and the approved
# Malayalam for each English text, which guides the Hindi / Tamil so they say the same thing in the same simple way.
_FIXED, _ML = {}, {}


def _load_refs():
    import pathlib
    base = pathlib.Path(__file__).resolve().parents[2] / "frontend" / "i18n"
    for lang, f in (("Hindi", "hi.json"), ("Tamil", "ta.json")):
        try:
            _FIXED[lang] = json.loads((base / f).read_text(encoding="utf-8"))
        except Exception as e:
            print(f"[i18n] {f}: {e}")
            _FIXED[lang] = {}
    try:
        _ML.update(json.loads((base / "ml-ref.json").read_text(encoding="utf-8")))
    except Exception as e:
        print(f"[i18n] ml-ref: {e}")


_load_refs()


def _glossary(lang: str, texts: list) -> dict:
    """Fixed words that appear inside these texts (so a sentence uses the same word as the menu)."""
    fixed = _FIXED.get(lang) or {}
    out = {}
    blob = " ".join(texts).lower()
    for en, tr in fixed.items():
        k = re.sub(r"^[^A-Za-z]+", "", en).strip()
        if 3 <= len(k) <= 40 and k.lower() in blob:
            out[k] = re.sub(r"^[^\w\u0900-\u0bff]+", "", tr).strip()
        if len(out) >= 40:
            break
    return out


def _translate_batch(lang: str, texts: list) -> list:
    prompt = f"""You translate the screen text of "Neutrix Health", a recovery app for patients in India, into {LANGS[lang]}.
Rules:
- Simple, warm, everyday words that an elderly patient understands. Not formal or Sanskritised words.
- SHORT: use the fewest words that keep the meaning; aim for about the same length as the English. Buttons, menu items,
  tabs and titles (1-4 words) stay 1-4 words: pick the single common word people actually use ("Settings", "Tracker",
  "Refills" → one word). Where speakers normally just say the English word (BP, sugar, app, PDF, dashboard, scan,
  OK, online, WhatsApp, QR code, X-ray, ECG), keep it in English or write it in the script, whichever is more common.
- Keep exactly as they are: numbers, dates, times, units (mg, mmHg, mg/dL, °F, %), medicine names and strengths,
  phone numbers, web addresses, emojis, the names "Neutrix", "Neutrix Health", "Emma", "Healing Score", "Health Connect", "ABHA", "Medicine Quest",
  and anything inside {{curly}} or <angle> brackets.
- Keep the meaning exactly; do not add or drop information. Keep Markdown (#, **, -, |) as it is.
- If a text is already in {lang}, or is only a name or code, return it unchanged.
- Translate each numbered text on its own. Never merge, split or move text between numbers.
- BUTTONS, tabs, menu items, chips and labels (texts of 1-4 words) must be SHORT: at most as many words as the
  English (or the Malayalam "ml" version, if shorter), never a full sentence, no "please", no polite verb endings.
  Use the English word written in the script when that is what people say and it is shorter (as the Malayalam does:
  "Refills" → "റീഫിൽ", "Pulse" → "പൾസ്").
- Many texts come with "ml": the approved Malayalam version, written by hand for the same patients. Use it as your
  guide: say the same thing, in the same simple tone and about the same length, in {LANGS[lang]}. (Do not copy Malayalam words.)
- GLOSSARY: always use these exact words for these terms: {json.dumps(_glossary(lang, texts), ensure_ascii=False)}
Return ONLY a JSON object with the same numbers as keys and the translations as values.

INPUT:
{json.dumps({str(i + 1): ({"en": t, "ml": _ML[t.strip()]} if lang in ("Hindi", "Tamil") and t.strip() in _ML else t) for i, t in enumerate(texts)}, ensure_ascii=False)}"""
    raw = None
    # the quick model first (a screen is waiting for this); the main list only if it is busy
    # Hindi / Tamil: the stronger model (quality matters more than a second); others: the quick one
    for model in (("gemini-3.5-flash", "gemini-3.1-flash-lite") if lang in ("Hindi", "Tamil") else ("gemini-3.1-flash-lite", "gemini-3.1-flash-lite")):
        try:
            raw = client.models.generate_content(model=model, contents=prompt,
                                                 config=types.GenerateContentConfig(response_mime_type="application/json", temperature=0.2)).text
            break
        except Exception as e:
            print(f"[i18n] {model}: {str(e)[:120]}")
    if raw is None:
        raw = generate(prompt, json_mode=True)
    m = re.search(r"\{[\s\S]*\}", raw or "")
    out = json.loads(m.group(0) if m else raw)
    if not isinstance(out, dict):
        raise ValueError("translation was not an object")
    res = []
    for i, src in enumerate(texts):
        x = out.get(str(i + 1))
        res.append(str(x) if isinstance(x, (str, int, float)) and _plausible(src, str(x)) else None)
    return res


def _plausible(src: str, dst: str) -> bool:
    """A translation of a short label is never a whole paragraph (that would be another text's translation)."""
    if not dst.strip():
        return False
    n, m = len(src.strip()), len(dst.strip())
    # one word (a name, a label) never turns into a whole phrase: that is another text's translation
    if len(src.split()) == 1 and len(dst.split()) >= 3:
        return False
    # a short label (2-4 words) never becomes a long sentence
    if 2 <= len(src.split()) <= 4 and len(dst.split()) > len(src.split()) * 2 + 2:
        return False
    return m <= n * 3.5 + 24 and m >= min(n, 12) * 0.25


def translate(lang: str, texts: list) -> dict:
    if lang not in LANGS:
        raise ValueError("Unsupported language")
    texts = [t for t in dict.fromkeys(str(t) for t in texts if isinstance(t, (str, int, float)))][:150]
    texts = [t for t in texts if t.strip() and len(t) <= 6000]
    result, todo = {}, []
    fixed = _FIXED.get(lang) or {}
    for t in texts:
        if t.strip() in fixed:
            result[t] = fixed[t.strip()]
    db = _db()
    short = [t for t in texts if len(t) <= SHORT and t not in result]
    if db is not None and short:
        try:
            refs = [db.collection("i18nCache").document(_key(lang, t)) for t in short]
            for t, snap in zip(short, db.get_all(refs)):
                if snap.exists and (snap.to_dict() or {}).get("t"):
                    result[t] = snap.to_dict()["t"]
        except Exception as e:
            print(f"[i18n] cache read: {e}")
    todo = [t for t in texts if t not in result]
    # batches: many short texts together, long texts a few at a time
    batches, cur, size = [], [], 0
    for t in todo:
        if cur and (len(cur) >= 30 or size + len(t) > 4000):
            batches.append(cur); cur, size = [], 0
        cur.append(t); size += len(t)
    if cur:
        batches.append(cur)
    # all batches at the same time (a page is waiting)
    from concurrent.futures import ThreadPoolExecutor

    def one(b):
        try:
            return b, _translate_batch(lang, b)
        except Exception as e:
            print(f"[i18n] translate: {e}")
            return b, None

    with ThreadPoolExecutor(max_workers=min(6, max(1, len(batches)))) as pool:
        done = list(pool.map(one, batches))
    for b, tr in done:
        if tr is None:
            continue
        new = {}
        for src, dst in zip(b, tr):
            if dst is None:
                continue
            result[src] = dst
            if len(src) <= SHORT:
                new[src] = dst
        if db is not None and new:
            try:
                batch = db.batch()
                for src, dst in new.items():
                    batch.set(db.collection("i18nCache").document(_key(lang, src)), {"t": dst, "lang": lang})
                batch.commit()
            except Exception as e:
                print(f"[i18n] cache write: {e}")
    return result
