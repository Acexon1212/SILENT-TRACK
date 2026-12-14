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

## Security

- Set ADMIN_API_KEY as a Cloudflare Worker Secret. Never commit it.
- The dashboard uses X-API-Key for device administration and position reads.
- Each enrolled phone receives a different random password. Only its SHA-256
  hash is stored in D1.
- The device password is returned once when a device is created. Save it in
  OwnTracks; SILENT-TRACK cannot retrieve it later.
- Revoke a device with DELETE /api/v1/devices/{id}.
- This prototype is for a single owner and authorized devices, not public
  registration or multi-user access.

## Set up Cloudflare

1. Create/sign in to Cloudflare and open Workers & Pages.
2. Create a D1 database named silent-track-db.
3. Open the database Console and run the SQL in migrations/0001_init.sql.
4. Create a Worker named silent-track-api and publish src/index.js.
5. In Worker settings, add a D1 binding named DB and select silent-track-db.
6. Add a Worker Secret named ADMIN_API_KEY with a long, unique random value.
7. Deploy the Worker. Its URL will look like
   https://silent-track-api.<your-subdomain>.workers.dev.
8. Open /health on that URL and confirm it returns a status of ok.
9. In SILENT-TRACK > Settings, enter the Worker URL and admin key, then save
   and test the connection.

The Worker is not ready until the D1 binding, secret and health check are
configured. If using Wrangler, replace the database_id placeholder in
wrangler.jsonc with the D1 database ID before deploying.

## Enroll your own Android phone

1. In SILENT-TRACK > Live devices, enter a device name and choose Create
   device credentials.
2. Copy the one-time OwnTracks configuration displayed by SILENT-TRACK.
3. Install OwnTracks from its official source. Choose HTTP mode and enter the
   generated HTTPS endpoint, username and password.
4. Grant OwnTracks the location permissions Android requests. Enable the
   desired background reporting mode and allow background activity.
5. Return to SILENT-TRACK and refresh Live devices. The device appears after
   its first successful location report.

OwnTracks uses HTTP Basic authentication. Do not share the generated password
or URL containing it. The generated credential authorizes only that device.

## API

- GET /health
- POST /owntracks — OwnTracks HTTP receiver; device Basic Auth required
- GET /api/v1/devices — administrator key required
- POST /api/v1/devices — administrator key required; creates a device secret
- GET /api/v1/positions?device_id=<id>&limit=50 — administrator key required
- DELETE /api/v1/devices/<id> — administrator key required; revokes a device

## Limits

- The local browser GPS test does not upload positions to this service.
- Background reporting comes from OwnTracks, not from a browser tab.
- Reports may be delayed or imprecise due to location settings, Android
  battery restrictions, GPS reception and connectivity.
- Cloudflare free-tier quotas apply. Requests may fail if daily free limits
  are exceeded.
- No IMEI, SIM serial, phone number or subscriber lookup is used to derive
  location. GPS coordinates come from an enrolled device's location app.
