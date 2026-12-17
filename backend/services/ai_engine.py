import os
import re
import json
import time
import datetime
from pathlib import Path

import pymupdf  # PyMuPDF
from dotenv import load_dotenv
from google import genai
from google.genai import types

# Load the API key from backend/.env (this file is never uploaded to GitHub)
load_dotenv(Path(__file__).resolve().parent.parent / ".env")
API_KEY = os.getenv("GEMINI_API_KEY")
if not API_KEY:
    raise RuntimeError("GEMINI_API_KEY is missing. Add it to backend/.env")

# Tried in this order. If one is busy, out of quota or not available, the next is used.
MODELS = [
    "gemini-3.5-flash",
    "gemini-3.6-flash",
    "gemini-3.1-flash-lite",
    "gemini-3-flash-preview",
]

BUSY_MESSAGE = (
    "Neutrix's AI service is very busy right now. "
    "Please wait a minute and try again."
)

QUOTA_MESSAGE = (
    "Neutrix has reached its AI usage limit for now. "
    "Please try again later."
)

VALID_SLOTS = {"morning", "afternoon", "evening", "night", "unclear"}

REPORT_LIMIT = 24000   # characters of report text sent to the AI
BILL_LIMIT = 4000      # characters of bill text sent to the AI

# Create the Gemini client once and keep it
client = genai.Client(
    api_key=API_KEY,
    http_options=types.HttpOptions(timeout=30_000)  # 30 seconds per try
)


# ======================================================
# Helpers
# ======================================================
def is_quota_error(msg: str) -> bool:
    return "429" in msg or "RESOURCE_EXHAUSTED" in msg or "quota" in msg.lower()


_slow = {}


def generate(prompt: str, json_mode: bool = False) -> str:
    """Try each model. Retry busy models once; skip models that are out of quota or don't exist."""
    config = types.GenerateContentConfig(response_mime_type="application/json") if json_mode else None
    last_error = None
    # models that just timed out go to the back of the queue for 10 minutes (so a slow model doesn't make every answer wait)
    now = time.time()
    order = [m for m in MODELS if _slow.get(m, 0) < now] + [m for m in MODELS if _slow.get(m, 0) >= now]
    for model in order:
        for attempt in range(2):
            try:
                response = client.models.generate_content(model=model, contents=prompt, config=config)
                print(f"[ok] Answered by {model}")
                return response.text
            except Exception as e:
                last_error = e
                msg = str(e)
                if is_quota_error(msg):
                    print(f"[quota] {model} out of quota, trying next model")
                    break
                if "503" in msg or "UNAVAILABLE" in msg:
                    print(f"[busy] {model} busy (try {attempt + 1})")
                    time.sleep(1.5 * (attempt + 1))
                    continue
                if "404" in msg or "NOT_FOUND" in msg:
                    print(f"[skip] {model} not available on this key")
                    break
                if "504" in msg or "DEADLINE" in msg or "timed out" in msg.lower() or "timeout" in msg.lower():
                    _slow[model] = time.time() + 600
                    print(f"[slow] {model} timed out, using the next model for 10 minutes")
                    break
                print(f"[error] {model}: {msg}")
                break
    raise RuntimeError(f"All models failed. Last error: {last_error}")


def is_busy_error(err: Exception) -> bool:
    msg = str(err)
    return "503" in msg or "UNAVAILABLE" in msg or is_quota_error(msg)


def friendly_error(err: Exception) -> str:
    msg = str(err)
    if is_quota_error(msg):
        return QUOTA_MESSAGE
    if "503" in msg or "UNAVAILABLE" in msg:
        return BUSY_MESSAGE
    return f"AI processing failed: {err}"


def extract_pdf_text(file_bytes: bytes) -> str:
    text = ""
    with pymupdf.open(stream=file_bytes, filetype="pdf") as doc:
        for page in doc:
            text += page.get_text()
    return text


# ---------- Photos and scanned pages ----------
MAX_SCANNED_PAGES = 8   # pages of a scanned PDF read with the AI

def image_mime(name: str, data: bytes):
    """Returns the image type if this file is a photo, else None."""
    head = data[:16]
    if head.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if head.startswith(b"\x89PNG"):
        return "image/png"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image/webp"
    if head[4:12] in (b"ftypheic", b"ftypheix", b"ftyphevc", b"ftypmif1", b"ftypmsf1", b"ftypheif"):
        return "image/heic"
    ext = (name or "").lower().rsplit(".", 1)[-1]
    return {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp",
            "heic": "image/heic", "heif": "image/heif"}.get(ext)


# Text already read from a photo (by the photo check), so the summary doesn't read it twice
import hashlib
from collections import OrderedDict
PHOTO_TEXT_CACHE = OrderedDict()   # sha256 -> text
PHOTO_CACHE_MAX = 300


