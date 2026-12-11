"""Refill prices for the in-app medicine order.
For each medicine: the price per tablet from the person's own pharmacy bill when it is there, otherwise a typical
Indian MRP marked as an estimate, plus whether a cheaper generic (Jan Aushadhi) usually exists. Never invents a
brand the person does not take; prices are only a guide, the pharmacy confirms the final bill."""
from services.ai_engine import generate, parse_json


def refill_quote(medicines: list, bill_text: str = "") -> dict:
    meds = [{"name": str(m.get("name", ""))[:80], "strength": str(m.get("strength", ""))[:40]} for m in (medicines or [])[:20] if m.get("name")]
    if not meds:
        return {"items": []}
    prompt = f"""You help an Indian patient re-order their medicines. For each medicine below give the price of ONE tablet/capsule/unit in Indian rupees.
1. If the pharmacy bill below lists the medicine with a price, use the bill (unit price = amount / quantity) and set "source": "bill".
2. Otherwise give a typical current Indian MRP for one unit of a common brand of that medicine and strength, and set "source": "estimate".
3. "generic_price": typical price of one unit as a generic (e.g. Jan Aushadhi / PMBJP), or null if you are not sure.
4. Never change the medicine or strength. If you really cannot tell, use null for unit_price.
Return JSON only: {{"items": [{{"name": "...", "unit_price": 1.5, "source": "bill" | "estimate", "generic_price": 0.4, "unit": "tablet"}}]}} in the same order.

MEDICINES:
{meds}

PHARMACY BILL (may be empty):
{(bill_text or '')[:6000]}"""
    data = parse_json(generate(prompt, json_mode=True)) or {}
    out = []
    for i, m in enumerate(meds):
        it = (data.get("items") or [{}] * len(meds))[i] if i < len(data.get("items") or []) else {}
        def num(v):
            try:
                v = float(v)
                return round(v, 2) if 0 < v < 5000 else None
            except Exception:
                return None
        out.append({"name": m["name"], "unit_price": num(it.get("unit_price")), "source": "bill" if it.get("source") == "bill" else "estimate",
                    "generic_price": num(it.get("generic_price")), "unit": str(it.get("unit") or "tablet")[:20]})
    return {"items": out}
