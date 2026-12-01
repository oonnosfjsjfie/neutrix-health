"""
Food Checker: nutrients for a food that is not in the Neutrix food list (any dish, any country).

The AI only gives ESTIMATED values for one typical serving (per 100 g plus the serving size) and simple tags.
It never decides if the food is safe for the patient: the same Food Checker rules on the page (food-engine.js)
do that, exactly as for listed foods. The page marks these foods "AI estimate". No patient data is sent here.
"""
import json
import re

from google import genai
from google.genai import types

from services.ai_engine import MODELS
from services.body_map import _keys

PROMPT = """You are a nutrition database. Give typical nutrition values for this food as normally eaten:
"{food}"

Rules:
- If this is not a food or drink people eat, answer {{"food": false}}.
- Use standard food composition values (USDA FoodData Central, IFCT 2017 for Indian foods) for a typical home or
  restaurant recipe. Values are per 100 g (or 100 ml) AS EATEN. Never guess wildly; use the closest standard recipe.
- "serving_g": one normal serving in grams (or ml for drinks). "measure": that serving in plain words (e.g. "1 bowl", "1 glass").
- "added_sugar_g": added or free sugar only (sugar, jaggery, honey, syrups, fruit juice), not natural sugar in whole fruit or milk.
- "fluid_ml": the water/liquid part per 100 g if it is a drink, soup or gravy, else 0.
- "category": one of breakfast, rice (meals, noodles, bread, pasta), curry (curries, vegetables, salads), meat (meat, egg),
  fish (fish, seafood), dairy, snack, sweet, fruit, drink, extra (sauces, oils, spices).
- "texture": clear (clear liquid), liquid, soft, normal.
- "tags": only from this list, the ones that apply: fried, spicy, sour, citrus, coconut, redmeat, organ, purine_high, purine_med,
  vitK, oxalate, iron, calcium, pickle, salted, processed, phos_add, trans, caffeine, alcohol, carbonated, chocolate, grapefruit,
  mercury_high, mercury_mod, raw_animal, soft_cheese, sweet, juice, maida, potato, starfruit, bilimbi, raw_papaya, vitA_high.
- "allergens": only from: milk, egg, fish, shellfish, peanut, treenut, gluten, soy, sesame.
- "caffeine_mg": per serving.
- "name_en": the common English name. "name_ml": the name in Malayalam script.

Answer ONLY with JSON:
{{"food": true, "name_en": "", "name_ml": "", "category": "", "serving_g": 0, "measure": "", "texture": "",
 "per100": {{"kcal": 0, "protein_g": 0, "carbs_g": 0, "added_sugar_g": 0, "fat_g": 0, "sat_fat_g": 0, "fibre_g": 0,
 "sodium_mg": 0, "potassium_mg": 0, "phosphorus_mg": 0, "fluid_ml": 0}}, "tags": [], "allergens": [], "caffeine_mg": 0}}"""

TAGS = set("""fried spicy sour citrus coconut redmeat organ purine_high purine_med vitK oxalate iron calcium pickle salted processed
phos_add trans caffeine alcohol carbonated chocolate grapefruit mercury_high mercury_mod raw_animal soft_cheese sweet juice maida
potato starfruit bilimbi raw_papaya vitA_high""".split())
ALG = {"milk", "egg", "fish", "shellfish", "peanut", "treenut", "gluten", "soy", "sesame"}
CATS = {"breakfast", "rice", "curry", "meat", "fish", "dairy", "snack", "sweet", "fruit", "drink", "extra"}
# Upper limits per 100 g, so a broken answer can never show impossible numbers
LIMITS = {"kcal": 900, "p": 100, "c": 100, "s": 100, "f": 100, "sf": 100, "fib": 90, "na": 40000, "k": 30000, "ph": 2000, "fl": 100}


def _txt(v, n: int) -> str:
    return re.sub(r"\s+", " ", str(v or "")).strip()[:n]


def _num(v, hi: float) -> float:
    try:
        x = float(v)
    except Exception:
        return 0.0
    return round(min(max(x, 0.0), hi), 1)


def food_estimate(name: str) -> dict:
    name = _txt(name, 80)
    if len(name) < 2:
        return {"food": False}
    config = types.GenerateContentConfig(response_mime_type="application/json", temperature=0.0, max_output_tokens=800)
    last = None
    for key in _keys():
        client = genai.Client(api_key=key, http_options=types.HttpOptions(timeout=40_000))
        for model in ["gemini-3.1-flash-lite"] + [m for m in MODELS if m != "gemini-3.1-flash-lite"]:
            try:
                r = client.models.generate_content(model=model, contents=PROMPT.format(food=name.replace('"', "'")), config=config)
                raw = (r.text or "").strip()
                m = re.search(r"\{.*\}", raw, re.S)
                d = json.loads(m.group(0) if m else raw)
                if not isinstance(d, dict) or d.get("food") is False or str(d.get("food")).lower() == "false":
                    return {"food": False}
                p = d.get("per100") or {}
                n = {
                    "kcal": _num(p.get("kcal"), LIMITS["kcal"]), "p": _num(p.get("protein_g"), 100), "c": _num(p.get("carbs_g"), 100),
                    "s": _num(p.get("added_sugar_g"), 100), "f": _num(p.get("fat_g"), 100), "sf": _num(p.get("sat_fat_g"), 100),
                    "fib": _num(p.get("fibre_g"), 90), "na": _num(p.get("sodium_mg"), 40000), "k": _num(p.get("potassium_mg"), 30000),
                    "ph": _num(p.get("phosphorus_mg"), 2000), "fl": _num(p.get("fluid_ml"), 100),
                }
                n["s"] = min(n["s"], n["c"])
                n["sf"] = min(n["sf"], n["f"])
                cat = str(d.get("category") or "").strip().lower()
                tex = str(d.get("texture") or "").strip().lower()
                sv = _num(d.get("serving_g"), 1000) or 100
                en = _txt(d.get("name_en"), 60) or name
                food = {
                    "id": "ai_" + re.sub(r"[^a-z0-9]+", "_", en.lower()).strip("_")[:40],
                    "en": en, "ml": _txt(d.get("name_ml"), 60) or en, "al": name.lower(), "cat": cat if cat in CATS else "curry",
                    "g": max(5, sv), "m": [_txt(d.get("measure"), 30) or "1 serving", "ഒരു തവണ"], "n": n,
                    "tags": [t for t in (d.get("tags") or []) if t in TAGS][:12],
                    "alg": [a for a in (d.get("allergens") or []) if a in ALG],
                    "tex": tex if tex in ("clear", "liquid", "soft", "normal") else "normal",
                    "gi": None, "src": "AI", "caff": _num(d.get("caffeine_mg"), 600), "cu": "ai", "sw": [], "ai": True,
                }
                print(f"[food-estimate] {model}: {en}")
                return {"food": True, "item": food}
            except Exception as e:
                last = e
                msg = str(e)
                print(f"[food-estimate] {model}: {msg[:150]}")
                if "429" in msg or "RESOURCE_EXHAUSTED" in msg:
                    break
                continue
    raise RuntimeError(str(last))