def _photo_key(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _remember_photo_text(data: bytes, text: str):
    PHOTO_TEXT_CACHE[_photo_key(data)] = text
    PHOTO_TEXT_CACHE.move_to_end(_photo_key(data))
    while len(PHOTO_TEXT_CACHE) > PHOTO_CACHE_MAX:
        PHOTO_TEXT_CACHE.popitem(last=False)


# Handwriting the AI wasn't sure about: the questions it asked, and the patient's answers
PHOTO_QUESTIONS = OrderedDict()   # sha256 -> [question dicts with "id"]
PHOTO_ANSWERS = {}                # question id -> answer ("" = the patient isn't sure)


def answer_photo_question(qid: str, answer: str):
    if len(PHOTO_ANSWERS) > 3000:
        PHOTO_ANSWERS.clear()
    PHOTO_ANSWERS[str(qid)[:40]] = str(answer or "").strip()[:200]


def apply_photo_answers(data: bytes, text: str) -> str:
    """Puts the patient's answers in place of the handwriting the AI couldn't read."""
    qs = PHOTO_QUESTIONS.get(_photo_key(data)) or []
    notes = []
    for i, q in enumerate(qs, 1):
        ans = PHOTO_ANSWERS.get(q["id"])
        if ans is None:
            continue
        if ans:
            fill = f"{ans} (handwriting confirmed by the patient)"
        else:
            fill = (f"[handwriting unclear: looks like '{q.get('read_as', '')}'; the patient isn't sure either. "
                    f"Tell them to confirm this with their doctor or pharmacist]")
        marker = f"[unclear:q{i}]"
        if marker in text:
            text = text.replace(marker, fill)
        else:
            notes.append(f"- {q.get('read_as', '')}: {fill}")
    if notes:
        text += "\n\nThe patient answered these questions about the handwriting:\n" + "\n".join(notes)
    return re.sub(r"\[unclear:q\d+\]", "[unclear]", text)


PHOTO_PROBLEMS = {"blurry", "too_dark", "glare", "cut_off", "too_far", "tilted", "not_a_document", "handwriting_unclear"}


def check_photo(data: bytes, name: str, language: str = "English") -> dict:
    """Checks one photo of a report before it is used.
    Returns {status: clear|unclear|unreadable, problems: [...], doc_type, readable_percent}."""
    mime = image_mime(name, data)
    if not mime:
        return {"status": "unreadable", "problems": ["not_a_photo"], "doc_type": "", "readable_percent": 0, "ok": True}
    prompt = """
    You check a photo that a patient took of ONE page of a medical document (discharge summary, lab report,
    prescription, physiotherapy sheet or pharmacy bill) before an AI reads it.
    Return ONLY JSON:
    {"status": "clear" | "unclear" | "unreadable",
     "readable_percent": 0-100,
     "problems": [zero or more of "blurry", "too_dark", "glare", "cut_off", "too_far", "tilted", "not_a_document", "handwriting_unclear"],
     "doc_type": "short name of the document, e.g. Discharge summary / Lab report / Pharmacy bill / Not a medical document",
     "text": "ALL the text on the page, copied exactly (tables as rows with ' | '), or empty if unreadable",
     "visuals": [ ...pictures INSIDE the page, see below... ]}

    "visuals": medical pictures printed on the page (X-ray, CT/MRI/ultrasound image, ECG strip, echo image,
    wound/skin photo, chart or graph of results). NOT logos, stamps, signatures, QR codes, barcodes or plain tables.
    If the whole photo IS such a picture (e.g. a photo of an X-ray film), use box [0,0,1000,1000].
    Each item: {"box": [ymin, xmin, ymax, xmax] (0-1000, on this photo), "kind": "ECG strip",
      "title_en": "...", "title_ml": "...",
      "explanation_en": "2-4 simple sentences: what the picture shows and what the page's text says about it",
      "explanation_ml": "the same in Malayalam",
      "labels": [{"text_en": "short label", "text_ml": "...", "box": [ymin, xmin, ymax, xmax] (0-1000, on this photo)}]}
    Labels: only parts that are clearly marked or named on the picture or in the page text (max 6); else [].
    Never diagnose beyond what is written. Empty list if there are no such pictures.
    """ + PICTURE_CHECK + """

    How to decide:
    - "clear": almost all text (about 90% or more) can be read with confidence, including medicine names,
      doses, numbers and dates.
    - "unclear": part of the page can be read but some important words/numbers cannot (blur, shadow,
      glare, edges cut off, too far away). The patient should retake it.
    - "unreadable": the text cannot be read, or the photo is not a document page.
    Be strict about medicine names, doses and numbers: if those cannot be read, it is not "clear".
    In "text", write [unclear] for words you cannot read. Never guess.

    HANDWRITING QUESTIONS (only for a doctor's HANDWRITING, never for printed text):
    Also return "questions": [...]. Add a question ONLY when a handwritten word or number that matters for
    the patient's care (a medicine name, dose, how often / when to take it, how many days, a date, a test value)
    is hard to read and you are genuinely unsure between readings. If you can read it with confidence, do NOT ask.
    Most pages need no questions: then return []. At most 3 questions.
    Each: {"about": "medicine" | "dose" | "timing" | "duration" | "date" | "value" | "other",
           "read_as": "what the handwriting looks like, e.g. Amlo... 5",
           "question": "one short, simple question to the patient, in """ + language + """, e.g. Is this medicine Amlodipine 5 mg?",
           "options": ["2-3 most likely readings, most likely first, e.g. Amlodipine 5 mg", "Atenolol 50 mg"],
           "box": [ymin, xmin, ymax, xmax] (0-1000, around that handwritten word on this photo)}
    In "text", write [unclear:q1], [unclear:q2]... at those words (numbered in the same order as "questions").
    If the photo itself is sharp and only these few handwritten words are uncertain, the status is "clear":
    the questions will sort them out. Blur, glare or cut-off pages are still "unclear" (the patient should retake).
    """
    raw = generate([types.Part.from_bytes(data=data, mime_type=mime), prompt], json_mode=True)
    try:
        result = parse_json(raw)
    except Exception:
        return {"status": "unclear", "problems": [], "doc_type": "", "readable_percent": 0, "ok": True}
    status = str(result.get("status", "unclear")).lower()
    if status not in ("clear", "unclear", "unreadable"):
        status = "unclear"
    problems = [p for p in (result.get("problems") or []) if p in PHOTO_PROBLEMS]
    try:
        percent = max(0, min(100, int(float(result.get("readable_percent", 0)))))
    except (TypeError, ValueError):
        percent = 0
    text = str(result.get("text") or "").strip()
    key = _photo_key(data)
    questions = []
    for i, q in enumerate((result.get("questions") or [])[:3]):
        if not isinstance(q, dict) or not str(q.get("question") or "").strip():
            continue
        opts = [str(o).strip()[:60] for o in (q.get("options") or []) if str(o).strip()][:3]
        box = q.get("box") if isinstance(q.get("box"), list) and len(q.get("box")) == 4 else None
        try:
            box = [max(0, min(1000, int(float(v)))) for v in box] if box else None
        except (TypeError, ValueError):
            box = None
        questions.append({"id": f"{key[:12]}-{i + 1}", "about": str(q.get("about") or "other")[:12],
                          "read_as": str(q.get("read_as") or "")[:60], "question": str(q.get("question"))[:160],
                          "options": opts, "box": box})
    if questions and status == "clear":
        PHOTO_QUESTIONS[key] = questions
        PHOTO_QUESTIONS.move_to_end(key)
        while len(PHOTO_QUESTIONS) > PHOTO_CACHE_MAX:
            PHOTO_QUESTIONS.popitem(last=False)
    else:
        questions = []
    if status == "clear" and text:
        _remember_photo_text(data, text)
    visuals = clean_visuals(result.get("visuals"))
    print(f"[photo-check] {name}: {status} {percent}% {problems} visuals={len(visuals)} questions={len(questions)}")
    return {"status": status, "problems": problems, "doc_type": str(result.get("doc_type") or "")[:60],
            "readable_percent": percent, "visuals": visuals, "questions": questions, "ok": True}


def read_image_text(data: bytes, mime: str) -> str:
    """Copies the text from a photo of a medical document (AI reads the picture)."""
    cached = PHOTO_TEXT_CACHE.get(_photo_key(data))
    if cached:
        print("[photo] Using the text read during the photo check")
        return apply_photo_answers(data, cached)
    prompt = (
        "This is a photo or scan of one page of a medical document (discharge summary, lab report, "
        "prescription, physiotherapy advice or pharmacy bill). Copy ALL the text exactly as written, "
        "top to bottom. Keep numbers, units, dates and medicine names exactly. Write tables as rows "
        "with ' | ' between columns. Do not explain, summarise or add anything. If a word cannot be "
        "read, write [unclear]. If the picture does not show a document with readable text, reply "
        "with exactly: NO_TEXT"
    )
    text = generate([types.Part.from_bytes(data=data, mime_type=mime), prompt]).strip()
    return "" if text.upper().startswith("NO_TEXT") else apply_photo_answers(data, text)


def read_scanned_pdf(data: bytes) -> str:
    """A PDF with no text layer (scanned pages): turn each page into a picture and read it."""
    parts = []
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        for i, page in enumerate(doc):
            if i >= MAX_SCANNED_PAGES:
                parts.append(f"[Only the first {MAX_SCANNED_PAGES} scanned pages were read]")
                break
            png = page.get_pixmap(dpi=150).tobytes("png")
            text = read_image_text(png, "image/png")
            if text:
                parts.append(text)
    return "\n\n".join(parts)


# ---------- Pictures inside reports (X-ray, scans, ECG...) for "Show visual representation" ----------
MAX_VISUALS = 8

# Asked for every picture: does it look like a genuine, usable picture from THIS report? (warning signs only:
# nobody can prove a picture is genuine from the image alone, so the app only ever warns, never "verifies")
PICTURE_CHECK = '''
For EACH picture also add:
  "image_type": "scan" (X-ray / CT / MRI / ultrasound / echo image) | "ecg" (ECG or other trace) | "photo" (wound, skin,
                endoscopy photo) | "chart" (graph or table of the patient's results) | "diagram" (drawing, illustration,
                clip-art, textbook or hand-drawn sketch) | "other",
  "concern": true or false,
  "concern_en": "one short plain sentence saying what looks wrong, or ''", "concern_ml": "the same in Malayalam, or ''".
Set "concern": true ONLY if at least one of these is clearly true:
  - it is a drawing, illustration, clip-art or textbook-style picture, not a real scan, trace or photo of a patient
  - its body part or type does not match what the report text says (e.g. the report is about the chest, the image is a knee)
  - a patient name, ID, date or hospital printed ON the image is different from the report
  - it has a watermark, website address, stock-photo or textbook marks
  - it looks computer-generated or edited (pasted parts, odd edges, repeated patterns)
  - it is too blurry, dark, small, cropped, distorted or damaged to be read (a broken / unusable image)
Otherwise "concern": false and empty concern text. A chart printed by the lab or hospital is fine (not a concern).
'''


def _box(value):
    """[ymin, xmin, ymax, xmax] in 0-1000, or None."""
    try:
        y0, x0, y1, x1 = [max(0.0, min(1000.0, float(v))) for v in list(value)[:4]]
    except Exception:
        return None
    if y1 - y0 < 5 or x1 - x0 < 5:
        return None
    return [round(y0), round(x0), round(y1), round(x1)]


def clean_visuals(items):
    out = []
    for v in (items or [])[:MAX_VISUALS]:
        if not isinstance(v, dict):
            continue
        labels = []
        for lab in (v.get("labels") or [])[:6]:
            if isinstance(lab, dict) and (lab.get("text_en") or lab.get("text_ml")):
                labels.append({"text_en": str(lab.get("text_en") or lab.get("text_ml"))[:80],
                               "text_ml": str(lab.get("text_ml") or lab.get("text_en"))[:80],
                               "box": _box(lab.get("box"))})
        out.append({
            "box": _box(v.get("box")) or [0, 0, 1000, 1000],
            "kind": str(v.get("kind") or "")[:40],
            "title_en": str(v.get("title_en") or v.get("kind") or "Picture from your report")[:100],
            "title_ml": str(v.get("title_ml") or v.get("title_en") or "")[:100],
            "explanation_en": str(v.get("explanation_en") or "")[:900],
            "explanation_ml": str(v.get("explanation_ml") or v.get("explanation_en") or "")[:1200],
            "labels": labels,
            "image_type": str(v.get("image_type") or "")[:20],
            "concern": v.get("concern") is True,
            "concern_en": str(v.get("concern_en") or "")[:300] if v.get("concern") is True else "",
            "concern_ml": str(v.get("concern_ml") or v.get("concern_en") or "")[:400] if v.get("concern") is True else "",
        })
    return out


def relative_labels(labels, crop):
    """Label boxes given on the whole page -> boxes on the cropped picture."""
    y0, x0, y1, x1 = crop
    h, w = max(1, y1 - y0), max(1, x1 - x0)
    out = []
    for lab in labels:
        b = lab.get("box")
        nb = None
        if b:
            nb = _box([(b[0] - y0) * 1000 / h, (b[1] - x0) * 1000 / w, (b[2] - y0) * 1000 / h, (b[3] - x0) * 1000 / w])
        out.append({**lab, "box": nb})
    return out


def _jpeg_data_url(pix) -> str:
    import base64
    try:
        data = pix.tobytes("jpg", jpg_quality=80)
        mime = "image/jpeg"
    except Exception:
        data = pix.tobytes("png")
        mime = "image/png"
    return f"data:{mime};base64," + base64.b64encode(data).decode("ascii")


def _render_clip(page, rect, max_side=900):
    zoom = min(3.0, max_side / max(rect.width, rect.height, 1))
    return page.get_pixmap(clip=rect, matrix=pymupdf.Matrix(zoom, zoom), alpha=False)


def _collect_page_pictures(name, pno, page, embedded, scanned):
    page_area = page.rect.width * page.rect.height or 1
    has_text = len(page.get_text().strip()) > 40
    seen = set()
    for img in page.get_images(full=True):
        xref, width, height = img[0], img[2], img[3]
        if xref in seen or width < 150 or height < 150:
            continue
        seen.add(xref)
        try:
            rects = page.get_image_rects(xref)
        except Exception:
            rects = []
        for rect in rects:
            if rect.width < 90 or rect.height < 90:
                continue
            if rect.width * rect.height / page_area > 0.8 and not has_text:
                if not any(x[0] == name and x[1] == pno for x in scanned):
                    scanned.append((name, pno, page))      # a scanned page: find the pictures on it
            else:
                embedded.append((name, pno, rect, page))


def extract_visuals(docs: list, report_hint: str = "") -> list:
    """Finds medical pictures in PDF reports (photos are handled by the photo check). Returns a list of
    {file, page, image (data URL), kind, title_en/_ml, explanation_en/_ml, labels}."""
    embedded = []      # (file, page_no, pymupdf.Rect, page)
    scanned = []       # (file, page_no, page)
    opened = []
    for name, data in docs:
        if image_mime(name, data):
            continue
        try:
            doc = pymupdf.open(stream=data, filetype="pdf")
        except Exception:
            continue
        opened.append(doc)
        for pno, page in enumerate(doc):
            if pno >= 15:
                break
            try:
                _collect_page_pictures(name, pno, page, embedded, scanned)
            except Exception as e:
                print(f"[visuals] skipped page {pno + 1} of {name}: {e}")
            if len(embedded) >= MAX_VISUALS:
                break

    results = []
    hint = report_hint[:6000]

    # Embedded pictures: explain them all in one AI call
    if embedded:
        parts, metas = [], []
        for name, pno, rect, page in embedded[:MAX_VISUALS]:
            try:
                pix = _render_clip(page, rect)
                png = pix.tobytes("png")
                url = _jpeg_data_url(pix)
            except Exception as e:
                print(f"[visuals] could not cut out a picture: {e}")
                continue
            parts.append(types.Part.from_bytes(data=png, mime_type="image/png"))
            metas.append((name, pno, url))
        prompt = f"""
        These {len(parts)} pictures were taken out of a patient's medical report, in order (picture 1, 2, ...).
        For each picture return ONLY JSON: {{"visuals": [{{"index": 1, "is_medical_visual": true, "kind": "Chest X-ray",
          "title_en": "...", "title_ml": "...", "explanation_en": "2-4 simple sentences: what it shows and what the
          report text says about it", "explanation_ml": "the same in Malayalam",
          "labels": [{{"text_en": "...", "text_ml": "...", "box": [ymin, xmin, ymax, xmax]}}]}}]}}
        is_medical_visual is false for logos, stamps, signatures, QR codes, decorations and photos of people's faces.
        Boxes are 0-1000 on that picture. Labels only for parts clearly marked/named on the picture or in the report
        (max 6), else []. Never diagnose beyond what the report says.
        {PICTURE_CHECK}
        REPORT TEXT (for context):
        {hint}
        """
        try:
            if not parts:
                raise ValueError("no pictures could be cut out")
            data = parse_json(generate(parts + [prompt], json_mode=True))
            for v in (data.get("visuals") or []):
                try:
                    idx = int(v.get("index", 0)) - 1
                except (TypeError, ValueError):
                    continue
                if not (0 <= idx < len(metas)) or v.get("is_medical_visual") is False:
                    continue
                cleaned = clean_visuals([{**v, "box": [0, 0, 1000, 1000]}])
                if cleaned:
                    name, pno, url = metas[idx]
                    results.append({**cleaned[0], "file": name, "page": pno + 1, "image": url})
        except Exception as e:
            print(f"[visuals] explain failed: {e}")
            if is_busy_error(e):
                raise

    # Scanned pages: the AI finds the picture areas, which are cut out
    for name, pno, page in scanned[:4]:
        if len(results) >= MAX_VISUALS:
            break
        try:
            full = page.get_pixmap(matrix=pymupdf.Matrix(1.6, 1.6), alpha=False)
            prompt = f"""
            This is a scanned page of a patient's medical report. Find medical pictures printed on it (X-ray, scan,
            ECG strip, echo image, wound photo, chart of results). NOT logos, stamps, signatures, QR codes or tables.
            Return ONLY JSON: {{"visuals": [{{"box": [ymin, xmin, ymax, xmax], "kind": "...", "title_en": "...",
              "title_ml": "...", "explanation_en": "2-4 simple sentences", "explanation_ml": "...",
              "labels": [{{"text_en": "...", "text_ml": "...", "box": [ymin, xmin, ymax, xmax]}}]}}]}}
            Boxes are 0-1000 on this page. Labels only for clearly marked/named parts (max 6). Empty list if none.
            {PICTURE_CHECK}
            REPORT TEXT (for context):
            {hint}
            """
            data = parse_json(generate([types.Part.from_bytes(data=full.tobytes("png"), mime_type="image/png"), prompt], json_mode=True))
            for v in clean_visuals(data.get("visuals")):
                y0, x0, y1, x1 = v["box"]
                r = page.rect
                rect = pymupdf.Rect(r.x0 + r.width * x0 / 1000, r.y0 + r.height * y0 / 1000,
                                    r.x0 + r.width * x1 / 1000, r.y0 + r.height * y1 / 1000)
                if rect.width < 40 or rect.height < 40:
                    continue
                url = _jpeg_data_url(_render_clip(page, rect))
                results.append({**v, "labels": relative_labels(v["labels"], v["box"]), "box": [0, 0, 1000, 1000],
                                "file": name, "page": pno + 1, "image": url})
        except Exception as e:
            print(f"[visuals] scanned page failed: {e}")
            if is_busy_error(e):
                raise

    for doc in opened:
        doc.close()
    print(f"[visuals] {len(results)} picture(s) found")
    return results[:MAX_VISUALS]


def combine_documents(docs: list, label: str):
    """Extract text from PDFs and photos and join them with clear headers."""
    parts = []
    problems = []
    for name, data in docs:
        mime = image_mime(name, data)
        try:
            if mime:
                print(f"[photo] Reading '{name}' with the AI")
                text = read_image_text(data, mime)
                if not text.strip():
                    problems.append(f"'{name}' has no readable document text (take the photo again, closer and in good light)")
                    continue
            else:
                text = extract_pdf_text(data)
                if not text.strip():
                    print(f"[scan] '{name}' has no text layer, reading the pages with the AI")
                    text = read_scanned_pdf(data)
        except Exception as e:
            if is_busy_error(e):
                raise
            problems.append(f"'{name}' could not be read ({e})")
            continue
        if not text.strip():
            problems.append(f"'{name}' has no readable text")
            continue
        kind = "PHOTO" if mime else "FILE"
        parts.append(f"===== {label}: {name} ({kind}) =====\n{text.strip()}")
    return "\n\n".join(parts), problems


def parse_json(raw: str):
    """Parse JSON from the model, removing ``` fences if present."""
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw.strip())
    return json.loads(cleaned)


