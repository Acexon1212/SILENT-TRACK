# SILENT-TRACK

A privacy-first, mobile-friendly device and phone-number intelligence workspace.

## Current architecture

- **Frontend:** mobile-first PWA hosted on GitHub Pages.
- **GPS receiver:** Cloudflare Worker source in the cloudflare folder.
- **Position storage:** Cloudflare D1 database.
- **Android GPS client:** OwnTracks, configured by the device owner to report to the private Worker endpoint.
- **Phone intelligence:** local number formatting and basic numbering-region checks. It does not identify a subscriber or reveal GPS.

The current Cloudflare design does not need a Traccar server. The original FastAPI/Traccar prototype remains in the backend folder as a legacy reference.

## Features

- Overview, Live devices, Phone intelligence, Location history, Geofences, Security and Settings.
- Local-only browser GPS permission test.
- Per-device enrollment credentials for OwnTracks HTTP reporting.
- Per-device credential revocation.
- Latest reported location and OpenStreetMap link in the device inventory.
- API-key-protected dashboard administration.
- SHA-256 hashes of device passwords stored in D1.

## Deploying the frontend

The public GitHub Pages site is:

https://acexon1212.github.io/SILENT-TRACK/

GitHub Pages serves the static frontend only. It does not run the GPS backend.

## Deploying the backend

Follow cloudflare/README.md. It explains how to create the free-tier Cloudflare Worker and D1 database, configure the D1 binding and ADMIN_API_KEY secret, and connect the Worker URL in SILENT-TRACK Settings.

The Worker source is in cloudflare/src/index.js and the database schema is in cloudflare/migrations/0001_init.sql.

**The backend source is committed but is not yet deployed or connected to a Cloudflare account.** The Live devices page will remain backend-offline until those Cloudflare setup steps are completed.

## GPS and privacy rules

- A phone number, IMEI or SIM serial does not independently provide live GPS coordinates.
- GPS reports are accepted only from a device that has been enrolled with a generated per-device credential.
- The phone owner must install and configure the GPS client and grant location permissions.
- The local browser GPS test never uploads its coordinates.
- Do not enroll devices without the owner's knowledge and permission.
- This prototype is for a single owner and authorized devices. It is not ready for multi-user/public use without accounts, per-user authorization, access auditing, rate limiting, retention rules and additional security review.

## Legacy FastAPI prototype

The backend folder contains the earlier FastAPI and Traccar REST proxy scaffold. It is not wired to the current Cloudflare Worker frontend flow. Do not configure both paths at the same time.

## License

The original SILENT-TRACK integration code is intended to be released under the MIT License. Third-party projects and dependencies retain their own licenses. Review notices and compatibility before redistribution.
