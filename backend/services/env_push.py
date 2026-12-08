"""
Weather and air-quality alerts as phone push, so they arrive even when the app is closed.

- The app saves the person's town (2 decimal places, never the exact address), their condition keys and
  language at envWatch/{uid} through POST /api/env/watch (the server writes it; nothing else is stored).
- Every 30 minutes (the GitHub Actions sweep), between 6:30 AM and 9:30 PM India time, the server checks
  Open-Meteo for each saved town and sends the same alerts the app shows (same rules as frontend/nx-env.js).
- Once a day per kind (air, heat, humid, cold); again only if it gets worse (amber -> red).
"""
import json
import time
import urllib.request
from datetime import datetime

from services import admin_tools
from services.push import IST, _db, _once, _tokens, send, verify_user

KNOWN = {"lungs", "heart", "hf", "stroke", "kidney", "diabetes", "bp"}


def watch(id_token: str, body: dict) -> dict:
    uid = verify_user(id_token)
    db = _db()
    ref = db.collection("envWatch").document(uid)
    lat, lon = body.get("lat"), body.get("lon")
    if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)) or not (-90 <= lat <= 90 and -180 <= lon <= 180):
        ref.delete()
        return {"watching": False}
    keys = sorted({str(k) for k in (body.get("keys") or []) if str(k) in KNOWN})
    ref.set({"lat": round(float(lat), 2), "lon": round(float(lon), 2), "keys": keys,
             "ml": bool(body.get("ml")), "at": time.time()})
    return {"watching": True}


def _get(url: str):
    with urllib.request.urlopen(url, timeout=12) as r:
        return json.loads(r.read().decode())


def _weather(lat: float, lon: float) -> dict:
    w = _get(f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature"
             f"&daily=temperature_2m_max,apparent_temperature_max,temperature_2m_min&timezone=auto&forecast_days=1")
    try:
        a = _get(f"https://air-quality-api.open-meteo.com/v1/air-quality?latitude={lat}&longitude={lon}&current=us_aqi,pm2_5&timezone=auto")
    except Exception:
        a = None
    cur, daily = w.get("current") or {}, w.get("daily") or {}
    first = lambda k: (daily.get(k) or [None])[0]
    return {"temp": cur.get("temperature_2m"), "feels": cur.get("apparent_temperature"), "hum": cur.get("relative_humidity_2m"),
            "feelsMax": first("apparent_temperature_max"), "min": first("temperature_2m_min"),
            "aqi": (a or {}).get("current", {}).get("us_aqi") if a else None}


def _aqi_word(v, L):
    if v <= 50: return L("Good", "നല്ലത്")
    if v <= 100: return L("Moderate", "മിതം")
    if v <= 150: return L("Unhealthy for sensitive people", "സെൻസിറ്റീവ് ആളുകൾക്ക് ദോഷകരം")
    if v <= 200: return L("Unhealthy", "ദോഷകരം")
    return L("Very unhealthy", "വളരെ ദോഷകരം")