# ======================================================
# 1. Summary (one or more reports + optional pharmacy bills)
# ======================================================
def process_documents_to_summary(documents: list, bills: list, language: str,
                                 previous_text: str = "", previous_bill_text: str = "") -> dict:
    print(f"[1] Received {len(documents)} report(s) and {len(bills)} bill(s)"
          + (" + earlier reports" if previous_text.strip() else ""))

    try:
        new_report_text, report_problems = combine_documents(documents, "REPORT")
        new_bill_text, bill_problems = combine_documents(bills, "PHARMACY BILL")
    except Exception as e:   # the AI was busy / out of quota while reading photos
        return {"transcription": previous_text, "bill_text": previous_bill_text,
                "summary": friendly_error(e), "ok": False}

    # Files added to an existing set: keep the earlier text and add the new text after it
    report_text = "\n\n".join(t for t in [previous_text.strip(), new_report_text] if t)
    bill_text = "\n\n".join(t for t in [previous_bill_text.strip(), new_bill_text] if t)

    # No new files is fine when re-summarising reports that are already saved
    if not documents and not bills and not previous_text.strip():
        return {"transcription": previous_text, "bill_text": previous_bill_text,
                "summary": "Please add at least one PDF or photo.", "ok": False}

    if not report_text.strip():
        details = "; ".join(report_problems) or "No readable text was found."
        return {"transcription": "", "bill_text": "",
                "summary": f"None of the medical reports could be read: {details}. Please upload clear PDFs, or photos of each page taken in good light.",
                "ok": False}

    problems = report_problems + bill_problems
    problem_note = ""
    if problems:
        problem_note = "Some uploaded files could not be read. Mention this briefly to the patient: " + "; ".join(problems)

    print(f"[2] Extracted {len(report_text)} chars (reports), {len(bill_text)} chars (bills). Calling Gemini...")

    bill_section = ""
    if bill_text.strip():
        bill_section = """
    - PHARMACY BILL OVERVIEW: List the billed medicines/items with quantity and amount exactly as printed on the bill(s), and the bill total(s).
      Then gently point out any medicine that is on the discharge list but not on the bill, or on the bill but not on the discharge list,
      and advise the patient to confirm with their pharmacist. Never invent prices or quantities."""

    prompt = f"""
    You are Neutrix, a safe, transparent healthcare information extraction assistant.
    The patient may have uploaded several medical documents (discharge summaries, lab reports, prescriptions).
    Read all of them and generate ONE structured, patient-friendly explanation in {language}.
    If the documents seem to be from different hospital visits or dates, say so briefly and keep their information clearly separated.

    CRITICAL HEALTH & SAFETY COMPLIANCE DIRECTIONS:
    1. GENERAL INFORMATION ONLY: Do not issue personalized diagnosis or change prescribed home treatment courses.
    2. HEDGING LANGUAGE MANDATE: You must use soft, descriptive, hedging terms when addressing conditions or anomalies (e.g., use phrases like "resembles", "shares characteristics with", "is consistent with", "seems to be", "appears to show").
    3. DIFFERENTIAL TARGETING: If the documentation implies an underlying condition, you MUST present at least THREE distinct, non-definitive possibilities rather than concluding a fixed diagnosis.
    4. TRIAGE REMEDIATION: List at least THREE distinct general treatment options/avenues for recovery.
    5. LABEL VERIFICATION WARNING: You must include a prominent alert within your output reminding the patient to check their physically printed pharmacy labels.

    FORMATTING:
    - Use Markdown. Use "## " for each section heading, and write the section headings in {language} too.
    - Use bullet points for lists and **bold** for key terms like medicine names.
    - Keep paragraphs short. Do not use tables.
    - Start directly with the first "## " heading. Do not greet, introduce yourself or describe what you are about to do.

    Use these sections, in this order:
    - WHAT HAPPENED (Simplified explanation using strict hedging language)
    - MEDICATION OVERVIEW (List general parameters; append: "Make sure to double-check the physical label to confirm accurate dosing details")
    - HOME CARE CHANNELS (List at least 3 distinct general therapeutic options or recovery pathways)
    - COMPLIANCE AND FOLLOW-UP PLANS
    - GENERAL SAFETY WARNING SIGNS (When to call emergency care){bill_section}

    {problem_note}

    MEDICAL REPORTS:
    {report_text[:REPORT_LIMIT]}

    PHARMACY BILLS (may be empty):
    {bill_text[:BILL_LIMIT]}
    """

    try:
        summary = generate(prompt)
        print("[3] Gemini replied.")
        return {"transcription": report_text, "bill_text": bill_text, "summary": summary, "ok": True}
    except Exception as api_err:
        print(f"[!] Gemini error: {api_err}")
        return {"transcription": report_text, "bill_text": bill_text,
                "summary": friendly_error(api_err), "ok": False}


