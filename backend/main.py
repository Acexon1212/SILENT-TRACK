import os
import secrets
from typing import Any

import httpx
import phonenumbers
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from phonenumbers import NumberParseException, PhoneNumberFormat, PhoneNumberType
from phonenumbers.geocoder import description_for_number
from phonenumbers.phonenumberutil import number_type as get_number_type
from phonenumbers.carrier import name_for_number

app = FastAPI(title="SILENT-TRACK API", version="0.1.0")

allowed_origins = [origin.strip() for origin in os.getenv("SILENT_TRACK_ALLOWED_ORIGINS", "https://acexon1212.github.io,http://localhost:8000,http://127.0.0.1:8000").split(",") if origin.strip()]
app.add_middleware(CORSMiddleware, allow_origins=allowed_origins, allow_credentials=False, allow_methods=["GET", "POST", "OPTIONS"], allow_headers=["Content-Type", "X-API-Key"])

API_KEY = os.getenv("SILENT_TRACK_API_KEY", "")
TRACCAR_BASE_URL = os.getenv("TRACCAR_BASE_URL", "").rstrip("/")
TRACCAR_USERNAME = os.getenv("TRACCAR_USERNAME", "")
TRACCAR_PASSWORD = os.getenv("TRACCAR_PASSWORD", "")


def require_api_key(x_api_key: str | None = Header(default=None)) -> None:
    if not API_KEY:
        raise HTTPException(status_code=503, detail="Backend API key is not configured")
    if not x_api_key or not secrets.compare_digest(x_api_key, API_KEY):
        raise HTTPException(status_code=401, detail="Invalid API key")


class PhoneAnalysisRequest(BaseModel):
    phone_number: str = Field(min_length=3, max_length=40)
    region: str | None = Field(default="NG", min_length=2, max_length=2)


def traccar_client() -> httpx.AsyncClient:
    if not (TRACCAR_BASE_URL and TRACCAR_USERNAME and TRACCAR_PASSWORD):
        raise HTTPException(status_code=503, detail="Traccar connection is not configured")
    return httpx.AsyncClient(
        base_url=TRACCAR_BASE_URL,
        auth=(TRACCAR_USERNAME, TRACCAR_PASSWORD),
        timeout=15.0,
        follow_redirects=False,
    )


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "silent-track-api"}


@app.post("/api/v1/phone/analyze", dependencies=[Depends(require_api_key)])
async def analyze_phone(payload: PhoneAnalysisRequest) -> dict[str, Any]:
    try:
        parsed = phonenumbers.parse(payload.phone_number, payload.region or None)
    except NumberParseException as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    valid = phonenumbers.is_valid_number(parsed)
    possible = phonenumbers.is_possible_number(parsed)
    kind = get_number_type(parsed)
    type_names = {
        PhoneNumberType.FIXED_LINE: "fixed_line",
        PhoneNumberType.MOBILE: "mobile",
        PhoneNumberType.FIXED_LINE_OR_MOBILE: "fixed_line_or_mobile",
        PhoneNumberType.TOLL_FREE: "toll_free",
        PhoneNumberType.PREMIUM_RATE: "premium_rate",
        PhoneNumberType.SHARED_COST: "shared_cost",
        PhoneNumberType.VOIP: "voip",
        PhoneNumberType.PERSONAL_NUMBER: "personal_number",
        PhoneNumberType.PAGER: "pager",
        PhoneNumberType.UAN: "uan",
        PhoneNumberType.VOICEMAIL: "voicemail",
    }
    region = phonenumbers.region_code_for_number(parsed)
    return {
        "is_valid": valid,
        "is_possible": possible,
        "international_format": phonenumbers.format_number(parsed, PhoneNumberFormat.INTERNATIONAL),
        "national_format": phonenumbers.format_number(parsed, PhoneNumberFormat.NATIONAL),
        "e164": phonenumbers.format_number(parsed, PhoneNumberFormat.E164),
        "region": region,
        "region_name": description_for_number(parsed, "en") or region,
        "number_type": type_names.get(kind, "unknown"),
        "carrier": name_for_number(parsed, "en") or None,
        "carrier_note": "Original-carrier metadata may be incomplete or outdated; number portability can change the current carrier.",
        "location_note": "Numbering metadata is not a live GPS location, subscriber identity or precise address.",
    }


@app.get("/api/v1/devices", dependencies=[Depends(require_api_key)])
async def get_devices() -> list[dict[str, Any]]:
    async with traccar_client() as client:
        response = await client.get("/api/devices")
        if response.status_code >= 400:
            raise HTTPException(status_code=502, detail="Traccar device request failed")
        data = response.json()
        # Return only non-sensitive inventory fields to the browser.
        return [
            {
                "id": item.get("id"),
                "name": item.get("name"),
                "uniqueId": item.get("uniqueId"),
                "status": item.get("status"),
            }
            for item in data
        ]


@app.get("/api/v1/positions", dependencies=[Depends(require_api_key)])
async def get_positions(device_id: int | None = None) -> list[dict[str, Any]]:
    params = {"deviceId": device_id} if device_id is not None else {}
    async with traccar_client() as client:
        response = await client.get("/api/positions", params=params)
        if response.status_code >= 400:
            raise HTTPException(status_code=502, detail="Traccar position request failed")
        data = response.json()
        # Position data is sensitive. Production deployments must add per-user,
        # per-device authorization before exposing this endpoint to multiple users.
        return [
            {
                "deviceId": item.get("deviceId"),
                "latitude": item.get("latitude"),
                "longitude": item.get("longitude"),
                "speed": item.get("speed"),
                "course": item.get("course"),
                "fixTime": item.get("fixTime"),
                "valid": item.get("valid"),
            }
            for item in data
        ]
