# SILENT-TRACK

A privacy-first, mobile-friendly device and phone intelligence platform.

## Scope

SILENT-TRACK combines two separate capabilities behind one interface:

1. **Authorized device tracking** — GPS positions reported by an enrolled phone or GPS tracker through a Traccar server.
2. **Phone-number intelligence** — number parsing, validation, region and numbering metadata using Google's libphonenumber ecosystem. Optional carrier/fraud enrichment can be added through a separately configured provider.

A phone number alone cannot reveal a device's live GPS coordinates. Location is available only when a device is enrolled and explicitly authorized to share it.

## Current implementation

- Responsive PWA-style frontend.
- Dashboard sections for overview, devices, phone intelligence, location history, geofences and security.
- Local phone-number parsing in the browser for basic country/format feedback.
- FastAPI backend scaffold with API-key protection.
- Traccar REST integration scaffold.
- No covert tracking, number-to-GPS lookup, or live execution of actions on third-party devices.

## Architecture

```text
Mobile browser / installable PWA
            |
       FastAPI API
       /         \
 Phone parser   Traccar REST API
 (libphonenumber)  |
                Enrolled GPS devices
```

## Run the frontend

The frontend is static and can be hosted with GitHub Pages:

- Publish the repository's root directory from the `main` branch.
- Open the Pages URL over HTTPS.
- The service worker enables basic offline app-shell caching.

## Run the backend locally

Python 3.11+ is recommended.

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export SILENT_TRACK_API_KEY="replace-with-a-long-random-secret"
export TRACCAR_BASE_URL="https://your-traccar-server.example"
export TRACCAR_USERNAME="your-traccar-username"
export TRACCAR_PASSWORD="your-traccar-password"
uvicorn main:app --host 0.0.0.0 --port 8000
```

On Windows, activate the virtual environment with `.venv\\Scripts\\activate`.

Set the frontend API URL in the app's Settings screen when the backend is deployed. Never put Traccar credentials or the API key in frontend JavaScript.

## Backend endpoints

- `GET /health` — health check.
- `POST /api/v1/phone/analyze` — parse and validate a phone number.
- `GET /api/v1/devices` — retrieve devices from the configured Traccar account.
- `GET /api/v1/positions` — retrieve latest authorized device positions from Traccar.

All `/api/v1/*` routes require `X-API-Key`. Use HTTPS in production. Add proper user accounts, per-user authorization, audit logs, rate limiting, retention policies and consent records before exposing this to multiple users.

## Important limitations

- Phone-number parsing is not subscriber identification, precise address lookup, or GPS tracking.
- Carrier and line-type information can be unavailable, outdated or affected by number portability.
- Real-time device tracking requires an enrolled GPS device/client, location permissions, network access and a running Traccar server.
- GitHub Pages hosts only the static frontend; it does not run the Python backend.
- Map tiles and third-party lookup services have their own availability, privacy and usage terms.

## License

The original SILENT-TRACK integration code is intended to be released under the MIT License. Third-party projects and dependencies retain their own licenses. Review notices and compatibility before redistribution.