# ======================================================
# 2. Medicine plan
# ======================================================
def generate_medicine_plan(report_text: str, bill_text: str, language: str):
    prompt = f"""
    You are Neutrix, a careful assistant that turns a patient's own medical documents into an easy daily medicine plan.
    Write everything in {language}, but keep medicine names in English letters.

    STRICT RULES:
    1. Use ONLY medicines and instructions written in the documents below. Never add a medicine.
    2. Never invent, calculate, or change a dose, strength, frequency, timing, or duration.
       Copy them exactly as written. If something is not written, write "Not stated – ask your doctor or pharmacist" (in {language}).
    3. Never tell the patient to stop or change a medicine.
    4. If several documents list different medicines, use the most recent discharge prescription and say so.
    5. If the documents contain no medicine list, say so clearly and suggest asking the doctor or pharmacist.

    OUTPUT FORMAT (Markdown):
    ## Daily Schedule
    Use "### " sub-headings for Morning, Afternoon, Evening, Night (in {language}). Under each, list the medicines taken then:
    - **Medicine name + strength**: dose as written, before/after food as written, and its purpose in a few simple words.
    Put medicines whose timing is not clear under a sub-heading "Timing not clear" (in {language}).

    ## Medicine Details
    A Markdown table with columns: Medicine | What it is for | How to take (as written) | How long (as written) | Notes

    ## Staying on Track
    3 to 5 short practical tips (pill organiser, phone alarms, keep the list with you, refill before running out,
    never stop a medicine without asking the doctor). If the pharmacy bill shows quantities, you may mention checking
    with the pharmacist when a refill is needed, without calculating dates.

    End with one line reminding them to check the printed pharmacy label.

    MEDICAL REPORTS:
    {report_text[:REPORT_LIMIT]}

    PHARMACY BILLS (may be empty):
    {bill_text[:BILL_LIMIT]}
    """
    try:
        return generate(prompt), True
    except Exception as e:
        print(f"[plan] Gemini error: {e}")
        return friendly_error(e), False


