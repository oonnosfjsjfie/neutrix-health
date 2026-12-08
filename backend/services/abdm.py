"""
ABDM (Ayushman Bharat Digital Mission) connection: groundwork for importing a patient's records from hospitals
linked to their ABHA. Switches on only when Neutrix has been registered and approved as a Health Information User
and the keys are set on the server:
    ABDM_CLIENT_ID, ABDM_CLIENT_SECRET
    ABDM_BASE (optional; default is the sandbox: https://dev.abdm.gov.in/api/hiecm; production: https://apis.abdm.gov.in/api/hiecm)
    ABDM_CM_ID (optional; "sbx" for the sandbox, "abdm" for production)
Until then nothing here is called by the apps except status().
The full flow after approval: ABHA verification -> consent request -> the patient approves in their ABHA app ->
hospitals send the records (encrypted, FHIR) to our callback URL -> decrypt and add them as reports.
"""
import json
import os
import time
import urllib.request

_session = {"token": None, "until": 0.0}


def gateway() -> str:
    return (os.getenv("ABDM_BASE") or "https://dev.abdm.gov.in/api/hiecm").rstrip("/")


def cm_id() -> str:
    return (os.getenv("ABDM_CM_ID") or "sbx").strip()


def configured() -> bool:
    return bool((os.getenv("ABDM_CLIENT_ID") or "").strip() and (os.getenv("ABDM_CLIENT_SECRET") or "").strip())


def session_token() -> str:
    """Gateway access token (kept until shortly before it runs out)."""
    if _session["token"] and time.time() < _session["until"]:
        return _session["token"]
    import uuid
    from datetime import datetime, timezone
    body = json.dumps({"clientId": os.getenv("ABDM_CLIENT_ID", "").strip(), "clientSecret": os.getenv("ABDM_CLIENT_SECRET", "").strip(),
                       "grantType": "client_credentials"}).encode()
    headers = {"Content-Type": "application/json", "REQUEST-ID": str(uuid.uuid4()), "X-CM-ID": cm_id(),
               "TIMESTAMP": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.") + f"{datetime.now(timezone.utc).microsecond // 1000:03d}Z"}
    req = urllib.request.Request(gateway() + "/gateway/v3/sessions", data=body, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=20) as r:
        d = json.loads(r.read().decode())
    _session["token"] = d.get("accessToken")
    _session["until"] = time.time() + max(60, int(d.get("expiresIn") or 600) - 60)
    return _session["token"]


def status() -> dict:
    if not configured():
        return {"configured": False, "message": "Not connected to ABDM yet (needs NHA registration and approval)."}
    try:
        session_token()
        return {"configured": True, "connected": True, "gateway": gateway()}
    except Exception as e:
        return {"configured": True, "connected": False, "message": str(e)[:160]}
