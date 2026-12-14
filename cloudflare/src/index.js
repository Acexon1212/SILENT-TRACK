const ALLOWED_ORIGINS = new Set([
  "https://acexon1212.github.io",
  "http://localhost:8000",
  "http://127.0.0.1:8000"
]);

function corsHeaders(request) {
  const headers = new Headers({
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-API-Key",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  });
  const origin = request.headers.get("Origin");
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
  }
  return headers;
}

function json(request, data, status = 200) {
  const headers = corsHeaders(request);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(data), { status, headers });
}

function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function sha256(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function requireAdmin(request, env) {
  const expected = env.ADMIN_API_KEY;
  const supplied = request.headers.get("X-API-Key") || "";
  if (!expected) return { error: json(request, { detail: "Admin API key is not configured." }, 503) };
  if (!constantTimeEqual(supplied, expected)) {
    return { error: json(request, { detail: "Invalid API key." }, 401) };
  }
  return { ok: true };
}

function decodeBasicAuth(request) {
  const header = request.headers.get("Authorization") || "";
  const match = header.match(/^Basic\s+([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  try {
    const decoded = atob(match[1]);
    const splitAt = decoded.indexOf(":");
    if (splitAt < 1) return null;
    return { username: decoded.slice(0, splitAt), password: decoded.slice(splitAt + 1) };
  } catch {
    return null;
  }
}

async function receiveOwnTracks(request, env) {
  if (!env.DB) return json(request, { detail: "Database binding DB is not configured." }, 503);

  const credentials = decodeBasicAuth(request);
  if (!credentials) {
    return new Response("Authentication required", {
      status: 401,
      headers: {
        ...Object.fromEntries(corsHeaders(request)),
        "WWW-Authenticate": 'Basic realm="SILENT-TRACK device reporting"',
        "Cache-Control": "no-store"
      }
    });
  }

  const device = await env.DB.prepare(
    "SELECT id, token_hash FROM devices WHERE id = ? AND revoked_at IS NULL"
  ).bind(credentials.username).first();

  if (!device || !constantTimeEqual(await sha256(credentials.password), device.token_hash)) {
    return new Response("Invalid device credentials", {
      status: 401,
      headers: {
        ...Object.fromEntries(corsHeaders(request)),
        "WWW-Authenticate": 'Basic realm="SILENT-TRACK device reporting"',
        "Cache-Control": "no-store"
      }
    });
  }

  let payload;
  try {
    const raw = await request.text();
    if (!raw) return new Response("[]", { status: 200, headers: { "Content-Type": "application/json" } });
    if (raw.length > 32768) return new Response("Payload too large", { status: 413 });
    payload = JSON.parse(raw);
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  if (!payload || payload._type !== "location") {
    return new Response("[]", { status: 200, headers: { "Content-Type": "application/json" } });
  }

  const latitude = Number(payload.lat);
  const longitude = Number(payload.lon);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return new Response("Invalid coordinates", { status: 422 });
  }

  let reportedMs = Number(payload.tst) * 1000;
  if (!Number.isFinite(reportedMs) || reportedMs <= 0 ||
      reportedMs > Date.now() + 5 * 60 * 1000) reportedMs = Date.now();

  const accuracy = Number(payload.acc);
  const battery = Number(payload.batt);
  const altitude = Number(payload.alt);
  const receivedAt = new Date().toISOString();
  const reportedAt = new Date(reportedMs).toISOString();

  await env.DB.prepare(
    "INSERT INTO positions (device_id, latitude, longitude, accuracy, altitude, battery, reported_at, received_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(
    device.id,
    latitude,
    longitude,
    Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : null,
    Number.isFinite(altitude) ? altitude : null,
    Number.isInteger(battery) && battery >= 0 && battery <= 100 ? battery : null,
    reportedAt,
    receivedAt
  ).run();

  return new Response("[]", {
    status: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
}

async function handleApi(request, env, url) {
  if (!env.DB) return json(request, { detail: "Database binding DB is not configured." }, 503);

  const auth = await requireAdmin(request, env);
  if (auth.error) return auth.error;

  if (url.pathname === "/api/v1/devices" && request.method === "GET") {
    const result = await env.DB.prepare(
      "SELECT d.id, d.name, d.created_at, p.latitude, p.longitude, p.accuracy, p.battery, p.reported_at AS last_reported_at " +
      "FROM devices d LEFT JOIN positions p ON p.id = (SELECT p2.id FROM positions p2 WHERE p2.device_id = d.id ORDER BY p2.received_at DESC LIMIT 1) " +
      "WHERE d.revoked_at IS NULL ORDER BY d.created_at DESC LIMIT 100"
    ).all();
    return json(request, result.results || []);
  }

  if (url.pathname === "/api/v1/devices" && request.method === "POST") {
    let body;
    try { body = await request.json(); }
    catch { return json(request, { detail: "Request body must be valid JSON." }, 400); }

    const name = String(body?.name || "").trim().slice(0, 64);
    if (!name) return json(request, { detail: "Enter a device name." }, 422);

    const id = crypto.randomUUID();
    const password = randomToken();
    const tokenHash = await sha256(password);
    const createdAt = new Date().toISOString();

    await env.DB.prepare(
      "INSERT INTO devices (id, name, token_hash, created_at) VALUES (?, ?, ?, ?)"
    ).bind(id, name, tokenHash, createdAt).run();

    return json(request, {
      id,
      name,
      username: id,
      password,
      endpoint_url: new URL("/owntracks", request.url).toString(),
      created_at: createdAt,
      instruction: "Save the password now. It is shown only once."
    }, 201);
  }

  if (url.pathname === "/api/v1/positions" && request.method === "GET") {
    const deviceId = url.searchParams.get("device_id");
    const requestedLimit = Number(url.searchParams.get("limit") || 50);
    const limit = Number.isInteger(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 100) : 50;

    const result = deviceId
      ? await env.DB.prepare(
          "SELECT device_id AS deviceId, latitude, longitude, accuracy, altitude, battery, reported_at AS fixTime, received_at " +
          "FROM positions WHERE device_id = ? ORDER BY received_at DESC LIMIT ?"
        ).bind(deviceId, limit).all()
      : await env.DB.prepare(
          "SELECT device_id AS deviceId, latitude, longitude, accuracy, altitude, battery, reported_at AS fixTime, received_at " +
          "FROM positions ORDER BY received_at DESC LIMIT ?"
        ).bind(limit).all();

    return json(request, result.results || []);
  }

  const deleteMatch = url.pathname.match(/^\/api\/v1\/devices\/([0-9a-f-]+)$/i);
  if (deleteMatch && request.method === "DELETE") {
    const result = await env.DB.prepare(
      "UPDATE devices SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL"
    ).bind(new Date().toISOString(), deleteMatch[1]).run();

    if (!result.meta?.changes) return json(request, { detail: "Device not found." }, 404);
    return json(request, { status: "revoked", id: deleteMatch[1] });
  }

  return json(request, { detail: "Not found." }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    try {
      if (url.pathname === "/health" && request.method === "GET") {
        if (!env.DB) return json(request, { status: "degraded", detail: "D1 binding DB is missing." }, 503);
        if (!env.ADMIN_API_KEY) return json(request, { status: "degraded", detail: "ADMIN_API_KEY secret is missing." }, 503);
        await env.DB.prepare("SELECT 1 AS ok").first();
        return json(request, { status: "ok", service: "silent-track-cloudflare-api" });
      }
      if (url.pathname === "/owntracks" && request.method === "POST") {
        return await receiveOwnTracks(request, env);
      }
      if (url.pathname.startsWith("/api/v1/")) {
        return await handleApi(request, env, url);
      }
      return json(request, { detail: "Not found." }, 404);
    } catch {
      return json(request, { detail: "Internal server error." }, 500);
    }
  }
};