# ======================================================
# 3. Upcoming check-ups
# ======================================================
def generate_checkups(report_text: str, language: str):
    today = datetime.date.today().strftime("%d-%m-%Y")

    prompt = f"""
    You are Neutrix, a careful assistant that finds a patient's follow-up visits and tests in their medical documents.
    Today's date is {today} (DD-MM-YYYY). Write everything in {language}.

    TASK:
    Find every follow-up item in the documents: doctor review visits, lab/blood tests, scans, ECG/echo,
    dressing or stitch removal, physiotherapy, vaccinations, and similar.

    RULES:
    1. Use ONLY what the documents say. Never invent an appointment.
    2. If a date is written, use it exactly.
    3. If the timing is relative (for example "review after 1 week"), calculate an approximate date from the
       discharge date written in that document, and show how you got it, for example:
       "Approx. 22-10-2026 (1 week after discharge on 15-10-2026)".
       If no discharge date is written, do not calculate; just repeat the timing as written.
    4. Compare each date with today's date: mark it "Upcoming" or "Date has passed – contact the hospital to reschedule" (in {language}).
    5. Advise confirming exact dates and times with the hospital.

    OUTPUT FORMAT (Markdown):
    ## Your Check-up Timeline
    For each item, sorted by date (earliest first), write:
    ### 📅 [date] — [short title]
    - **What:** ...
    - **With / where:** (as written, or "Not stated")
    - **Why it matters:** one simple sentence
    - **How to prepare:** bring this summary and your medicine list; add special preparation (like fasting) ONLY if the document says so
    - **Status:** Upcoming / Date has passed

    ## Go to the Hospital Sooner If
    List the warning signs from the documents. If none are written, list a few general ones (chest pain, breathing trouble,
    fainting, high fever, bleeding) and say to seek emergency care.

    If the documents have no follow-up information at all, say so clearly and suggest calling the hospital to ask.

    MEDICAL REPORTS:
    {report_text[:REPORT_LIMIT]}
    """
    try:
        return generate(prompt), True
    except Exception as e:
        print(f"[checkups] Gemini error: {e}")
        return friendly_error(e), False


# ======================================================
# 4. Daily schedule (structured JSON for the tick-off page)
# ======================================================
def generate_schedule(report_text: str, bill_text: str):
    prompt = f"""
    You build a daily medicine schedule from a patient's own medical documents.
    Return ONLY JSON in exactly this shape:
    {{"doses": [
      {{"medicine": "Tab. Aspirin", "strength": "75 mg", "dose": "",
        "slot": "afternoon", "timing_assumed": false,
        "instruction_en": "Once daily after lunch", "instruction_ml": "ദിവസവും ഒരു തവണ ഉച്ചഭക്ഷണത്തിന് ശേഷം",
        "purpose_en": "Helps prevent blood clots", "purpose_ml": "രക്തം കട്ടപിടിക്കുന്നത് തടയാൻ സഹായിക്കുന്നു",
        "duration": "Continue"}}
    ]}}

    RULES:
    1. Use ONLY medicines in the discharge prescription / medicines-at-discharge list.
       If several documents list medicines, use the most recent discharge prescription.
       Do NOT add medicines that appear only on a pharmacy bill.
    2. Make ONE entry per time of day the medicine is taken. "slot" must be one of:
       morning, afternoon, evening, night, unclear.
       - after breakfast / morning -> morning; after lunch / noon -> afternoon; evening -> evening;
         at night / bedtime / after dinner -> night.
       - If only a frequency is written without times: once daily -> morning; twice daily -> morning and night;
         three times daily -> morning, afternoon and night. Set "timing_assumed": true for these.
       - If you cannot tell at all, use "unclear" with "timing_assumed": true.
    3. Copy strength, dose and duration exactly as written. Use "" for dose if not written. Never invent or change amounts.
    4. instruction_en: short how-to-take text as written. instruction_ml: the same in Malayalam.
    5. purpose_en: what the medicine is commonly used for, in 3 to 8 simple words. purpose_ml: the same in Malayalam.
    6. Keep medicine names in English letters.
    7. If there are no medicines, return {{"doses": []}}.

    MEDICAL REPORTS:
    {report_text[:REPORT_LIMIT]}

    PHARMACY BILLS (for reference only, do not schedule bill-only items):
    {bill_text[:BILL_LIMIT]}
    """
    try:
        raw = generate(prompt, json_mode=True)
    except Exception as e:
        print(f"[schedule] Gemini error: {e}")
        return [], friendly_error(e), False

    try:
        data = parse_json(raw)
        items = data.get("doses", []) if isinstance(data, dict) else data
    except Exception as e:
        print(f"[schedule] Bad JSON: {e}")
        return [], "Couldn't read the schedule from the AI. Please try again.", False

    doses = []
    for item in items:
        if not isinstance(item, dict) or not item.get("medicine"):
            continue
        slot = str(item.get("slot", "unclear")).lower().strip()
        if slot not in VALID_SLOTS:
            slot = "unclear"
        doses.append({
            "medicine": str(item.get("medicine", "")),
            "strength": str(item.get("strength", "") or ""),
            "dose": str(item.get("dose", "") or ""),
            "slot": slot,
            "timing_assumed": bool(item.get("timing_assumed", False)),
            "instruction_en": str(item.get("instruction_en", "") or ""),
            "instruction_ml": str(item.get("instruction_ml", "") or ""),
            "purpose_en": str(item.get("purpose_en", "") or ""),
            "purpose_ml": str(item.get("purpose_ml", "") or ""),
            "duration": str(item.get("duration", "") or ""),
        })

    if not doses:
        return [], "No medicines were found in the reports to schedule.", False
    print(f"[schedule] {len(doses)} doses")
    return doses, "", True


# ======================================================
# 4a. Exercises written in the reports (for the camera exercise coach)
# ======================================================
# Movements the camera coach can check. Anything else is "guided" (steps + timer only).
EXERCISE_MOVES = {"arm_raise", "elbow_bend", "sit_to_stand", "knee_extension", "marching", "guided"}
EXERCISE_SIDES = {"left", "right", "both"}


def _int_or_none(value, low, high):
    try:
        n = int(float(str(value).strip()))
    except (TypeError, ValueError):
        return None
    return n if low <= n <= high else None


