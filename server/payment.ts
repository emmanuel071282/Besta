import crypto from "crypto";
import type { Request, Response, NextFunction } from "express";

const RAZORPAY_API = "https://api.razorpay.com/v1";

export const PAYMENTS_UNAVAILABLE_MESSAGE = "Online payments are not available right now";

// Read keys at call time (not module load) so the app fails closed whenever
// they are missing, and tests can toggle them.
function keyId(): string {
  return process.env.RAZORPAY_KEY_ID || "";
}
function keySecret(): string {
  return process.env.RAZORPAY_KEY_SECRET || "";
}

// Base64 encoded credentials for Basic Auth
function authHeader() {
  return "Basic " + Buffer.from(`${keyId()}:${keySecret()}`).toString("base64");
}

export interface RazorpayOrder {
  id: string;
  amount: number;      // paise
  currency: string;
  receipt: string;
  status: string;
}

/** Returns true if both Razorpay keys are configured */
export function isRazorpayConfigured(): boolean {
  return Boolean(keyId() && keySecret());
}

/** Expose the public Key ID to the frontend ("" when payments are off) */
export function getRazorpayKeyId(): string {
  return isRazorpayConfigured() ? keyId() : "";
}

/**
 * Express middleware: refuse payment endpoints with 503 when Razorpay keys
 * are not configured. Runs before anything else so no order is created and
 * no stock is touched.
 */
export function requireRazorpayConfigured(_req: Request, res: Response, next: NextFunction) {
  if (!isRazorpayConfigured()) {
    return res.status(503).json({ message: PAYMENTS_UNAVAILABLE_MESSAGE });
  }
  next();
}

/**
 * Create a Razorpay order — must be called server-side.
 * @param amountInRupees  Final order amount in INR
 * @param receipt         Your internal order reference (e.g. "BESTA-1234")
 */
export async function createRazorpayOrder(
  amountInRupees: number,
  receipt: string
): Promise<RazorpayOrder> {
  if (!isRazorpayConfigured()) {
    throw new Error(PAYMENTS_UNAVAILABLE_MESSAGE);
  }

  const res = await fetch(`${RAZORPAY_API}/orders`, {
    method: "POST",
    headers: {
      Authorization: authHeader(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: Math.round(amountInRupees * 100), // convert to paise
      currency: "INR",
      receipt,
      payment_capture: 1,                       // auto-capture
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as any)?.error?.description || "Failed to create Razorpay order");
  }

  return res.json() as Promise<RazorpayOrder>;
}

/**
 * Verify Razorpay payment signature — prevents tampered callbacks.
 * The signature is HMAC-SHA256 of "razorpayOrderId|razorpayPaymentId" using the key secret.
 * Fails closed: returns false when no secret is configured or the signature
 * is malformed / a different length (never throws).
 */
export function verifyPaymentSignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  signature: string
): boolean {
  const secret = keySecret();
  if (!secret || typeof signature !== "string" || !signature) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface RazorpayOrderStatus {
  id: string;
  amount: number;        // total order amount in paise
  amount_paid: number;   // amount actually captured, in paise
  amount_due: number;
  currency: string;
  status: string;        // "created" | "attempted" | "paid"
}

/**
 * Fetch an existing Razorpay order to confirm how much was actually paid.
 * Returns null if keys are missing or the order cannot be retrieved.
 * Used during verification to bind the paid amount to the catalog total.
 */
export async function fetchRazorpayOrder(orderId: string): Promise<RazorpayOrderStatus | null> {
  if (!isRazorpayConfigured()) return null;
  const res = await fetch(`${RAZORPAY_API}/orders/${encodeURIComponent(orderId)}`, {
    headers: { Authorization: authHeader() },
  });
  if (!res.ok) return null;
  return res.json() as Promise<RazorpayOrderStatus>;
}
