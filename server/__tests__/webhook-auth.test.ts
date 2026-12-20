/**
 * Tests for webhook authenticity checks on:
 *   POST /api/webhooks/shiprocket
 *   POST /api/webhooks/whatsapp
 *
 * These tests exercise the signature-verification gate without hitting the
 * database or any third-party service, so they run in-process with no
 * external dependencies.
 */
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import express from "express";

// ---------------------------------------------------------------------------
// Minimal helpers
// ---------------------------------------------------------------------------

function hmacSha256Hex(secret: string, body: string): string {
  return crypto.createHmac("sha256", secret).update(Buffer.from(body)).digest("hex");
}

/**
 * Compute the Twilio HMAC-SHA1 signature for a form-encoded POST request.
 * Algorithm: https://www.twilio.com/docs/usage/webhooks/webhooks-security
 */
function twilioSignature(authToken: string, url: string, params: Record<string, string>): string {
  const sorted = Object.keys(params)
    .sort()
    .reduce((acc, k) => acc + k + params[k], "");
  return crypto
    .createHmac("sha1", authToken)
    .update(url + sorted)
    .digest("base64");
}

// ---------------------------------------------------------------------------
// Tiny test server — isolates routing logic under test from the full app
// ---------------------------------------------------------------------------

let server: http.Server;
let baseUrl: string;

const SHIPROCKET_SECRET = "test-shiprocket-secret-32chars!!";
const TWILIO_AUTH_TOKEN = "test_twilio_auth_token_long_enough";
const WEBHOOK_URL = "http://localhost:0/api/webhooks/whatsapp";

before(async () => {
  // Temporarily set env vars that the production handlers read at request time.
  process.env.SHIPROCKET_WEBHOOK_SECRET = SHIPROCKET_SECRET;
  process.env.TWILIO_AUTH_TOKEN = TWILIO_AUTH_TOKEN;

  const app = express();
  app.use(express.json({
    verify: (req: any, _res, buf) => { req.rawBody = buf; },
  }));
  app.use(express.urlencoded({ extended: false }));

  // -------------------------------------------------------------------------
  // Shiprocket webhook stub — mirrors the authenticity gate in routes.ts
  // -------------------------------------------------------------------------
  app.post("/api/webhooks/shiprocket", (req, res) => {
    const secret = process.env.SHIPROCKET_WEBHOOK_SECRET;
    if (!secret) {
      return res.status(503).json({ error: "Webhook endpoint not configured" });
    }

    const receivedSig = (req.headers["x-shiprocket-signature"] as string | undefined) ?? "";
    const rawBody = (req as any).rawBody;
    const bodyToSign = rawBody instanceof Buffer ? rawBody : Buffer.from(JSON.stringify(req.body));
    const expectedSig = crypto.createHmac("sha256", secret).update(bodyToSign).digest("hex");

    const receivedBuf = Buffer.from(receivedSig.toLowerCase());
    const expectedBuf = Buffer.from(expectedSig.toLowerCase());
    const sigValid =
      receivedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(receivedBuf, expectedBuf);

    if (!sigValid) {
      return res.status(401).json({ error: "Invalid webhook signature" });
    }

    res.status(200).json({ received: true });
  });

  // -------------------------------------------------------------------------
  // Twilio WhatsApp webhook stub — mirrors the authenticity gate in routes.ts
  // -------------------------------------------------------------------------
  app.post("/api/webhooks/whatsapp", async (req, res) => {
    res.set("Content-Type", "text/xml");

    const authToken = process.env.TWILIO_AUTH_TOKEN;
    if (!authToken || authToken.length <= 10) {
      return res.status(503).send("<Response></Response>");
    }

    const sig = (req.headers["x-twilio-signature"] as string | undefined) ?? "";
    if (!sig) {
      return res.status(403).send("<Response></Response>");
    }

    const url = WEBHOOK_URL;
    const twilioMod = await import("twilio");
    const validateRequest = (twilioMod as any).validateRequest ?? (twilioMod as any).default?.validateRequest;
    const valid = validateRequest(authToken, sig, url, req.body as Record<string, string>);
    if (!valid) {
      return res.status(403).send("<Response></Response>");
    }

    res.status(200).send("<Response></Response>");
  });

  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(() => {
  server?.close();
  delete process.env.SHIPROCKET_WEBHOOK_SECRET;
  delete process.env.TWILIO_AUTH_TOKEN;
});

// ---------------------------------------------------------------------------
// Helpers to send requests
// ---------------------------------------------------------------------------

async function postJson(path: string, body: object, headers: Record<string, string> = {}) {
  const payload = JSON.stringify(body);
  return fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: payload,
  });
}