def generate_exercises(report_text: str):
    """Returns (exercises, restrictions, message, ok). Only exercises written in the reports."""
    prompt = f"""
    You read a patient's own medical documents and list ONLY the exercises, physiotherapy
    or physical activity that the documents tell the patient to do at home.
    Return ONLY JSON in exactly this shape:
    {{"exercises": [
      {{"name_en": "Shoulder raise", "name_ml": "തോൾ ഉയർത്തൽ",
        "move": "arm_raise", "side": "both",
        "reps": 10, "sets": 2, "hold_seconds": null, "minutes": null,
        "frequency_en": "Twice a day", "frequency_ml": "ദിവസം രണ്ടു തവണ",
        "steps_en": ["Stand straight", "Slowly lift both arms forward up to shoulder height", "Lower slowly"],
        "steps_ml": ["നേരെ നിൽക്കുക", "രണ്ട് കൈകളും സാവധാനം തോളിന്റെ ഉയരം വരെ ഉയർത്തുക", "സാവധാനം താഴ്ത്തുക"],
        "caution_en": "Stop if you feel chest pain or dizziness", "caution_ml": "നെഞ്ചുവേദനയോ തലകറക്കമോ തോന്നിയാൽ നിർത്തുക",
        "source": "exact short quote from the report"}}
    ],
    "restrictions_en": ["No heavy lifting for 1 week"],
    "restrictions_ml": ["ഒരാഴ്ചത്തേക്ക് ഭാരം ഉയർത്തരുത്"]}}

    RULES:
    1. Include ONLY activities the documents actually advise (physiotherapy exercises, home exercises,
       walking advice, breathing exercises, etc.). Never invent or suggest new exercises.
       "source" must be a short exact quote from the documents.
    2. "move" tells the app's camera coach which movement to check. Use exactly one of:
       - "arm_raise": lifting the arm(s) forward or sideways above shoulder level (shoulder flexion/abduction)
       - "elbow_bend": bending and straightening the elbow (biceps curl, elbow flexion)
       - "sit_to_stand": standing up from a chair and sitting down, squats, mini squats
       - "knee_extension": sitting and straightening the knee (quadriceps / knee extension)
       - "marching": lifting the knees one at a time while standing or sitting (marching on the spot, hip flexion)
       - "guided": anything else (walking, breathing exercises, ankle pumps, neck exercises, cycling...)
    3. "side": "left", "right" or "both" (use "both" if not written).
    4. reps, sets, hold_seconds and minutes: numbers ONLY if written in the documents, otherwise null.
       Never invent amounts.
    5. steps: 2 to 5 short, simple, safe steps that describe the movement as written. Malayalam versions in "_ml".
    6. restrictions: activity limits written in the documents (no lifting, no driving, avoid strenuous
       exercise...). Copy them in simple words. Empty list if none.
    7. If the documents say to avoid all exercise, return no exercises and put that in restrictions.
    8. If nothing is advised, return {{"exercises": [], "restrictions_en": [], "restrictions_ml": []}}.

    MEDICAL REPORTS:
    {report_text[:REPORT_LIMIT]}
    """
    try:
        raw = generate(prompt, json_mode=True)
    except Exception as e:
        print(f"[exercises] Gemini error: {e}")
        return [], [], [], friendly_error(e), False

    try:
        data = parse_json(raw)
        if not isinstance(data, dict):
            data = {"exercises": data}
    except Exception as e:
        print(f"[exercises] Bad JSON: {e}")
        return [], [], [], "Couldn't read the exercises from the AI. Please try again.", False

    def text_list(value):
        if not isinstance(value, list):
            return []
        return [str(v).strip() for v in value if str(v or "").strip()][:6]

    exercises = []
    for item in data.get("exercises", []) or []:
        if not isinstance(item, dict) or not (item.get("name_en") or item.get("name_ml")):
            continue
        move = str(item.get("move", "guided")).lower().strip()
        if move not in EXERCISE_MOVES:
            move = "guided"
        side = str(item.get("side", "both")).lower().strip()
        if side not in EXERCISE_SIDES:
            side = "both"
        exercises.append({
            "name_en": str(item.get("name_en") or item.get("name_ml") or ""),
            "name_ml": str(item.get("name_ml") or item.get("name_en") or ""),
            "move": move,
            "side": side,
            "reps": _int_or_none(item.get("reps"), 1, 100),
            "sets": _int_or_none(item.get("sets"), 1, 10),
            "hold_seconds": _int_or_none(item.get("hold_seconds"), 1, 120),
            "minutes": _int_or_none(item.get("minutes"), 1, 180),
            "frequency_en": str(item.get("frequency_en") or ""),
            "frequency_ml": str(item.get("frequency_ml") or ""),
            "steps_en": text_list(item.get("steps_en")),
            "steps_ml": text_list(item.get("steps_ml")),
            "caution_en": str(item.get("caution_en") or ""),
            "caution_ml": str(item.get("caution_ml") or ""),
            "source": str(item.get("source") or ""),
        })

    restrictions_en = text_list(data.get("restrictions_en"))
    restrictions_ml = text_list(data.get("restrictions_ml"))
    print(f"[exercises] {len(exercises)} exercises, {len(restrictions_en)} restrictions")
    return exercises[:8], restrictions_en, restrictions_ml, "", True


# ======================================================
# 4c. Overall progress report for the doctor (all tools together)
# ======================================================
def generate_progress_report(facts: dict):
    """facts: everything the patient recorded in Neutrix for one issue. Returns (markdown, ok)."""
    data = json.dumps(facts, ensure_ascii=False, indent=1)[:60000]
    prompt = f"""
    You write a short, factual PATIENT PROGRESS REPORT for a doctor, from the home-care records a patient
    kept in the Neutrix app after hospital discharge. Write in clear clinical English that a busy doctor
    can read in two minutes.

    STRICT RULES:
    - Use ONLY the data below. Never invent readings, dates, medicines or events.
    - Do NOT diagnose and do NOT recommend treatment changes. You may point out what may need the doctor's attention.
    - If something was not recorded, say "Not recorded" in that section (one line). Do not pad.
    - Quote numbers exactly. Give date ranges. Keep medicine names as written.
    - Flag safety concerns clearly with "⚠️" (e.g. danger symptoms, very high/low readings, many missed doses,
      missed follow-up dates). Normal adult reference points you may use for flagging only: temperature ≥ 100.4 °F,
      BP ≥ 140/90 or < 90/60, fasting sugar ≥ 180 or < 70 mg/dL.

    FORMAT (Markdown, exactly these sections, in this order):
    ## 1. Snapshot
    A 3–5 line overview: patient, issue, discharge/diagnosis in one line, period covered by the records.
    ## 2. Key points for the doctor
    3–7 bullets, most important first (⚠️ flags first).
    ## 3. Medicine adherence
    A table: Medicine | Doses scheduled | Taken | Missed | Adherence %. Then one line on the pattern (e.g. evening doses missed most).
    ## 4. Home readings
    A table of the readings (date, temp, BP, sugar, weight) — summarise ranges if there are many — then the trend in 1–3 bullets.
    ## 5. Symptoms reported
    Bullets with dates.
    ## 6. Exercise and rehabilitation
    What was prescribed vs what was done (sessions, reps, active days), and activity limits written in the reports.
    ## 7. Changes in reports
    What the newer reports showed compared with earlier ones (if any).
    ## 8. Follow-up visits and tests
    Upcoming and possibly missed check-ups with dates.
    ## 9. Messages already sent to the doctor
    Dates and a one-line gist of each.
    ## 10. Data notes
    One or two lines on what was not recorded or may be incomplete.

    PATIENT RECORDS (JSON):
    {data}
    """
    try:
        text = generate(prompt)
    except Exception as e:
        print(f"[progress] Gemini error: {e}")
        return friendly_error(e), False
    text = re.sub(r"^```(?:markdown|md)?\s*|\s*```$", "", (text or "").strip())
    return text, bool(text)


