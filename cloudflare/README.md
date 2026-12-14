# SILENT-TRACK Cloudflare API

This Worker provides a serverless HTTPS receiver for authorized devices.

## Architecture

- Cloudflare Workers serves the HTTPS API.
- Cloudflare D1 stores enrolled device records and GPS positions.
- OwnTracks Android sends GPS updates to the /owntracks endpoint using HTTP
  Basic authentication over HTTPS.
- The SILENT-TRACK GitHub Pages frontend reads device records and locations
  with an administrator API key.

This OwnTracks path does not require a Traccar server. The existing FastAPI
and Traccar scaffold in the backend folder is retained for reference and is
not used by this Worker.

## Free-tier design

The Worker and D1 database use Cloudflare's free Workers plan within its
published quotas. D1 has daily read/write limits and a total free storage cap.
If a free quota is reached, reporting or dashboard requests can fail until
the quota resets. This is suitable for a personal prototype, not a guaranteed
production service.

## Set up Cloudflare and GitHub Actions

1. Create/sign in to Cloudflare and open **Workers & Pages**.
2. Create a D1 database named **silent-track-db**. Do not create a Worker
   manually; GitHub Actions will deploy it.
3. Open the D1 database details and copy its database ID.
4. In the GitHub repository, open **Settings > Secrets and variables >
   Actions** and add these four repository secrets:
   - CLOUDFLARE_API_TOKEN — Cloudflare API token with permission to edit
     Workers Scripts and D1 for this account.
   - CLOUDFLARE_ACCOUNT_ID — your Cloudflare account ID.
   - CLOUDFLARE_D1_DATABASE_ID — the D1 database ID copied in step 3.
   - SILENT_TRACK_ADMIN_API_KEY — a long, unique random admin key. Keep it
     private; this is the key entered in SILENT-TRACK Settings.
5. In GitHub, open **Actions**, select **Deploy SILENT-TRACK Cloudflare API**,
   and run the workflow manually.
6. The workflow applies the SQL migration, deploys the Worker and installs
   ADMIN_API_KEY as an encrypted Cloudflare Worker Secret.
7. The workflow log shows the Worker URL, which will look like
   https://silent-track-api.<your-subdomain>.workers.dev.
8. Open that URL with /health appended. A healthy response must show status
   ok. If it reports degraded, check the D1 binding or admin secret setup.
9. In SILENT-TRACK > Settings, enter the Worker base URL and the same
   SILENT_TRACK_ADMIN_API_KEY value, then save and test the connection.

After secrets are added, future changes under the cloudflare folder deploy
automatically when pushed to the main branch.

## Enroll your own Android phone

1. In SILENT-TRACK > Live devices, enter a device name and choose
   **Create OwnTracks credentials**.
2. Copy the one-time OwnTracks setup instructions displayed by SILENT-TRACK.
3. Install OwnTracks from its official source. Choose HTTP mode and enter the
   generated HTTPS endpoint, username and password as shown in the setup text.
4. Grant OwnTracks the location permissions Android requests. Enable the
   desired background reporting mode and allow background activity.
5. Return to SILENT-TRACK and refresh Live devices. The device appears after
   its first successful location report.

OwnTracks uses HTTP Basic authentication. The generated URL contains the
device password. Do not share it. The password is displayed only once; if it
is lost, revoke that device and create a new credential.

## API

- GET /health — checks that D1 and the admin secret are configured
- POST /owntracks — OwnTracks HTTP receiver; device Basic Auth required
- GET /api/v1/devices — administrator key required
- POST /api/v1/devices — administrator key required; creates a device secret
- GET /api/v1/positions?device_id=<id>&limit=50 — administrator key required
- DELETE /api/v1/devices/<id> — administrator key required; revokes a device

## Security and limits

- Set ADMIN_API_KEY as a Cloudflare Worker Secret through the deployment
  workflow. Never commit the value into source code.
- The dashboard uses X-API-Key for device administration and position reads.
- Each enrolled phone receives a different random password. Only its SHA-256
  hash is stored in D1.
- The local browser GPS test does not upload positions to this service.
- Background reporting comes from OwnTracks, not from a browser tab.
- Reports may be delayed or imprecise due to location settings, Android
  battery restrictions, GPS reception and connectivity.
- This prototype is for a single owner and authorized devices, not public
  registration or multi-user access.
- No IMEI, SIM serial, phone number or subscriber lookup is used to derive
  location. GPS coordinates come from an enrolled device's location app.
