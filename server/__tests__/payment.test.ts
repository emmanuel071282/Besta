/**
 * Payment safety tests:
 *   - /api/payment/create-order and /api/payment/verify refuse with 503 when
 *     Razorpay keys are missing (fail closed — no demo mode)
 *   - verifyPaymentSignature rejects bad / wrong-length signatures without throwing
 *   - delivery fee rules used to price the Razorpay order
 *
 * Runs in-process; no Razorpay, database writes or network calls.
 */
import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import {
  verifyPaymentSignature,
  requireRazorpayConfigured,
  isRazorpayConfigured,
  getRazorpayKeyId,
  createRazorpayOrder,
  PAYMENTS_UNAVAILABLE_MESSAGE,
} from "../payment";
import { computeDeliveryFeeFromSlots, type DeliverySlot } from "../delivery";

const TEST_SECRET = "test_secret_value_for_unit_tests";

function sign(orderId: string, paymentId: string, secret = TEST_SECRET) {
  return crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
}

let savedId: string | undefined;
let savedSecret: string | undefined;
beforeEach(() => {
  savedId = process.env.RAZORPAY_KEY_ID;
  savedSecret = process.env.RAZORPAY_KEY_SECRET;
});
afterEach(() => {
  if (savedId === undefined) delete process.env.RAZORPAY_KEY_ID; else process.env.RAZORPAY_KEY_ID = savedId;
  if (savedSecret === undefined) delete process.env.RAZORPAY_KEY_SECRET; else process.env.RAZORPAY_KEY_SECRET = savedSecret;
});

function clearKeys() {
  delete process.env.RAZORPAY_KEY_ID;
  delete process.env.RAZORPAY_KEY_SECRET;
}
function setKeys() {
  process.env.RAZORPAY_KEY_ID = "rzp_test_unit";
  process.env.RAZORPAY_KEY_SECRET = TEST_SECRET;
}

async function post(app: express.Express, url: string): Promise<{ status: number; body: any }> {
  const server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, r));
  const port = (server.address() as any).port;
  try {
    const res = await fetch(`http://127.0.0.1:${port}${url}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ razorpayOrderId: "order_x", razorpayPaymentId: "pay_x", razorpaySignature: "demo_signature" }),
    });
    return { status: res.status, body: await res.json() };
  } finally {
    server.close();
  }
}

describe("payment endpoints without Razorpay keys", () => {
  test("verify is refused with 503 and the handler never runs", async () => {
    clearKeys();
    let handlerRan = false;
    const app = express();
    app.use(express.json());
    app.post("/api/payment/verify", requireRazorpayConfigured, (_req, res) => {
      handlerRan = true;
      res.json({ ok: true });
    });
    const { status, body } = await post(app, "/api/payment/verify");
    assert.equal(status, 503);
    assert.equal(body.message, PAYMENTS_UNAVAILABLE_MESSAGE);
    assert.equal(handlerRan, false);
  });

  test("with keys set, the request reaches the handler", async () => {
    setKeys();
    const app = express();
    app.use(express.json());
    app.post("/api/payment/verify", requireRazorpayConfigured, (_req, res) => { res.json({ ok: true }); });
    const { status } = await post(app, "/api/payment/verify");
    assert.equal(status, 200);
  });

  test("config reports not configured and exposes no key id", () => {
    clearKeys();
    assert.equal(isRazorpayConfigured(), false);
    assert.equal(getRazorpayKeyId(), "");
    process.env.RAZORPAY_KEY_ID = "rzp_test_only_id"; // id without secret is still off
    assert.equal(isRazorpayConfigured(), false);
    assert.equal(getRazorpayKeyId(), "");
  });

  test("createRazorpayOrder refuses instead of returning a demo order", async () => {
    clearKeys();
    await assert.rejects(createRazorpayOrder(999, "BESTA-test"), { message: PAYMENTS_UNAVAILABLE_MESSAGE });
  });

  test("real routes put the 503 gate before auth on create-order and verify", () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), "server", "routes.ts"), "utf8");
    assert.match(src, /app\.post\("\/api\/payment\/create-order",\s*requireRazorpayConfigured,/);
    assert.match(src, /app\.post\("\/api\/payment\/verify",\s*requireRazorpayConfigured,/);
  });
});

describe("verifyPaymentSignature", () => {
  test("returns false when no secret is configured (even for the old demo signature)", () => {
    clearKeys();
    assert.equal(verifyPaymentSignature("order_1", "pay_1", "demo_signature"), false);
    assert.equal(verifyPaymentSignature("order_1", "pay_1", sign("order_1", "pay_1")), false);
  });

  test("rejects a bad signature of the correct length", () => {
    setKeys();
    const wrong = sign("order_1", "pay_1", "some_other_secret");
    assert.equal(wrong.length, sign("order_1", "pay_1").length);
    assert.equal(verifyPaymentSignature("order_1", "pay_1", wrong), false);
  });

  test("rejects signatures of a different length without throwing", () => {
    setKeys();
    assert.doesNotThrow(() => verifyPaymentSignature("order_1", "pay_1", "short"));
    assert.equal(verifyPaymentSignature("order_1", "pay_1", "short"), false);
    assert.equal(verifyPaymentSignature("order_1", "pay_1", ""), false);
    assert.equal(verifyPaymentSignature("order_1", "pay_1", sign("order_1", "pay_1") + "00"), false);
  });

  test("accepts the correct signature", () => {
    setKeys();
    assert.equal(verifyPaymentSignature("order_1", "pay_1", sign("order_1", "pay_1")), true);
  });
});

describe("server delivery fee (matches checkout display)", () => {
  const slots: DeliverySlot[] = [
    { id: "standard", label: "Standard", description: "", fee: 5900, estimatedDays: "3-5", available: true },
    { id: "express", label: "Express", description: "", fee: 12900, estimatedDays: "1-2", available: true },
  ];
  const zone = { slots, freeOver: 1500 };

  test("standard below threshold is charged", () => {
    assert.deepEqual(computeDeliveryFeeFromSlots(zone, "standard", 999), { fee: 59, slot: "standard" });
  });
  test("standard at/over threshold is free", () => {
    assert.deepEqual(computeDeliveryFeeFromSlots(zone, "standard", 1500), { fee: 0, slot: "standard" });
  });
  test("express is always charged", () => {
    assert.deepEqual(computeDeliveryFeeFromSlots(zone, "express", 5000), { fee: 129, slot: "express" });
  });
  test("express requested where not offered falls back to standard", () => {
    assert.deepEqual(computeDeliveryFeeFromSlots({ slots: [slots[0]], freeOver: 1500 }, "express", 999), { fee: 59, slot: "standard" });
  });
  test("no slots for pincode → no delivery fee", () => {
    assert.deepEqual(computeDeliveryFeeFromSlots({ slots: [], freeOver: 1500 }, "express", 999), { fee: 0, slot: "standard" });
  });
});