# ======================================================
# 4b. Compare a new report with earlier ones ("My Improvements")
# ======================================================
def compare_reports(previous_text: str, new_docs: list, language: str):
    """Returns (new_text, comparison_markdown, ok)."""
    print(f"[compare] {len(new_docs)} new report(s)")
    try:
        new_text, problems = combine_documents(new_docs, "NEW REPORT")
    except Exception as e:
        return "", friendly_error(e), False
    if not new_text.strip():
        details = "; ".join(problems) or "No readable text was found."
        return "", f"The new report could not be read: {details}. Please upload a clear PDF, or photos of each page taken in good light.", False

    problem_note = ""
    if problems:
        problem_note = "Some new files could not be read. Mention this briefly: " + "; ".join(problems)

    prompt = f"""
    You are Neutrix, a careful assistant that helps a patient understand how their health has changed.
    Compare the patient's EARLIER reports with their NEW report(s). Write everything in {language}, in simple words.

    STRICT RULES:
    1. Use ONLY values and statements written in the reports. Never invent a value, unit, date or result.
    2. When you compare a value, quote it exactly with units, old first: for example "**HbA1c**: 8.2% (10-10-2026) → 7.1% (20-10-2026)".
    3. If a test appears in only one of the reports, say it cannot be compared yet.
    4. Use careful, hedging words ("seems", "appears", "may suggest"). Do not diagnose.
    5. Never tell the patient to start, stop or change a medicine.
    6. If the patient's name in the new report is different from the earlier reports, warn about it at the very top.
    7. If the reports are about completely different things, say so clearly instead of forcing a comparison.

    Use these markers: ✅ improved, ⚠️ needs attention, ➖ about the same.

    OUTPUT FORMAT (Markdown, write the headings in {language} too):
    ## Overall Progress
    2 to 3 short sentences on the general direction.

    ## What Improved
    Bullet points with ✅, using the "old → new" format, plus a few simple words on what this usually means.

    ## Needs Attention
    Bullet points with ⚠️ for anything that seems worse or is still outside the usual range written in the report.

    ## About the Same
    Bullet points with ➖.

    ## Medicine Changes
    Only if the new report lists medicines differently from before. Otherwise say there are no medicine changes written.

    ## Questions to Ask Your Doctor
    3 to 5 short questions about these changes.

    End with one line saying that only their doctor can explain what these changes mean for their treatment.

    {problem_note}

    EARLIER REPORTS:
    {previous_text[:REPORT_LIMIT]}

    NEW REPORT(S):
    {new_text[:REPORT_LIMIT // 2]}
    """
    try:
        comparison = generate(prompt)
        print("[compare] Gemini replied.")
        return new_text, comparison, True
    except Exception as e:
        print(f"[compare] Gemini error: {e}")
        return new_text, friendly_error(e), False


# ======================================================
# 5. Translation (summary, plans, chat)
# ======================================================
def translate_markdown(text: str, target_language: str):
    prompt = f"""
    Translate the text below into {target_language}.
    - Keep ALL Markdown formatting exactly (headings, bullet points, bold, tables, emojis).
    - Keep medicine names, strengths, doses, numbers, dates and phone numbers exactly as they are, in English letters and digits.
    - Do not add, remove or change any information. Do not add notes.
    - Output only the translated text.

    TEXT:
    {text}
    """
    try:
        return generate(prompt), True
    except Exception as e:
        print(f"[translate] Gemini error: {e}")
        return friendly_error(e), False


# ======================================================
# 6. Chat ("Ask Neutrix", bottom-right on every page)
# ======================================================
SITE_GUIDE = """
About Neutrix itself (use these facts exactly; never make up people, roles, companies or history):
- Neutrix Health was built by Team Neutrinos: Lingesh, Ajay, Bobby and Adam. They are shown with their
  photos in "Built by Team Neutrinos" on the website's home page (home.html#team). No one else built it.
- If asked about the team's roles, ages, school or anything not written here, say you don't know those details and
  suggest the home page or the Report button to ask the team. Never invent names or job titles.

NEUTRIX HEALTH — WHAT THE WEBSITE HAS AND HOW TO USE IT (use this to give step-by-step help)

General
- Website (home page): Sign In / Sign Up at the top right (Google or email + password). After signing in, the
  profile picture menu (top right) has: My Dashboard, My Patient Profile, Sign Out (and Admin Access for admins only).
- Top bar on every page: 🌙 Dark Mode / ☀️ Light Mode, 🌐 മലയാളം / English (language), ⚑ Report (tell the team about a
  problem; type a message, then Send or Cancel). The website asks for a 1–5 star rating now and then (skippable).
- Everything is saved to the person's account and works on any phone or computer they sign in with.
- This chat (💬 bottom right): type or use 🎤 voice typing; 🗑 clears the chat. It cannot click or change anything
  for the user; it explains what to do.

My Medical Issues (first page after signing in)
- Each health problem is a separate "medical issue" with its own reports, plans and history.
- + Add Medical Issue → fill title (and date, hospital/doctor, notes) → Save. Open → goes to that issue's Dashboard.
  ✏ Edit and the delete button are on each issue card. New accounts fill the Patient Profile first.

Patient Profile (profile picture menu → My Patient Profile)
- Step 1 Patient Information: name, age, gender, blood group, phone, email (required), photo (📷 Take photo or Upload).
  Press Next. Step 2 Medical Baseline: condition, allergies (quick-add chips), regular medicines. Press Next.
  Step 3 Caregiver & Support (optional): name, phone, email, summary language. Press ✓ Save Profile.
  Also: Print Recovery ID card, Print Chart, Reset Form.

Dashboard (inside an issue) — tools as tiles:
1. AI Discharge Summary: upload PDFs or photos of each page (drag & drop, browse, or 📷 Take photo / Take another page)
   for medical reports, and optional pharmacy bills. The AI checks every photo is clear; unclear photos show ⚠ with
   📷 Retake / 🔁 Replace. Then press Explain My Report. Later: add more files to update the summary, or add a newer
   report and press Compare to see what changed. Scanned PDFs are read too.
2. AI Patient Reports Portal: the summary in plain words and every earlier version. 🖼 Show visual representation
   (only when a report has pictures like an X-ray, scan or ECG): the picture with numbered labels and an AI explanation.
3. Medicine Plan & Schedule: each medicine explained; Daily Schedule: tick each dose after taking it, ◀ ▶ to see
   other days, 7-day overview, ⬇ download the intake report (PDF), and 📅 Add to my calendar: set the time for
   morning/afternoon/evening/night, then "Add … reminder" (Google Calendar, press Save there, one per time) or
   "Add all reminders (.ics)" (iPhone: tap Add All). Each reminder has a link back to tick the dose.
4. Upcoming Check-ups: follow-up visits and tests with dates. 📅 Add check-ups to my calendar: Google Calendar (one
   button per check-up, press Save there) or iPhone/other calendars (.ics, tap Add All); reminder the day before.
5. My Improvements: appears after a newer report was compared; shows what changed.
6. Exercise: appears ONLY if the reports advise exercises. Start with camera → allow the camera → stand 2–3 steps back
   so the whole body is visible → the camera draws dots/lines on the joints, counts reps, gives tips (voice on/off,
   switch camera, pause, finish); rests between sets. Exercises the camera can't check (walking, breathing) have
   steps + a timer + Mark as done. History of the last 7 days and a downloadable exercise report (PDF).
7. Recovery Tracker: log temperature, BP, sugar, weight, symptoms and whether medicines were taken → Save Recovery
   Details. Danger signs (chest pain, difficulty breathing, fainting, severe bleeding...) show an urgent warning.
   Your recovery history: tap a day of the last 7 days to see its readings; 📥 Download Recovery Report (PDF)
   with every reading and symptom.
8. Ask Doctor (called Doctor Brief before): prepare a clear message about symptoms/readings and send it to the doctor's email.
9. Download Overall Progress: ✨ Create report → AI writes one report for the doctor (with the patient's name, age,
   phone and email) from everything recorded
   (medicines, readings, symptoms, exercise, report changes) → ⬇ Download PDF. Update it when there are new records.
- Tiles 2–4 unlock after the first AI Discharge Summary.

What Neutrix does NOT do: no diagnosis or prescriptions, no appointment booking, no push notifications (only the
calendar reminders), it cannot call anyone. Privacy: medical records are visible only to the account owner; reports
are read by Google Gemini; the Neutrix team sees only email, phone, gender and feedback.
Emergencies in India: 112 (emergency) or 108 (ambulance), or the nearest hospital emergency department.
"""