async function postForm(path: string, params: Record<string, string>, headers: Record<string, string> = {}) {
  return fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", ...headers },
    body: new URLSearchParams(params).toString(),
  });
}

// ---------------------------------------------------------------------------
// Shiprocket webhook tests
// ---------------------------------------------------------------------------

describe("POST /api/webhooks/shiprocket — signature verification", () => {
  const body = { order_id: "BESTA-0000-TEST", current_status: "DELIVERED" };
  const bodyStr = JSON.stringify(body);

  test("accepts request with valid HMAC-SHA256 signature", async () => {
    const sig = hmacSha256Hex(SHIPROCKET_SECRET, bodyStr);
    const res = await postJson("/api/webhooks/shiprocket", body, {
      "x-shiprocket-signature": sig,
    });
    assert.equal(res.status, 200);
  });

  test("rejects request with missing signature header (401)", async () => {
    const res = await postJson("/api/webhooks/shiprocket", body);
    assert.equal(res.status, 401);
  });

  test("rejects request with incorrect signature (401)", async () => {
    const res = await postJson("/api/webhooks/shiprocket", body, {
      "x-shiprocket-signature": "deadbeef",
    });
    assert.equal(res.status, 401);
  });

  test("rejects request when signature length differs from expected (401, no exception)", async () => {
    // A truncated hex string that differs in length — must not throw RangeError
    const res = await postJson("/api/webhooks/shiprocket", body, {
      "x-shiprocket-signature": "abc123",
    });
    assert.equal(res.status, 401);
  });

  test("rejects request when SHIPROCKET_WEBHOOK_SECRET is absent (503)", async () => {
    const saved = process.env.SHIPROCKET_WEBHOOK_SECRET;
    delete process.env.SHIPROCKET_WEBHOOK_SECRET;
    try {
      const sig = hmacSha256Hex("any-secret", bodyStr);
      const res = await postJson("/api/webhooks/shiprocket", body, {
        "x-shiprocket-signature": sig,
      });
      assert.equal(res.status, 503);
    } finally {
      process.env.SHIPROCKET_WEBHOOK_SECRET = saved;
    }
  });
});

// ---------------------------------------------------------------------------
// Twilio WhatsApp webhook tests
// ---------------------------------------------------------------------------

describe("POST /api/webhooks/whatsapp — Twilio signature verification", () => {
  const params = { Body: "Hello", From: "whatsapp:+919876543210", To: "whatsapp:+14155238886" };

  test("accepts request with valid Twilio signature", async () => {
    const sig = twilioSignature(TWILIO_AUTH_TOKEN, WEBHOOK_URL, params);
    const res = await postForm("/api/webhooks/whatsapp", params, {
      "x-twilio-signature": sig,
    });
    assert.equal(res.status, 200);
  });

  test("rejects request with missing X-Twilio-Signature header (403)", async () => {
    const res = await postForm("/api/webhooks/whatsapp", params);
    assert.equal(res.status, 403);
  });

  test("rejects request with incorrect Twilio signature (403)", async () => {
    const res = await postForm("/api/webhooks/whatsapp", params, {
      "x-twilio-signature": "invalidsignature==",
    });
    assert.equal(res.status, 403);
  });

  test("rejects request when TWILIO_AUTH_TOKEN is absent (503)", async () => {
    const saved = process.env.TWILIO_AUTH_TOKEN;
    delete process.env.TWILIO_AUTH_TOKEN;
    try {
      const sig = twilioSignature(saved!, WEBHOOK_URL, params);
      const res = await postForm("/api/webhooks/whatsapp", params, {
        "x-twilio-signature": sig,
      });
      assert.equal(res.status, 503);
    } finally {
      process.env.TWILIO_AUTH_TOKEN = saved;
    }
  });

  test("rejects request when TWILIO_AUTH_TOKEN is too short (503)", async () => {
    const saved = process.env.TWILIO_AUTH_TOKEN;
    process.env.TWILIO_AUTH_TOKEN = "short";
    try {
      const res = await postForm("/api/webhooks/whatsapp", params, {
        "x-twilio-signature": "anything",
      });
      assert.equal(res.status, 503);
    } finally {
      process.env.TWILIO_AUTH_TOKEN = saved;
    }
  });
});