def alerts(d: dict, keys: set, ml: bool) -> list:
    """Same rules as nx-env.js alerts()."""
    L = (lambda en, m: m) if ml else (lambda en, m: en)
    out = []
    lung_heart = bool(keys & {"lungs", "heart", "hf", "stroke"})
    heat_risk = bool(keys & {"heart", "hf", "kidney", "diabetes", "stroke", "bp"})
    why = []
    if "lungs" in keys: why.append(L("your lungs", "നിങ്ങളുടെ ശ്വാസകോശം"))
    if keys & {"heart", "hf"}: why.append(L("your heart", "നിങ്ങളുടെ ഹൃദയം"))
    if "stroke" in keys: why.append(L("your stroke recovery", "സ്ട്രോക്കിൽ നിന്നുള്ള വീണ്ടെടുപ്പ്"))
    if "kidney" in keys: why.append(L("your kidneys", "നിങ്ങളുടെ വൃക്കകൾ"))
    if "diabetes" in keys: why.append(L("your diabetes", "നിങ്ങളുടെ പ്രമേഹം"))
    for_you = L(f" (because of {', '.join(why)})", f" ({', '.join(why)} കാരണം)") if why else ""

    aqi = d.get("aqi")
    if aqi is not None and (aqi > 150 or (aqi > 100 and lung_heart)):
        word = _aqi_word(aqi, L)
        out.append({"level": "red" if aqi > 150 else "amber", "icon": "😷",
                    "title": L(f"Air quality is {word.lower()} today (AQI {round(aqi)})", f"ഇന്ന് വായു ഗുണനിലവാരം {word} (AQI {round(aqi)})"),
                    "text": L(f"Consider skipping the outdoor walk today and walking indoors instead{for_you}. Keep windows closed when the air is smoky."
                              + (" Keep your inhaler with you." if "lungs" in keys else ""),
                              f"ഇന്ന് പുറത്തെ നടത്തം ഒഴിവാക്കി വീട്ടിനുള്ളിൽ നടക്കുന്നത് പരിഗണിക്കുക{for_you}. പുക ഉള്ളപ്പോൾ ജനലുകൾ അടച്ചിടുക."
                              + (" ഇൻഹേലർ കൂടെ കരുതുക." if "lungs" in keys else ""))})
    feels = max(d.get("feels") if d.get("feels") is not None else -99, d.get("feelsMax") if d.get("feelsMax") is not None else -99)
    temp, hum = d.get("temp") or 0, d.get("hum") or 0
    if feels >= 41 or (feels >= 38 and heat_risk):
        fluids = (L(" Drink water, but keep to the daily fluid limit your doctor gave you for heart failure.", " വെള്ളം കുടിക്കുക, പക്ഷേ ഹാർട്ട് ഫെയിലറിന് ഡോക്ടർ പറഞ്ഞ ദിവസ പരിധി പാലിക്കുക.") if "hf" in keys
                  else L(" Drink water as your doctor advised for your kidneys.", " വൃക്കകൾക്ക് ഡോക്ടർ പറഞ്ഞ അളവിൽ വെള്ളം കുടിക്കുക.") if "kidney" in keys
                  else L(" Drink water through the day.", " ദിവസം മുഴുവൻ വെള്ളം കുടിക്കുക."))
        out.append({"level": "red" if feels >= 41 else "amber", "icon": "🥵",
                    "title": L(f"Very hot today: feels like {round(feels)}°C", f"ഇന്ന് വളരെ ചൂട്: {round(feels)}°C പോലെ"),
                    "text": L(f"Walk early in the morning or after sunset, and rest in the shade{for_you}.", f"രാവിലെ നേരത്തെയോ സൂര്യാസ്തമയത്തിന് ശേഷമോ നടക്കുക, തണലിൽ വിശ്രമിക്കുക{for_you}.")
                    + fluids + L(" Dizziness, confusion or chest pain in the heat needs help at once.", " ചൂടിൽ തലകറക്കം, ആശയക്കുഴപ്പം, നെഞ്ചുവേദന ഉണ്ടെങ്കിൽ ഉടൻ സഹായം തേടുക.")})
    elif hum >= 80 and temp >= 31 and heat_risk:
        out.append({"level": "amber", "icon": "💧",
                    "title": L(f"Hot and humid today ({round(temp)}°C, {round(hum)}% humidity)", f"ഇന്ന് ചൂടും ഈർപ്പവും ({round(temp)}°C, {round(hum)}%)"),
                    "text": L(f"Sweat cools you less in humid air. Keep walks short and slow, and rest if you feel tired or dizzy{for_you}.",
                              f"ഈർപ്പമുള്ള വായുവിൽ ശരീരം തണുക്കുന്നത് കുറവാണ്. നടത്തം ചെറുതാക്കുക, ക്ഷീണം തോന്നിയാൽ വിശ്രമിക്കുക{for_you}.")})
    mn = d.get("min")
    if mn is not None and mn <= 10 and keys & {"heart", "hf", "bp", "stroke"}:
        out.append({"level": "amber", "icon": "🧣", "title": L(f"Cold morning ({round(mn)}°C)", f"തണുത്ത രാവിലെ ({round(mn)}°C)"),
                    "text": L(f"Cold can raise blood pressure and strain the heart. Dress warmly and walk later in the day{for_you}.",
                              f"തണുപ്പ് രക്തസമ്മർദ്ദം കൂട്ടാം. ചൂടുള്ള വസ്ത്രം ധരിച്ച് പകൽ വൈകി നടക്കുക{for_you}.")})
    return out


def sweep() -> dict:
    """Called from push.sweep() every 30 minutes."""
    now = datetime.now(IST)
    mins = now.hour * 60 + now.minute
    if mins < 6 * 60 + 30 or mins > 21 * 60 + 30:      # nobody gets woken up at night
        return {"env_sent": 0, "env_quiet": True}
    day = now.strftime("%Y-%m-%d")
    db = _db()
    cache, sent, started = {}, 0, time.time()
    for doc in db.collection("envWatch").stream():
        if time.time() - started > 80:                  # stay inside the sweep's time limit; the rest go next round
            break
        w = doc.to_dict() or {}
        if time.time() - (w.get("at") or 0) > 30 * 86400 or not _tokens(db, doc.id):
            continue                                    # app not opened for a month, or no phone to send to
        where = (w.get("lat"), w.get("lon"))
        try:
            if where not in cache:
                cache[where] = _weather(*where)
            d = cache[where]
        except Exception as e:
            print(f"[env] weather failed: {e}")
            continue
        for a in alerts(d, set(w.get("keys") or []), bool(w.get("ml"))):
            key = f"env|{day}|{a['icon']}|{a['level']}"
            if _once(db, f"env_{doc.id}", key):
                sent += send(db, doc.id, f"{a['icon']} {a['title']}", a["text"], key, "care.html#careEnv")
    return {"env_sent": sent}