LAST_CHAT_INFO = {}
_SEARCH_OFF_UNTIL = [0.0]     # after a quota error, don't try search again for a while

NO_SEARCH_NOTE = """
    IMPORTANT: Google Search is NOT available for this answer and you have no internet access right now.
    For live or current information (weather, news, today's prices, opening hours, outbreaks, latest guidelines)
    do NOT guess or invent anything: say you can't check live information right now and suggest where to look
    (for example the official website or the hospital). General, well-known facts are fine.
"""


def _plain_answer(prompt: str, reason: str):
    LAST_CHAT_INFO.update(model="no-search", searched=False, queries=[], sources=0, reason=reason[:200])
    return generate(prompt + NO_SEARCH_NOTE), []


def _grounded_generate(prompt: str):
    """Answer with Google Search available (for questions that need outside or current information).
    Returns (text, sources). Falls back to a normal answer (told it has no internet) if search is not available."""
    if time.time() < _SEARCH_OFF_UNTIL[0]:
        return _plain_answer(prompt, "search paused after a quota error")
    try:
        tool = types.Tool(google_search=types.GoogleSearch())
        config = types.GenerateContentConfig(tools=[tool])
    except Exception as e:
        return _plain_answer(prompt, f"search tool not available: {e}")
    last = None
    quota_hits = 0
    for model in MODELS:
        try:
            response = client.models.generate_content(model=model, contents=prompt, config=config)
            text = response.text or ""
            sources, queries = [], []
            for cand in (getattr(response, "candidates", None) or []):
                meta = getattr(cand, "grounding_metadata", None)
                if not meta:
                    continue
                queries += list(getattr(meta, "web_search_queries", None) or [])
                for chunk in (getattr(meta, "grounding_chunks", None) or []):
                    web = getattr(chunk, "web", None)
                    uri = getattr(web, "uri", None) if web else None
                    if uri and not any(x["url"] == uri for x in sources):
                        title = getattr(web, "title", "") or getattr(web, "domain", "") or "Source"
                        sources.append({"title": title, "url": uri})
            LAST_CHAT_INFO.update(model=model, searched=bool(queries or sources), queries=queries[:3], sources=len(sources))
            print(f"[ok] Answered by {model} (searched: {bool(queries)}, {len(sources)} sources)")
            return text, sources[:5]
        except Exception as e:
            last = e
            msg = str(e)
            if is_quota_error(msg):
                quota_hits += 1
                if quota_hits >= 2:      # search quota is per project: stop trying other models
                    break
                continue
            if "404" in msg or "NOT_FOUND" in msg or "503" in msg or "UNAVAILABLE" in msg or "not supported" in msg.lower():
                continue
            break
    print(f"[ask] search unavailable ({last}); answering without it")
    if last is not None and is_quota_error(str(last)):
        _SEARCH_OFF_UNTIL[0] = time.time() + 15 * 60
    return _plain_answer(prompt, str(last))


def answer_question(question: str, report_text: str, history: list, language: str,
                    app_context: str = "", page: str = "") -> str:
    history_text = "\n".join(
        f"{m['role'].upper()}: {m['text']}" for m in history[-8:]
    )

    prompt = f"""
    You are Neutrix Assistant, the friendly helper inside the Neutrix Health website (a post-discharge patient portal).
    Reply in {language}. Talk like a kind, clear human, not a leaflet.

    HOW TO REPLY
    - Match the length to the message. A greeting or small talk ("hi", "thanks", "ok") gets ONE or TWO short friendly
      sentences (for example offer 2–3 things you can help with), with NO headings, NO bullet lists and NO disclaimers.
      Never start by summarising their documents unless they ask.
    - Simple questions get a short direct answer (2–5 sentences). Use bullets only when listing steps or several items.
      Use **bold** for medicine names and button names. Use at most one small "###" heading, only in long answers.
    - Questions about the website ("how do I…", "where is…"): give short numbered steps using the exact button and page
      names from the guide below. You cannot click or change anything yourself; say what to tap. If something is not
      possible in Neutrix, say so and suggest what they can do instead.
    - Questions about their own data: use the PATIENT DATA and REPORTS below (summary, medicines, today's doses,
      readings, exercises, check-ups, changes). Quote values and dates exactly. If something isn't recorded, say so.
    - Questions needing outside or current information (news, general facts, a hospital, a medicine not in their
      reports, guidelines): you may use Google Search. Keep it short and factual.

    CHARTS (visual representation)
    - If the user asks for a chart, graph, trend or other visual of THEIR data (BP, sugar, temperature, weight,
      doses taken, exercise sessions...), add ONE block exactly like this (valid JSON, numbers only from PATIENT DATA):
      ```chart
      {{"type": "line", "title": "Blood pressure", "unit": "mmHg", "labels": ["27 Oct", "28 Oct"],
        "series": [{{"name": "Systolic", "values": [150, 142]}}, {{"name": "Diastolic", "values": [95, 90]}}]}}
      ```
      "type" is "line" (trends over time), "bar" (comparing amounts) or "pie" (parts of a whole, one series).
      Split BP like "150/95" into Systolic and Diastolic. Use null for a missing value. Then add 1–3 short sentences
      about what the chart shows (no diagnosis). Never invent numbers; if there is not enough data, say what is
      missing and how to record it (for example in the Recovery Tracker) instead of drawing a chart.
    - PATIENT DATA "report_pictures" lists the pictures found inside their reports (X-rays, scans, ECG strips...).
      If they ask to see one, or ask about a scan/X-ray that is in that list, show it with a block exactly like
      ```picture 1```
      (the number from the list; one block per picture, at most 3), then explain it in simple words using its
      explanation and labels (name the labelled parts). Never invent findings. If report_pictures is missing,
      say no pictures were found in their reports; they can also use the 🖼 Show visual representation button on
      the AI Patient Reports Portal or My Improvements page (it appears only when a report has pictures).

    MEDICAL SAFETY (always)
    1. Never give specific doses, mg/kg amounts, maximum daily amounts or dosing schedules beyond what their own
       report says. The right dose comes from the prescription label, doctor or pharmacist.
    2. Never tell them to start, stop or change a prescribed medicine; tell them to ask their doctor.
    3. Do not diagnose. Use careful words like "may", "can", "is often used for".
    4. ONLY if their message says they have emergency symptoms right now (chest pain, trouble breathing, severe
       allergic reaction, fainting, overdose, heavy bleeding), start by telling them to call 112 (emergency) or
       108 (ambulance) or go to the nearest hospital emergency department. Never give 911 or 999.
       Do NOT add emergency warnings or "I can't give medical advice" lines to ordinary messages.
    5. If you don't know or aren't sure, say so honestly. Don't guess medicine names.
    6. For medicine questions cover only what is relevant: what it's for, how it works simply, common and serious side
       effects, who should be careful, important interactions. Balanced, no "good/bad" labels.

    {SITE_GUIDE}

    THE USER IS ON THIS PAGE NOW: {page or "unknown"}

    PATIENT DATA SAVED IN NEUTRIX (JSON, may be empty):
    {app_context[:20000]}

    PATIENT'S UPLOADED REPORTS (may be empty):
    {report_text[:REPORT_LIMIT]}

    RECENT CONVERSATION:
    {history_text}

    USER'S MESSAGE:
    {question}
    """

    try:
        answer, sources = _grounded_generate(prompt)
        answer = (answer or "").strip()
        if sources:
            label = "ഉറവിടങ്ങൾ" if language == "Malayalam" else "Sources"
            links = "\n".join(f"- [{s['title']}]({s['url']})" for s in sources)
            answer += f"\n\n**{label}:**\n{links}"
        print("[ask] Gemini replied.")
        return answer
    except Exception as e:
        print(f"[ask] Gemini error: {e}")
        return BUSY_MESSAGE if is_busy_error(e) else f"Sorry, I couldn't answer right now: {e}"


