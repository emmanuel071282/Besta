import type { Express, Request, Response, NextFunction } from "express";
import { externalizeProductImages } from "./inline-images";
import type { Server } from "http";
import { storage, type IStorage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import crypto from "crypto";
import { registerSchema, loginSchema, ORDER_STATUSES, getSizesForProduct, otpVerifications, insertProductSchema, generateEAN13Barcode, generateSizeBarcodes, wishlists, reviews, products } from "@shared/schema";
import bcrypt from "bcryptjs";
import { sendSms, sendWhatsApp, verifyEnabled, sendVerifyCode, checkVerifyCode } from "./sms";
import { answerQuestion, findPincode } from "./support-chat";
import { processStylistMessage, getDemoResponse, isAIStylistConfigured } from "./ai-stylist";
import { seedDemoCatalogue } from "./demo-catalogue";
import { db } from "./db";
import { eq, and, desc, sum, sql } from "drizzle-orm";
import { inventory } from "@shared/schema";
import { createRazorpayOrder, verifyPaymentSignature, getRazorpayKeyId, isRazorpayConfigured, fetchRazorpayOrder, requireRazorpayConfigured } from "./payment";
import { getDeliverySlots, computeDeliveryFee, checkPincodeServiceability } from "./delivery";
import { buildInvoiceData, generateInvoiceHTML, generateInvoiceNumber, calculateGST, sendInvoiceWhatsApp, sendInvoiceEmail } from "./invoice";
import { registerSizeProfileRoutes } from "./size-profile";
import { pickDefaultStoreId } from "./default-store";
import {
  isShiprocketConfigured,
  createShiprocketOrder,
  generateAWB,
  requestPickup,
  trackShipment,
  cancelShiprocketOrder,
  mapShiprocketStatus,
  estimatePackageDimensions,
  checkServiceability,
} from "./shiprocket";

// ---------------------------------------------------------------------------
// Lightweight in-memory rate limiter
// ---------------------------------------------------------------------------
interface RateLimitEntry { count: number; resetAt: number }
const rateLimitStore = new Map<string, RateLimitEntry>();

function createRateLimiter(maxRequests: number, windowMs: number) {
  return function rateLimitMiddleware(req: Request, res: Response, next: NextFunction) {
    const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.socket.remoteAddress || "unknown";
    const key = `${req.path}:${ip}`;
    const now = Date.now();

    let entry = rateLimitStore.get(key);
    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      rateLimitStore.set(key, entry);
    }
    entry.count++;

    if (entry.count > maxRequests) {
      const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
      res.set("Retry-After", String(retryAfter));
      return res.status(429).json({ message: `Too many requests. Please try again in ${retryAfter} seconds.` });
    }
    next();
  };
}

// 5 OTP send requests per IP per 15 minutes
const otpSendLimiter = createRateLimiter(5, 15 * 60 * 1000);
// 10 OTP verify attempts per IP per 15 minutes
const otpVerifyLimiter = createRateLimiter(10, 15 * 60 * 1000);
// 5 PIN login attempts per IP per 15 minutes
const pinLoginLimiter = createRateLimiter(5, 15 * 60 * 1000);
// 10 support or deletion requests per IP per 15 minutes
const supportLimiter = createRateLimiter(10, 15 * 60 * 1000);
// 30 chat questions per IP per 15 minutes
const chatLimiter = createRateLimiter(30, 15 * 60 * 1000);

// Clean up expired entries every 30 minutes to prevent memory leak
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateLimitStore) {
    if (now > entry.resetAt) rateLimitStore.delete(key);
  }
}, 30 * 60 * 1000);
// ---------------------------------------------------------------------------

function generateOtp(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

async function saveOtp(mobile: string, otp: string, type: string) {
  await db.delete(otpVerifications).where(and(eq(otpVerifications.mobile, mobile), eq(otpVerifications.type, type)));
  await db.insert(otpVerifications).values({
    mobile,
    otp,
    type,
    verified: false,
    expiresAt: new Date(Date.now() + 5 * 60 * 1000),
  });
}

async function getOtp(mobile: string, type: string) {
  const rows = await db.select().from(otpVerifications)
    .where(and(eq(otpVerifications.mobile, mobile), eq(otpVerifications.type, type)));
  return rows[0] ?? null;
}

async function markOtpVerified(mobile: string, type: string) {
  await db.update(otpVerifications).set({ verified: true })
    .where(and(eq(otpVerifications.mobile, mobile), eq(otpVerifications.type, type)));
}

async function deleteOtp(mobile: string, type: string) {
  await db.delete(otpVerifications).where(and(eq(otpVerifications.mobile, mobile), eq(otpVerifications.type, type)));
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  app.post("/api/auth/send-registration-otp", otpSendLimiter, async (req, res) => {
    try {
      const schema = z.object({ mobile: z.string().regex(/^[6-9]\d{9}$/, "Invalid mobile number") });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.issues[0].message });
      }
      const { mobile } = parsed.data;

      const existing = await storage.getUserByMobile(mobile);
      if (existing) {
        return res.status(409).json({ message: "An account with this mobile number already exists" });
      }

      let result: { delivered: boolean };
      if (verifyEnabled) {
        // Twilio Verify generates and checks the code; we only keep a marker row.
        await saveOtp(mobile, "VERIFY", "registration");
        result = await sendVerifyCode(mobile);
      } else {
        const otp = generateOtp();
        await saveOtp(mobile, otp, "registration");
        result = await sendSms(mobile, `Your BESTA registration OTP is ${otp}. Valid for 5 minutes. Do not share this code.`);
      }

      if (!result.delivered) {
        await deleteOtp(mobile, "registration");
        return res.status(503).json({ message: "Failed to send OTP. Please try again." });
      }

      res.json({ message: "OTP sent successfully" });
    } catch (error) {
      console.error("Send registration OTP error:", error);
      res.status(500).json({ message: "Failed to send OTP. Please try again." });
    }
  });

  app.post("/api/auth/verify-registration-otp", otpVerifyLimiter, async (req, res) => {
    try {
      const schema = z.object({
        mobile: z.string().regex(/^[6-9]\d{9}$/),
        otp: z.string().regex(/^\d{4}$/),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.issues[0].message });
      }
      const { mobile, otp } = parsed.data;

      const stored = await getOtp(mobile, "registration");
      if (!stored) {
        return res.status(400).json({ message: "OTP expired or not requested. Please request a new one." });
      }
      if (stored.expiresAt < new Date()) {
        await deleteOtp(mobile, "registration");
        return res.status(400).json({ message: "OTP has expired. Please request a new one." });
      }
      const otpOk = stored.otp === "VERIFY" ? await checkVerifyCode(mobile, otp) : stored.otp === otp;
      if (!otpOk) {
        return res.status(401).json({ message: "Invalid OTP. Please try again." });
      }

      await markOtpVerified(mobile, "registration");
      res.json({ message: "Mobile number verified successfully" });
    } catch (error) {
      console.error("Verify registration OTP error:", error);
      res.status(500).json({ message: "Something went wrong. Please try again." });
    }
  });

  app.post("/api/auth/register", async (req, res) => {
    try {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.issues[0].message });
      }
      const { name, mobile, email, pin, birthday } = parsed.data;

      const storedOtp = await getOtp(mobile, "registration");
      if (!storedOtp || !storedOtp.verified) {
        return res.status(400).json({ message: "Mobile number not verified. Please verify with OTP first." });
      }
      if (storedOtp.expiresAt < new Date()) {
        await deleteOtp(mobile, "registration");
        return res.status(400).json({ message: "Verification expired. Please start the registration again." });
      }
      await deleteOtp(mobile, "registration");

      const existing = await storage.getUserByMobile(mobile);
      if (existing) {
        return res.status(409).json({ message: "An account with this mobile number already exists" });
      }

      const hashedPin = await bcrypt.hash(pin, 10);
      const user = await storage.createUser({ name, mobile, email, pin: hashedPin, birthday });

      req.session.userId = user.id;
      res.json({ id: user.id, name: user.name, mobile: user.mobile, email: user.email, birthday: user.birthday, role: user.role });
    } catch (error) {
      console.error("Registration error:", error);
      res.status(500).json({ message: "Something went wrong. Please try again." });
    }
  });

  app.post("/api/auth/login", pinLoginLimiter, async (req, res) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.issues[0].message });
      }
      const { mobile, pin } = parsed.data;

      const user = await storage.getUserByMobile(mobile);
      if (!user) {
        return res.status(401).json({ message: "Invalid mobile number or PIN" });
      }

      const valid = await bcrypt.compare(pin, user.pin);
      if (!valid) {
        return res.status(401).json({ message: "Invalid mobile number or PIN" });
      }

      req.session.userId = user.id;
      res.json({ id: user.id, name: user.name, mobile: user.mobile, email: user.email, birthday: user.birthday, role: user.role });
    } catch (error) {
      console.error("Login error:", error);
      res.status(500).json({ message: "Something went wrong. Please try again." });
    }
  });

  app.post("/api/auth/send-otp", otpSendLimiter, async (req, res) => {
    try {
      const schema = z.object({ mobile: z.string().regex(/^[6-9]\d{9}$/, "Invalid mobile number") });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.issues[0].message });
      }
      const { mobile } = parsed.data;

      const user = await storage.getUserByMobile(mobile);
      if (!user) {
        return res.status(404).json({ message: "No account found with this mobile number" });
      }

      let result: { delivered: boolean };
      if (verifyEnabled) {
        // Twilio Verify generates and checks the code; we only keep a marker row.
        await saveOtp(mobile, "VERIFY", "login");
        result = await sendVerifyCode(mobile);
      } else {
        const otp = generateOtp();
        await saveOtp(mobile, otp, "login");
        result = await sendSms(mobile, `Your BESTA login OTP is ${otp}. Valid for 5 minutes. Do not share this code.`);
      }

      if (!result.delivered) {
        await deleteOtp(mobile, "login");
        return res.status(503).json({ message: "Failed to send OTP. Please try again." });
      }

      res.json({ message: "OTP sent successfully" });
    } catch (error) {
      console.error("Send OTP error:", error);
      res.status(500).json({ message: "Failed to send OTP. Please try again." });
    }
  });

  app.post("/api/auth/verify-otp", otpVerifyLimiter, async (req, res) => {
    try {
      const schema = z.object({
        mobile: z.string().regex(/^[6-9]\d{9}$/),
        otp: z.string().regex(/^\d{4}$/),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.issues[0].message });
      }
      const { mobile, otp } = parsed.data;

      const stored = await getOtp(mobile, "login");
      if (!stored) {
        return res.status(400).json({ message: "OTP expired or not requested. Please request a new one." });
      }
      if (stored.expiresAt < new Date()) {
        await deleteOtp(mobile, "login");
        return res.status(400).json({ message: "OTP has expired. Please request a new one." });
      }
      const otpOk = stored.otp === "VERIFY" ? await checkVerifyCode(mobile, otp) : stored.otp === otp;
      if (!otpOk) {
        return res.status(401).json({ message: "Invalid OTP. Please try again." });
      }

      await deleteOtp(mobile, "login");

      const user = await storage.getUserByMobile(mobile);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      req.session.userId = user.id;
      res.json({ id: user.id, name: user.name, mobile: user.mobile, email: user.email, birthday: user.birthday, role: user.role });
    } catch (error) {
      console.error("Verify OTP error:", error);
      res.status(500).json({ message: "Something went wrong. Please try again." });
    }
  });

  app.get("/api/auth/me", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ message: "Not logged in" });
    }
    const user = await storage.getUserById(req.session.userId);
    if (!user) {
      return res.status(401).json({ message: "User not found" });
    }
    res.json({ id: user.id, name: user.name, mobile: user.mobile, email: user.email, birthday: user.birthday, role: user.role });
  });

  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ message: "Failed to logout" });
      }
      res.clearCookie("connect.sid");
      res.json({ message: "Logged out successfully" });
    });
  });

  const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
    if (!req.session.userId) return res.status(401).json({ message: "Not logged in" });
    const user = await storage.getUserById(req.session.userId);
    if (!user) return res.status(401).json({ message: "User not found" });
    (req as any).user = user;
    next();
  };

  const requireAdmin = async (req: Request, res: Response, next: NextFunction) => {
    if (!req.session.userId) return res.status(401).json({ message: "Not logged in" });
    const user = await storage.getUserById(req.session.userId);
    if (!user || user.role !== "admin") return res.status(403).json({ message: "Admin access required" });
    (req as any).user = user;
    next();
  };

  app.post("/api/support/request", supportLimiter, async (req, res) => {
    try {
      const schema = z.object({
        mobile: z.string().regex(/^[6-9]\d{9}$/, "Invalid mobile number"),
        type: z.enum(["return", "exchange", "question"]),
        orderNumber: z.string().min(1, "Order number required"),
        itemDescription: z.string().min(1, "Item description required"),
        reason: z.string().min(1, "Reason required"),
        extraDetails: z.string().optional().default(""),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
      const { mobile, type, orderNumber, itemDescription, reason, extraDetails } = parsed.data;
      const ticketNumber = `BES-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
      const request = await storage.createSupportRequest({ ticketNumber, mobile, type, orderNumber, itemDescription, reason, extraDetails });
      res.json(request);
    } catch (error) {
      console.error("Support request error:", error);
      res.status(500).json({ message: "Failed to submit request. Please try again." });
    }
  });

  // Questions typed into the website chat.
  app.post("/api/support/chat", chatLimiter, async (req, res) => {
    try {
      const schema = z.object({
        message: z.string().trim().min(1, "Type a question").max(500, "Please keep your question under 500 characters"),
        history: z
          .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(1000) }))
          .max(8)
          .optional()
          .default([]),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
      const { message, history } = parsed.data;
      const pincode = findPincode(message);
      const [products, delivery] = await Promise.all([
        storage.getProducts(),
        pincode ? checkPincodeServiceability(pincode) : null,
      ]);
      res.json(await answerQuestion(message, history, products, delivery));
    } catch (error) {
      console.error("Chat question error:", error);
      res.status(500).json({ message: "Something went wrong. Please try again." });
    }
  });

  // Account deletion request (required by Google Play). Logged-in users are
  // matched by session; others give the mobile number on their account.
  app.post("/api/account/delete-request", supportLimiter, async (req, res) => {
    try {
      const schema = z.object({
        mobile: z.string().regex(/^[6-9]\d{9}$/, "Enter the 10-digit mobile number on your account").optional(),
        reason: z.string().max(500).optional().default(""),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
      let mobile = parsed.data.mobile;
      if (req.session.userId) {
        const user = await storage.getUserById(req.session.userId);
        if (user) mobile = user.mobile;
      }
      if (!mobile) return res.status(400).json({ message: "Enter the 10-digit mobile number on your account" });
      const ticketNumber = `DEL-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
      const request = await storage.createSupportRequest({
        ticketNumber,
        mobile,
        type: "account_deletion",
        orderNumber: "-",
        itemDescription: "Delete account and personal data",
        reason: parsed.data.reason || "Customer asked to delete their account",
        extraDetails: req.session.userId ? "Requested while signed in" : "Requested from the website form",
      });
      res.json({ ticketNumber: request.ticketNumber });
    } catch (error) {
      console.error("Account deletion request error:", error);
      res.status(500).json({ message: "Failed to submit request. Please try again." });
    }
  });

  app.get("/api/admin/support-requests", requireAdmin, async (_req, res) => {
    const requests = await storage.getSupportRequests();
    res.json(requests);
  });

  app.patch("/api/admin/support-requests/:id/status", requireAdmin, async (req, res) => {
    const id = parseInt(req.params.id);
    const { status } = req.body;
    if (!["pending", "processing", "resolved", "rejected"].includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }
    const updated = await storage.updateSupportRequestStatus(id, status);
    if (!updated) return res.status(404).json({ message: "Request not found" });
    res.json(updated);
  });

  app.get("/api/admin/dashboard", requireAdmin, async (_req, res) => {
    const stats = await storage.getDashboardStats();
    res.json(stats);
  });

  app.get("/api/admin/dashboard/metrics", requireAdmin, async (_req, res) => {
    const metrics = await storage.getDashboardMetrics();
    res.json(metrics);
  });

  app.get("/api/admin/dashboard/trends", requireAdmin, async (req, res) => {
    const raw = String(req.query.period || "monthly");
    const period = (["weekly", "monthly", "quarterly"].includes(raw) ? raw : "monthly") as
      | "weekly"
      | "monthly"
      | "quarterly";
    const trend = await storage.getDashboardTrends(period);
    res.json({ period, trend });
  });

  app.get("/api/admin/dashboard/category-sales", requireAdmin, async (req, res) => {
    const raw = String(req.query.period || "mtd");
    const period = (["ld", "wtd", "mtd", "ytd"].includes(raw) ? raw : "mtd") as "ld" | "wtd" | "mtd" | "ytd";

    const now = new Date();
    let start: Date;
    let end: Date = now;
    if (period === "ld") {
      start = new Date(now); start.setDate(start.getDate() - 1); start.setHours(0, 0, 0, 0);
      end = new Date(now); end.setDate(end.getDate() - 1); end.setHours(23, 59, 59, 999);
    } else if (period === "wtd") {
      start = new Date(now);
      const dayOfWeek = start.getDay();
      const diff = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      start.setDate(start.getDate() - diff);
      start.setHours(0, 0, 0, 0);
    } else if (period === "mtd") {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
    } else {
      start = new Date(now.getFullYear(), 0, 1);
    }

    const categories = await storage.getSalesByCategory(start, end);
    res.json({ period, categories });
  });

  app.get("/api/admin/customers", requireAdmin, async (_req, res) => {
    const customers = await storage.getCustomerDetails();
    res.json(customers);
  });

  app.get("/api/admin/orders", requireAdmin, async (req, res) => {
    const status = req.query.status as string | undefined;
    const startDate = req.query.startDate ? new Date(req.query.startDate as string) : undefined;
    const endDate = req.query.endDate ? new Date(req.query.endDate as string) : undefined;
    const allOrders = await storage.getOrders({ status: status || undefined, startDate, endDate });
    res.json(allOrders);
  });

  app.patch("/api/admin/orders/:id/status", requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const { status } = req.body;
    if (!ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }
    const order = await storage.updateOrderStatus(id, status);
    if (!order) return res.status(404).json({ message: "Order not found" });
    res.json(order);
  });

  app.get("/api/admin/orders/:id/items", requireAdmin, async (req, res) => {
    const items = await storage.getOrderItems(Number(req.params.id));
    res.json(items);
  });

  app.get("/api/admin/sales", requireAdmin, async (req, res) => {
    const days = Number(req.query.days) || 30;
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    const [report, topProducts, categoryBreakdown, grossProfit] = await Promise.all([
      storage.getSalesReport(startDate, endDate),
      storage.getTopSellingProducts(10),
      storage.getSalesByCategory(startDate, endDate),
      storage.getGrossProfit(startDate, endDate),
    ]);
    res.json({ report, topProducts, categoryBreakdown, grossProfit });
  });

  app.get("/api/admin/stores", requireAdmin, async (_req, res) => {
    const allStores = await storage.getStores();
    res.json(allStores);
  });

  app.post("/api/admin/stores", requireAdmin, async (req, res) => {
    try {
      const store = await storage.createStore(req.body);
      res.json(store);
    } catch (error) {
      res.status(500).json({ message: "Failed to create store" });
    }
  });

  app.patch("/api/admin/stores/:id", requireAdmin, async (req, res) => {
    const store = await storage.updateStore(Number(req.params.id), req.body);
    if (!store) return res.status(404).json({ message: "Store not found" });
    res.json(store);
  });

  app.delete("/api/admin/stores/:id", requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ message: "Invalid store id" });
    }
    try {
      const deleted = await storage.deleteStore(id);
      if (!deleted) return res.status(404).json({ message: "Store not found" });
      res.json({ success: true });
    } catch (error) {
      console.error("Delete store error:", error);
      res.status(500).json({ message: "Failed to delete store" });
    }
  });

  app.get("/api/admin/inventory", requireAdmin, async (req, res) => {
    const productId = req.query.productId ? Number(req.query.productId) : undefined;
    const storeId = req.query.storeId ? Number(req.query.storeId) : undefined;
    const inv = await storage.getInventory({ productId, storeId });
    res.json(inv);
  });

  app.patch("/api/admin/inventory/:id", requireAdmin, async (req, res) => {
    const { quantity } = req.body;
    const updated = await storage.updateInventoryQuantity(Number(req.params.id), quantity);
    if (!updated) return res.status(404).json({ message: "Inventory record not found" });
    res.json(updated);
  });

  app.post("/api/admin/inventory", requireAdmin, async (req, res) => {
    try {
      const inv = await storage.upsertInventory(req.body);
      res.json(inv);
    } catch (error) {
      res.status(500).json({ message: "Failed to update inventory" });
    }
  });

  // ---- Admin Article/Product management ----
  app.get("/api/admin/products", requireAdmin, async (_req, res) => {
    const productsList = await storage.getProducts();
    const stockRows = await db
      .select({ productId: inventory.productId, total: sql<number>`SUM(${inventory.quantity})` })
      .from(inventory)
      .groupBy(inventory.productId);
    const stockMap = new Map(stockRows.map(r => [r.productId, Number(r.total)]));
    res.json(productsList.map(p => ({ ...p, totalStock: stockMap.get(p.id) ?? 0 })));
  });

  app.post("/api/admin/products", requireAdmin, async (req, res) => {
    try {
      const { sizeQty, ...rawRest } = req.body as { sizeQty?: Record<string, number> } & Record<string, any>;
      const images: string[] = Array.isArray(rawRest.images) ? rawRest.images.filter((s: any) => typeof s === "string" && s) : [];
      const rest = {
        ...rawRest,
        images,
        imageUrl: rawRest.imageUrl || images[0] || "",
        price: rawRest.price || "0",
        costPrice: rawRest.costPrice || "0",
      };
      const parsed = insertProductSchema.safeParse(rest);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.issues[0].message });
      }
      await externalizeProductImages(parsed.data);
      const product = await storage.createProduct(parsed.data);
      const barcode = generateEAN13Barcode(product.id);
      const sizeBarcodes = generateSizeBarcodes(barcode, (parsed.data.sizes as string[]) || []);
      const updated = await storage.updateProduct(product.id, { barcode, sizeBarcodes } as any);

      // Create per-size inventory records in the default (first active) store
      if (sizeQty && Object.keys(sizeQty).length > 0) {
        const defaultStoreId = pickDefaultStoreId(await storage.getStores());
        if (defaultStoreId) {
          await Promise.all(
            Object.entries(sizeQty).map(([size, quantity]) =>
              storage.upsertInventory({ productId: product.id, storeId: defaultStoreId, size, quantity, reservedQty: 0 })
            )
          );
        }
      }

      res.json(updated ?? product);
    } catch (error: any) {
      if (error?.code === "23505" && error?.constraint?.includes("barcode")) {
        return res.status(409).json({ message: "Barcode conflict. Please try again." });
      }
      console.error("Failed to create product:", error);
      res.status(500).json({ message: "Failed to create product" });
    }
  });

  app.patch("/api/admin/products/:id", requireAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ message: "Invalid id" });
      const body = req.body as Record<string, any>;
      const patch: Record<string, any> = {};
      const passThrough = ["name", "description", "price", "costPrice", "vendor", "imageUrl", "category", "subcategory", "sizes", "barcode"];
      for (const k of passThrough) if (k in body) patch[k] = body[k];
      if (Array.isArray(body.images)) {
        const imgs = body.images.filter((s: any) => typeof s === "string" && s);
        patch.images = imgs;
        if (!patch.imageUrl && imgs[0]) patch.imageUrl = imgs[0];
      }
      // Regenerate sizeBarcodes if sizes or barcode changed
      if ("sizes" in patch || "barcode" in patch) {
        const existing = await storage.getProduct(id);
        const parentBarcode = "barcode" in patch ? patch.barcode : existing?.barcode;
        const sizes: string[] = "sizes" in patch ? (patch.sizes || []) : ((existing?.sizes as string[]) || []);
        patch.sizeBarcodes = generateSizeBarcodes(parentBarcode, sizes);
      }
      await externalizeProductImages(patch);
      const updated = await storage.updateProduct(id, patch);
      if (!updated) return res.status(404).json({ message: "Product not found" });
      res.json(updated);
    } catch (error: any) {
      console.error("Failed to update product:", error);
      res.status(500).json({ message: error?.message || "Failed to update product" });
    }
  });

  app.delete("/api/admin/products/:id", requireAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ message: "Invalid id" });
      const result = await storage.deleteProduct(id);
      if (result.blocked) {
        const message = result.reason === "stock"
          ? `Cannot delete: this article still has ${result.stock} unit${result.stock === 1 ? "" : "s"} of physical stock across stores. Bring stock to zero before deleting.`
          : "This article appears in past orders and cannot be deleted (it would corrupt sales history).";
        return res.status(409).json({ message, reason: result.reason });
      }
      if (!result.success) return res.status(404).json({ message: "Product not found" });
      res.json({ success: true });
    } catch (error: any) {
      console.error("Failed to delete product:", error);
      res.status(500).json({ message: error?.message || "Failed to delete product" });
    }
  });

  app.post("/api/admin/products/bulk-csv", requireAdmin, async (req, res) => {
    const { csv } = req.body as { csv: string };
    if (!csv || typeof csv !== "string") return res.status(400).json({ message: "CSV content required" });

    // Minimal RFC 4180-compatible CSV parser (handles quoted fields with commas/newlines)
    function parseCSV(text: string): string[][] {
      const rows: string[][] = [];
      let row: string[] = [];
      let field = "";
      let inQuotes = false;
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        const next = text[i + 1];
        if (inQuotes) {
          if (ch === '"' && next === '"') { field += '"'; i++; }
          else if (ch === '"') { inQuotes = false; }
          else { field += ch; }
        } else {
          if (ch === '"') { inQuotes = true; }
          else if (ch === ',') { row.push(field.trim()); field = ""; }
          else if (ch === '\n' || (ch === '\r' && next === '\n')) {
            if (ch === '\r') i++;
            row.push(field.trim()); field = "";
            if (row.some(Boolean)) rows.push(row);
            row = [];
          } else { field += ch; }
        }
      }
      if (field || row.length) { row.push(field.trim()); if (row.some(Boolean)) rows.push(row); }
      return rows;
    }

    const rows = parseCSV(csv.trim());
    if (rows.length < 2) return res.status(400).json({ message: "CSV must have a header row and at least one data row" });

    const headers = rows[0].map((h) => h.toLowerCase().replace(/\s+/g, ""));
    const col = (name: string) => headers.indexOf(name);

    const required = ["name", "price", "category", "subcategory"];
    const missing = required.filter((h) => col(h) === -1);
    if (missing.length) return res.status(400).json({ message: `Missing required columns: ${missing.join(", ")}` });

    const VALID_CATEGORIES = ["Mens", "Ladies", "Kids", "Accessories", "Footwear", "Cosmetics"];
    const imported: number[] = [];
    const errors: { row: number; reason: string }[] = [];

    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const get = (name: string) => (col(name) !== -1 ? r[col(name)] ?? "" : "");
      const rowNum = i + 1;

      const name = get("name");
      const price = get("price");
      const category = get("category");
      const subcategory = get("subcategory");

      if (!name) { errors.push({ row: rowNum, reason: "Name is required" }); continue; }
      if (!price || isNaN(Number(price))) { errors.push({ row: rowNum, reason: "Price must be a number" }); continue; }
      if (!VALID_CATEGORIES.includes(category)) { errors.push({ row: rowNum, reason: `Invalid category '${category}'` }); continue; }
      if (!subcategory) { errors.push({ row: rowNum, reason: "Subcategory is required" }); continue; }

      const costPrice = get("costprice") || get("cost_price") || "0";
      const imageUrl = get("imageurl") || get("image_url") || get("image") || "https://images.unsplash.com/photo-1523381210434-271e8be1f52b?w=800";
      const description = get("description") || "";
      const sizes = getSizesForProduct(category, subcategory);

      try {
        const product = await storage.createProduct({ name, description, price, costPrice, imageUrl, category, subcategory, sizes });
        const barcode = generateEAN13Barcode(product.id);
        const sizeBarcodes = generateSizeBarcodes(barcode, (product.sizes as string[]) || []);
        await storage.updateProduct(product.id, { barcode, sizeBarcodes } as any);
        imported.push(product.id);
      } catch (err: any) {
        errors.push({ row: rowNum, reason: err?.message || "Database error" });
      }
    }

    if (imported.length > 0) {
      // Invalidation happens client-side; no server action needed
    }

    res.json({ imported: imported.length, errors });
  });

  // Optionally restore a curated demo catalogue. Idempotent + additive:
  // existing products are never wiped or overwritten — products already present
  // (matched by name) are skipped, and only missing ones are created with valid
  // EAN-13 + per-size barcodes.
  app.post("/api/admin/seed-demo-catalogue", requireAdmin, async (_req, res) => {
    try {
      const result = await seedDemoCatalogue();
      res.json(result);
    } catch (error: any) {
      console.error("Failed to seed demo catalogue:", error);
      res.status(500).json({ message: error?.message || "Failed to seed demo catalogue" });
    }
  });

  app.post("/api/admin/generate-product-images", requireAdmin, async (req, res) => {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({ message: "OpenAI API key not configured" });
    }
    const { name, category, subcategory, description, referenceImage } = req.body as {
      name: string; category?: string; subcategory?: string; description?: string; referenceImage?: string;
    };
    if (!name) return res.status(400).json({ message: "Product name required" });
    const baseDesc = [name, category, subcategory, description].filter(Boolean).join(", ");
    const styles = [
      "professional product photography on a pure white seamless background, clean studio lighting, full garment visible, sharp focus, high detail, no model, no text, no logos",
      "extreme close-up detail shot showing the fabric weave, stitching, trims and texture, soft natural lighting, macro photography, shallow depth of field, no model, no text, no logos",
      "fashion editorial photo of a model wearing the item, natural soft lighting, neutral studio backdrop, full-body shot, magazine quality, no text, no logos",
    ];
    const labels = ["Product", "Close Look", "On Model"];

    // Load reference image buffer if provided (data URL or http URL) and normalize to PNG via sharp
    let refBuffer: Buffer | null = null;
    if (referenceImage) {
      try {
        let raw: Buffer | null = null;
        if (referenceImage.startsWith("data:")) {
          const b64 = referenceImage.split(",")[1] || "";
          raw = Buffer.from(b64, "base64");
        } else if (/^https?:\/\//.test(referenceImage)) {
          const r = await fetch(referenceImage);
          if (r.ok) raw = Buffer.from(await r.arrayBuffer());
        }
        if (raw) {
          const sharp = (await import("sharp")).default;
          refBuffer = await sharp(raw)
            .rotate()
            .resize(1024, 1024, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 1 } })
            .png()
            .toBuffer();
          console.log("[generate-product-images] reference normalized:", refBuffer.length, "bytes");
        }
      } catch (e) {
        console.warn("[generate-product-images] reference image load failed:", e);
      }
    }

    const fidelity = refBuffer
      ? "Use the supplied image as the absolute reference. Keep the garment identical: same exact colour, hue, pattern, print placement, fabric texture, cut, length, neckline, sleeves, trims and any embroidery. Do not invent new colours, prints or details. Only change the framing/setting as described. "
      : "";

    try {
      const results = await Promise.all(
        styles.map(async (style, i) => {
          const prompt = `${fidelity}${baseDesc} fashion item. ${style}.`;
          let r: Response;
          if (refBuffer) {
            const fd = new FormData();
            fd.append("model", "gpt-image-1");
            fd.append("prompt", prompt);
            fd.append("n", "1");
            fd.append("size", "1024x1024");
            fd.append("input_fidelity", "high");
            fd.append("quality", "high");
            fd.append("image[]", new Blob([new Uint8Array(refBuffer)], { type: "image/png" }), "reference.png");
            r = await fetch("https://api.openai.com/v1/images/edits", {
              method: "POST",
              headers: { Authorization: `Bearer ${apiKey}` },
              body: fd,
            });
          } else {
            r = await fetch("https://api.openai.com/v1/images/generations", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
              body: JSON.stringify({ model: "gpt-image-1", prompt, n: 1, size: "1024x1024" }),
            });
          }
          const data = await r.json();
          const first = data.data?.[0];
          const url = first?.url || (first?.b64_json ? `data:image/png;base64,${first.b64_json}` : null);
          if (!r.ok || !url) {
            console.error(`[generate-product-images] ${labels[i]} failed:`, r.status, JSON.stringify(data).slice(0, 500));
            return { label: labels[i], url: null, error: data.error?.message || `HTTP ${r.status}` };
          }
          return { label: labels[i], url, error: null };
        })
      );
      const images = results.filter((r) => r.url).map((r) => r.url) as string[];
      if (images.length === 0) {
        const firstErr = results.find((r) => r.error)?.error || "All image generations failed";
        return res.status(502).json({ message: firstErr, results });
      }
      res.json({ images, results, usedReference: !!refBuffer });
    } catch (err: any) {
      console.error("Image generation failed:", err);
      res.status(500).json({ message: err?.message || "Failed to generate images" });
    }
  });

  // NOTE: The legacy `POST /api/orders` route was removed for security.
  // It created orders and deducted inventory without any proof of payment,
  // and trusted client-supplied prices. All order creation now flows through
  // the payment-gated `/api/payment/create-order` + `/api/payment/verify`
  // endpoints, which compute authoritative prices from the catalog and bind
  // the order to a verified Razorpay payment.

  app.get("/api/orders", requireAuth, async (req, res) => {
    const user = (req as any).user;
    const userOrders = await storage.getOrdersByUser(user.id);
    res.json(userOrders);
  });

  app.get("/api/orders/:id", requireAuth, async (req, res) => {
    const user = (req as any).user;
    const order = await storage.getOrder(Number(req.params.id));
    if (!order || order.userId !== user.id) {
      return res.status(404).json({ message: "Order not found" });
    }
    const items = await storage.getOrderItems(order.id);
    res.json({ ...order, items });
  });

  // GST invoice for the customer's own paid order
  app.get("/api/orders/:id/invoice", requireAuth, async (req, res) => {
    const user = (req as any).user;
    const order = await storage.getOrder(Number(req.params.id));
    if (!order || order.userId !== user.id || order.paymentStatus !== "paid" || !order.invoiceNumber) {
      return res.status(404).json({ message: "Invoice not found" });
    }
    const items = await storage.getOrderItems(order.id);
    res.type("html").send(generateInvoiceHTML(buildInvoiceData(order, items, user, await storage.getProducts())));
  });

  app.get(api.products.list.path, async (req, res) => {
    const productsList = await storage.getProducts();
    res.json(productsList);
  });

  app.get(api.products.getByCategory.path, async (req, res) => {
    const category = req.params.category;
    const subcategory = req.query.subcategory as string | undefined;
    
    if (subcategory) {
      const productsList = await storage.getProductsByCategoryAndSubcategory(category, subcategory);
      res.json(productsList);
    } else {
      const productsList = await storage.getProductsByCategory(category);
      res.json(productsList);
    }
  });

  // Search endpoint — must be registered before /api/products/:id to avoid conflict
  app.get("/api/products/search", async (req, res) => {
    const q = String(req.query.q ?? "").trim();
    if (q.length < 2) return res.status(400).json({ message: "Query must be at least 2 characters" });
    if (q.length > 100) return res.status(400).json({ message: "Query too long" });
    const results = await storage.searchProducts(q);
    res.json(results);
  });

  app.get(api.products.get.path, async (req, res) => {
    const id = Number(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ message: "Invalid product ID" });
    }
    
    const product = await storage.getProduct(id);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }
    res.json(product);
  });

  // ---------------------------------------------------------------------------
  // Razorpay payment routes
  // ---------------------------------------------------------------------------

  // Expose Razorpay config status + key ID to the client
  app.get("/api/payment/config", (_req, res) => {
    res.json({ configured: isRazorpayConfigured(), keyId: getRazorpayKeyId() });
  });

  const paymentOrderSchema = z.object({
    items: z.array(z.object({
      productId: z.number(),
      quantity: z.number().int().min(1),
      size: z.string().optional(),
    })).min(1),
    shippingName: z.string().min(1),
    shippingAddress: z.string().min(1),
    shippingCity: z.string().min(1),
    shippingState: z.string().min(1),
    shippingPincode: z.string().regex(/^\d{6}$/),
    shippingPhone: z.string().regex(/^[6-9]\d{9}$/),
    paymentMethod: z.string().min(1),
    deliverySlot: z.enum(["standard", "express"]).optional(),
  });

  // Courier answer for a pincode, or null when Shiprocket is off or not answering.
  const courierCache = new Map<string, { at: number; value: { serviceable: boolean; days: number } }>();
  async function courierEstimate(pincode: string): Promise<{ serviceable: boolean; days: number } | null> {
    if (!isShiprocketConfigured() || !/^\d{6}$/.test(pincode)) return null;
    const hit = courierCache.get(pincode);
    if (hit && Date.now() - hit.at < 60 * 60 * 1000) return hit.value;
    try {
      const couriers = await checkServiceability("380054", pincode); // Ahmedabad warehouse
      const days = couriers.map((c) => c.estimatedDays).filter((d) => d > 0);
      const value = { serviceable: couriers.length > 0, days: days.length ? Math.min(...days) : 5 };
      if (courierCache.size > 5000) courierCache.clear();
      courierCache.set(pincode, { at: Date.now(), value });
      return value;
    } catch (err) {
      console.error("[Delivery] courier check failed:", err);
      return null;
    }
  }

  // Delivery date and fee shown on product pages
  app.get("/api/delivery/check/:pincode", async (req, res) => {
    try {
      const pincode = String(req.params.pincode || "").trim();
      const estimate = await checkPincodeServiceability(pincode);
      const courier = estimate.serviceable ? await courierEstimate(pincode) : null;
      if (courier && !courier.serviceable) {
        return res.json({ serviceable: false, pincode, message: "Sorry, we don't deliver to this pincode yet. We're expanding soon!" });
      }
      res.json({ ...estimate, expressFee: null, deliveryDays: courier ? courier.days + 2 : estimate.deliveryDays });
    } catch (err) {
      console.error("[Delivery] check failed:", err);
      res.status(500).json({ message: "Could not check delivery." });
    }
  });

  // Delivery slots for a pincode (same data the server uses to price delivery)
  app.get("/api/delivery/slots/:pincode", async (req, res) => {
    try {
      const pincode = String(req.params.pincode || "").trim();
      const result = await getDeliverySlots(pincode);
      const courier = await courierEstimate(pincode);
      if (courier?.serviceable) {
        for (const slot of result.slots) {
          if (slot.id !== "standard") continue;
          slot.estimatedDays = `${courier.days}-${courier.days + 2}`;
          slot.description = `Delivered in ${slot.estimatedDays} business days`;
        }
      }
      res.json(result);
    } catch (err) {
      console.error("[Delivery] slots failed:", err);
      res.status(500).json({ serviceable: false, slots: [], message: "Could not load delivery slots." });
    }
  });

  // Step 1: Create a Razorpay order — server computes the authoritative total
  // (catalog prices + server-computed delivery fee). Refuses with 503 when
  // Razorpay keys are not configured.
  app.post("/api/payment/create-order", requireRazorpayConfigured, requireAuth, async (req, res) => {
    try {
      const parsed = paymentOrderSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });

      const { items, shippingPincode, deliverySlot } = parsed.data;

      // Authoritative pricing: ignore client-supplied prices and compute the
      // total from catalog prices stored in the database.
      const products = await storage.getProducts();
      const productById = new Map(products.map((p) => [p.id, p]));

      let subtotal = 0;
      for (const item of items) {
        const product = productById.get(item.productId);
        if (!product) {
          return res.status(400).json({ message: `Invalid product in cart (id ${item.productId})` });
        }
        subtotal += Number(product.price) * item.quantity;
      }

      // Never take money for something we cannot send.
      const wanted = new Map<string, { productId: number; size?: string; quantity: number }>();
      for (const item of items) {
        const key = `${item.productId}|${item.size ?? ""}`;
        const line = wanted.get(key) ?? { productId: item.productId, size: item.size, quantity: 0 };
        line.quantity += item.quantity;
        wanted.set(key, line);
      }
      for (const line of Array.from(wanted.values())) {
        const free = await storage.getSellableStock(line.productId, line.size);
        if (free < line.quantity) {
          const name = productById.get(line.productId)!.name;
          const size = line.size && line.size !== "Free Size" ? ` in size ${line.size}` : "";
          return res.status(409).json({
            message: free > 0 ? `Only ${free} left of ${name}${size}. Please change the quantity.` : `${name}${size} is out of stock. Please remove it from your bag.`,
          });
        }
      }

      const { fee: deliveryFee, slot: chosenSlot } = await computeDeliveryFee(shippingPincode, deliverySlot ?? "standard", subtotal);
      const totalAmount = subtotal + deliveryFee;
      const receipt = `BESTA-${Date.now()}`;

      const rzpOrder = await createRazorpayOrder(totalAmount, receipt);

      res.json({
        razorpayOrderId: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        keyId: getRazorpayKeyId(),
        subtotal,
        deliveryFee,
        deliverySlot: chosenSlot,
        totalAmount,
        receipt,
      });
    } catch (error) {
      console.error("Create payment order error:", error);
      res.status(500).json({ message: "Failed to create payment order" });
    }
  });

  // Step 2: Verify payment + create DB order + issue GST invoice
  app.post("/api/payment/verify", requireRazorpayConfigured, requireAuth, async (req, res) => {
    try {
      const schema = z.object({
        razorpayOrderId: z.string(),
        razorpayPaymentId: z.string(),
        razorpaySignature: z.string(),
        items: z.array(z.object({
          productId: z.number(),
          quantity: z.number().int().min(1),
          size: z.string().optional(),
        })).min(1),
        shippingName: z.string().min(1),
        shippingAddress: z.string().min(1),
        shippingCity: z.string().min(1),
        shippingState: z.string().min(1),
        shippingPincode: z.string().regex(/^\d{6}$/),
        shippingPhone: z.string().regex(/^[6-9]\d{9}$/),
        paymentMethod: z.string().min(1),
        deliverySlot: z.enum(["standard", "express"]).optional(),
      });

      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });

      const {
        razorpayOrderId, razorpayPaymentId, razorpaySignature,
        items, shippingName, shippingAddress, shippingCity, shippingState,
        shippingPincode, shippingPhone, paymentMethod, deliverySlot,
      } = parsed.data;

      // Verify HMAC signature
      const signatureValid = verifyPaymentSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature);
      if (!signatureValid) {
        return res.status(400).json({ message: "Payment verification failed. Please contact support." });
      }

      const user = (req as any).user;

      // Authoritative pricing: never trust client-supplied prices/total.
      // Recompute every line from catalog prices stored in the database.
      const products = await storage.getProducts();
      const productById = new Map(products.map((p) => [p.id, p]));
      for (const item of items) {
        if (!productById.has(item.productId)) {
          return res.status(400).json({ message: `Invalid product in order (id ${item.productId})` });
        }
      }
      const pricedItems = items.map((item) => {
        const product = productById.get(item.productId)!;
        return {
          productId: item.productId,
          quantity: item.quantity,
          size: item.size,
          price: product.price,
          product,
        };
      });

      let subtotal = 0;
      for (const item of pricedItems) {
        subtotal += Number(item.price) * item.quantity;
      }
      // Same server-side delivery rules as create-order — never a client fee.
      const { fee: deliveryFee, slot: chosenSlot } = await computeDeliveryFee(shippingPincode, deliverySlot ?? "standard", subtotal);
      const authoritativeTotal = subtotal + deliveryFee;

      // Idempotency: never create a second order for the same payment. If this
      // payment was already processed, return the existing order instead of
      // minting a duplicate and deducting inventory again (replay protection).
      const existingOrder = await storage.getOrderByPaymentRef(razorpayOrderId, razorpayPaymentId);
      if (existingOrder) {
        return res.json({ ...existingOrder, items: await storage.getOrderItems(existingOrder.id) });
      }

      // Bind the order to the actual paid Razorpay amount: the captured
      // amount must equal catalog subtotal + server delivery fee, preventing
      // an attacker from paying a small amount for expensive goods. Fail
      // closed: if the Razorpay order can't be fetched, reject.
      {
        const paidOrder = await fetchRazorpayOrder(razorpayOrderId);
        const expectedPaise = Math.round(authoritativeTotal * 100);
        if (
          !paidOrder ||
          paidOrder.status !== "paid" ||
          paidOrder.amount !== expectedPaise ||
          paidOrder.amount_paid < expectedPaise
        ) {
          return res.status(400).json({ message: "Payment amount could not be verified. Please contact support." });
        }
      }

      // Compute GST breakdown for invoice (from authoritative prices)
      let totalGST = 0;
      for (const item of pricedItems) {
        const category = item.product.category || "Apparel";
        const gst = calculateGST(category, Number(item.price), item.quantity, shippingState);
        totalGST += gst.totalGST;
      }

      const invoiceNumber = await generateInvoiceNumber();
      const orderNumber = `BESTA-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

      // Create order in DB
      const order = await storage.createOrder({
        userId: user.id,
        orderNumber,
        status: "confirmed",  // payment already completed
        totalAmount: authoritativeTotal.toString(),
        deliverySlot: chosenSlot,
        deliveryFee: deliveryFee.toString(),
        shippingName,
        shippingAddress,
        shippingCity,
        shippingState,
        shippingPincode,
        shippingPhone,
        paymentMethod,
        razorpayOrderId,
        razorpayPaymentId,
        paymentStatus: "paid",
        invoiceNumber,
        gstAmount: (Math.round(totalGST * 100) / 100).toString(),
      });

      // ---------------------------------------------------------------
      // Nearest-store fulfillment — pick the closest store with stock
      // ---------------------------------------------------------------
      const cartItems = items.map(i => ({ productId: i.productId, quantity: i.quantity, size: i.size }));
      const nearestStore = await storage.findNearestStoreWithStock(cartItems, shippingPincode);

      let fulfilledStoreId: number | null = null;
      if (nearestStore) {
        fulfilledStoreId = nearestStore.id;
        console.log(`[Fulfillment] Order ${orderNumber} → ${nearestStore.name} (${nearestStore.city}, ~${Math.round(nearestStore.distance ?? 0)}km)`);
      }

      // Create order items + deduct inventory from the fulfilling store
      for (const item of pricedItems) {
        let assignedStoreId: number | null = fulfilledStoreId;

        // If nearest store doesn't have this specific item, fall back to any store
        if (fulfilledStoreId) {
          const inv = await storage.getInventoryByProductAndStore(item.productId, fulfilledStoreId, item.size);
          if (!inv || (inv.quantity - inv.reservedQty) < item.quantity) {
            // Fallback: find any store that has this item
            const allInv = await storage.getInventory({ productId: item.productId });
            const fallbackStore = allInv.find(i => (!item.size || i.size === item.size || !i.size) && (i.quantity - i.reservedQty) >= item.quantity);
            assignedStoreId = fallbackStore?.storeId || null;
          }
        } else {
          const allInv = await storage.getInventory({ productId: item.productId });
          const fallbackStore = allInv.find(i => (!item.size || i.size === item.size || !i.size) && (i.quantity - i.reservedQty) >= item.quantity);
          assignedStoreId = fallbackStore?.storeId || null;
        }

        await storage.createOrderItem({
          orderId: order.id,
          productId: item.productId,
          storeId: assignedStoreId,
          quantity: item.quantity,
          price: item.price,
          costPrice: item.product.costPrice ?? "0",
          size: item.size || null,
        });

        // Deduct inventory
        if (assignedStoreId) {
          const inv = await storage.getInventoryByProductAndStore(item.productId, assignedStoreId, item.size);
          if (inv) {
            await storage.updateInventoryQuantity(inv.id, inv.quantity - item.quantity);
          }
        }
      }

      // Update order with fulfillment store
      if (fulfilledStoreId) {
        await storage.updateOrderShipping(order.id, { fulfilledFromStoreId: fulfilledStoreId });
      }

      // ---------------------------------------------------------------
      // Shiprocket — create shipping order from the fulfilling store
      // ---------------------------------------------------------------
      try {
        const fulfillStore = fulfilledStoreId
          ? await storage.getStore(fulfilledStoreId)
          : null;

        const totalItems = pricedItems.reduce((sum, i) => sum + i.quantity, 0);
        const dims = estimatePackageDimensions(totalItems);

        const shiprocketItems = pricedItems.map(item => {
          const category = item.product.category || "Apparel";
          const gst = calculateGST(category, Number(item.price), 1, shippingState);
          return {
            name: item.product.name || "Product",
            sku: `BESTA-${item.productId}`,
            units: item.quantity,
            sellingPrice: Number(item.price),
            hsn: gst.hsnCode,
          };
        });

        const srResult = await createShiprocketOrder({
          orderNumber,
          orderDate: new Date().toISOString().split("T")[0],
          pickupLocation: fulfillStore?.name || "BESTA Ahmedabad SG Highway",
          billingName: shippingName,
          billingAddress: shippingAddress,
          billingCity: shippingCity,
          billingState: shippingState,
          billingPincode: shippingPincode,
          billingPhone: shippingPhone,
          billingEmail: user.email || "",
          shippingIsBilling: true,
          items: shiprocketItems,
          subTotal: subtotal,
          paymentMethod: "Prepaid",
          weight: dims.weight,
          length: dims.length,
          breadth: dims.breadth,
          height: dims.height,
        });

        if (srResult) {
          // Auto-assign AWB (cheapest courier)
          let awbInfo: { awbNumber: string; courierName: string; freightCharge: number } | null = null;
          if (srResult.shipmentId) {
            awbInfo = await generateAWB(srResult.shipmentId);
            if (awbInfo) {
              await requestPickup(srResult.shipmentId);
            }
          }

          await storage.updateOrderShipping(order.id, {
            shiprocketOrderId: String(srResult.orderId),
            shiprocketShipmentId: String(srResult.shipmentId),
            awbNumber: awbInfo?.awbNumber || srResult.awbNumber || undefined,
            courierName: awbInfo?.courierName || srResult.courierName || undefined,
            logisticsCost: awbInfo?.freightCharge ? String(awbInfo.freightCharge) : "0",
            status: "processing",
          });

          console.log(`[Shiprocket] Order ${orderNumber} → SR#${srResult.orderId} / Shipment#${srResult.shipmentId}${awbInfo ? ` / AWB: ${awbInfo.awbNumber} (${awbInfo.courierName})` : ""}`);
        }
      } catch (srErr) {
        console.error("[Shiprocket] Order creation failed (non-fatal):", srErr);
        // Order is still created — shipping can be assigned manually later
      }

      // Build and send GST invoice
      try {
        const orderItemsResult = await storage.getOrderItems(order.id);
        const invoiceData = buildInvoiceData(order, orderItemsResult, user, products);
        const invoiceHtml = generateInvoiceHTML(invoiceData);

        await sendInvoiceWhatsApp(shippingPhone, invoiceNumber, orderNumber, authoritativeTotal, invoiceHtml);
        if (user.email) await sendInvoiceEmail(user.email, invoiceNumber, orderNumber, invoiceHtml);
      } catch (invoiceErr) {
        console.error("Invoice delivery error (non-fatal):", invoiceErr);
      }

      // Return full order with items and fulfillment info
      const finalOrder = await storage.getOrder(order.id);
      res.json({ ...finalOrder, items: await storage.getOrderItems(order.id) });
    } catch (error) {
      console.error("Payment verify error:", error);
      res.status(500).json({ message: "Failed to process payment. Please contact support." });
    }
  });

  // Pincode serviceability check (checkout)
  app.get("/api/pincode/check", async (req, res) => {
    const pincode = String(req.query.pincode ?? "").trim();
    if (!/^\d{6}$/.test(pincode)) {
      return res.status(400).json({ serviceable: false, message: "Enter a valid 6-digit pincode" });
    }

    const courier = await courierEstimate(pincode);
    if (courier?.serviceable) {
      const range = `${courier.days}-${courier.days + 2}`;
      return res.json({ serviceable: true, estimatedDays: range, message: `Delivery available, estimated ${range} business days` });
    }
    // Courier check unavailable: use the same table that prices delivery.
    const estimate = courier ? null : await checkPincodeServiceability(pincode);
    if (estimate?.serviceable) {
      return res.json({ serviceable: true, estimatedDays: String(estimate.deliveryDays), message: estimate.message });
    }
    return res.json({
      serviceable: false,
      message: "Sorry, we don't deliver to this pincode yet. We're expanding soon!",
    });
  });

  // ---------------------------------------------------------------------------
  // Shiprocket shipping routes
  // ---------------------------------------------------------------------------

  // Expose Shiprocket config status
  app.get("/api/shipping/config", (_req, res) => {
    res.json({ configured: isShiprocketConfigured() });
  });

  // Track order shipment — customer-facing
  app.get("/api/orders/:id/tracking", requireAuth, async (req, res) => {
    const user = (req as any).user;
    const order = await storage.getOrder(Number(req.params.id));
    if (!order || order.userId !== user.id) {
      return res.status(404).json({ message: "Order not found" });
    }

    if (!order.shiprocketShipmentId) {
      return res.json({
        status: order.status,
        message: "Your order is being processed. Tracking will be available once shipped.",
        awbNumber: null,
        courierName: null,
        trackingUrl: null,
        activities: [],
      });
    }

    const tracking = await trackShipment(order.shiprocketShipmentId);
    if (!tracking) {
      return res.json({
        status: order.status,
        message: "Tracking information is being updated. Please check back later.",
        awbNumber: order.awbNumber,
        courierName: order.courierName,
        trackingUrl: order.trackingUrl,
        activities: [],
      });
    }

    // Update order status from Shiprocket tracking
    const mappedStatus = mapShiprocketStatus(tracking.shipmentStatus);
    if (mappedStatus !== order.status) {
      await storage.updateOrderShipping(order.id, {
        status: mappedStatus,
        trackingUrl: tracking.trackingUrl || undefined,
      });
    }

    res.json({
      status: mappedStatus,
      currentStatus: tracking.currentStatus,
      awbNumber: tracking.awbNumber || order.awbNumber,
      courierName: tracking.courierName || order.courierName,
      trackingUrl: tracking.trackingUrl || order.trackingUrl,
      estimatedDelivery: tracking.estimatedDelivery,
      activities: tracking.activities,
    });
  });

  // Get fulfillment info for an order (which store is shipping)
  app.get("/api/orders/:id/fulfillment", requireAuth, async (req, res) => {
    const user = (req as any).user;
    const order = await storage.getOrder(Number(req.params.id));
    if (!order || order.userId !== user.id) {
      return res.status(404).json({ message: "Order not found" });
    }

    // Customers never see which store or warehouse ships their order.
    res.json({
      shiprocketOrderId: order.shiprocketOrderId,
      awbNumber: order.awbNumber,
      courierName: order.courierName,
      trackingUrl: order.trackingUrl,
    });
  });

  // Shiprocket webhook — receives real-time status updates
  // Configure this URL in Shiprocket dashboard → Settings → Webhooks
  //
  // Real payload shape (from Shiprocket docs + live testing):
  //   order_id: "BESTA-xxx"          ← our orderNumber (what we passed during create)
  //   sr_order_id: 348456385         ← Shiprocket's internal order ID
  //   current_status: "IN TRANSIT"   ← text status
  //   current_status_id: 20          ← numeric status code
  //   shipment_status_id: 18         ← numeric shipment status
  //   awb: "19041424751540"
  //   courier_name: "Delhivery Surface"
  //   etd: "2023-05-23 15:40:19"
  //   scans: [{ date, status, activity, location, "sr-status", "sr-status-label" }]
  //   is_return: 0|1
  // ---------------------------------------------------------------------------
  app.post("/api/webhooks/shiprocket", async (req, res) => {
    // Verify Shiprocket webhook signature.
    // Shiprocket signs the raw request body with HMAC-SHA256 and sends the
    // hex digest in the X-Shiprocket-Signature header.
    // Endpoint is fail-closed: if the secret is not configured we reject all
    // requests rather than trusting arbitrary internet traffic.
    const shiprocketSecret = process.env.SHIPROCKET_WEBHOOK_SECRET;
    if (!shiprocketSecret) {
      console.error("[Shiprocket Webhook] Rejected: SHIPROCKET_WEBHOOK_SECRET is not configured");
      return res.status(503).json({ error: "Webhook endpoint not configured" });
    }
    const receivedSig = (req.headers["x-shiprocket-signature"] as string | undefined) ?? "";
    const rawBody = (req as any).rawBody;
    const bodyToSign = rawBody instanceof Buffer ? rawBody : Buffer.from(JSON.stringify(req.body));
    const expectedSig = crypto
      .createHmac("sha256", shiprocketSecret)
      .update(bodyToSign)
      .digest("hex");
    // timingSafeEqual requires equal-length buffers; treat a length mismatch
    // as an invalid signature rather than letting Node.js throw a RangeError.
    const receivedBuf = Buffer.from(receivedSig.toLowerCase());
    const expectedBuf = Buffer.from(expectedSig.toLowerCase());
    const sigValid =
      receivedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(receivedBuf, expectedBuf);
    if (!sigValid) {
      console.warn("[Shiprocket Webhook] Rejected: missing or invalid X-Shiprocket-Signature");
      return res.status(401).json({ error: "Invalid webhook signature" });
    }

    try {
      const {
        order_id,          // Our orderNumber (e.g. "BESTA-1716000000-ABCD")
        sr_order_id,       // Shiprocket's internal order ID
        current_status,    // Text: "IN TRANSIT", "DELIVERED", etc.
        current_status_id, // Numeric ID
        shipment_status_id,
        awb,
        courier_name,
        etd,
        scans,
        is_return,
      } = req.body;

      if (!order_id && !sr_order_id) {
        return res.status(200).json({ received: true, skipped: true });
      }

      // Find our order — first try by orderNumber (order_id), then by shiprocketOrderId
      let order: any = null;
      if (order_id) {
        order = await storage.getOrderByNumber(String(order_id));
      }
      if (!order && sr_order_id) {
        const allOrders = await storage.getOrders({});
        order = allOrders.find(o => o.shiprocketOrderId === String(sr_order_id));
      }

      if (!order) {
        console.warn(`[Shiprocket Webhook] Unknown order — order_id: ${order_id}, sr_order_id: ${sr_order_id}`);
        return res.status(200).json({ received: true });
      }

      // Map status using text first, fall back to numeric ID
      const mappedStatus = mapShiprocketStatus(
        current_status || String(shipment_status_id || current_status_id || "")
      );

      // Handle RTO (return to origin) — mark as returned if is_return=1
      const finalStatus = is_return === 1 && mappedStatus !== "rto" ? "rto" : mappedStatus;

      await storage.updateOrderShipping(order.id, {
        status: finalStatus,
        awbNumber: awb || order.awbNumber || undefined,
        courierName: courier_name || order.courierName || undefined,
        shiprocketOrderId: sr_order_id ? String(sr_order_id) : order.shiprocketOrderId || undefined,
      });

      console.log(
        `[Shiprocket Webhook] Order ${order.orderNumber} → ${finalStatus}` +
        ` (SR: "${current_status}" / status_id: ${shipment_status_id || current_status_id})` +
        `${awb ? ` AWB: ${awb}` : ""}${courier_name ? ` via ${courier_name}` : ""}` +
        `${etd ? ` ETA: ${etd}` : ""}`
      );

      // WhatsApp notifications on key milestones
      const notifyStatuses: Record<string, string> = {
        shipped: [
          `📦 Your BESTA order *${order.orderNumber}* has been shipped!`,
          awb ? `\nAWB: ${awb}` : "",
          courier_name ? `\nCourier: ${courier_name}` : "",
          etd ? `\nEstimated delivery: ${etd.split(" ")[0]}` : "",
          `\n\nTrack your order in the BESTA app.`,
        ].join(""),
        out_for_delivery: `🚚 Your BESTA order *${order.orderNumber}* is out for delivery today!\n\nPlease keep your phone handy. The delivery agent may call you.`,
        delivered: `✅ Your BESTA order *${order.orderNumber}* has been delivered!\n\nThank you for shopping with BESTA. We'd love to hear your feedback! 🙏`,
        rto: `⚠️ Your BESTA order *${order.orderNumber}* could not be delivered and is being returned.\n\nPlease contact us at customercare@bestafashion.in for assistance.`,
      };

      const msg = notifyStatuses[finalStatus];
      if (msg) {
        try { await sendSms(order.shippingPhone, msg); } catch { /* non-fatal */ }
      }

      res.status(200).json({ received: true, status: finalStatus });
    } catch (err) {
      console.error("[Shiprocket Webhook] Error:", err);
      res.status(200).json({ received: true }); // Always 200 to prevent retries
    }
  });

  // Admin: Check courier serviceability between two pincodes
  app.get("/api/admin/shipping/serviceability", requireAdmin, async (req, res) => {
    const pickup = String(req.query.pickup || "");
    const delivery = String(req.query.delivery || "");
    if (!pickup || !delivery) return res.status(400).json({ message: "pickup and delivery pincodes required" });

    try {
      res.json({ couriers: await checkServiceability(pickup, delivery) });
    } catch (err) {
      console.error(err);
      res.status(502).json({ message: "Shiprocket did not answer. Please try again." });
    }
  });

  // Admin: Cancel Shiprocket order
  app.post("/api/admin/orders/:id/cancel-shipment", requireAdmin, async (req, res) => {
    const order = await storage.getOrder(Number(req.params.id));
    if (!order) return res.status(404).json({ message: "Order not found" });

    if (!order.shiprocketOrderId) {
      return res.status(400).json({ message: "No Shiprocket order linked" });
    }

    const cancelled = await cancelShiprocketOrder(Number(order.shiprocketOrderId));
    if (cancelled) {
      await storage.updateOrderStatus(order.id, "cancelled");
      res.json({ message: "Shipment cancelled", orderId: order.id });
    } else {
      res.status(500).json({ message: "Failed to cancel Shiprocket shipment" });
    }
  });

  // ---------------------------------------------------------------------------

  // Sitemap — helps search engines discover all pages
  app.get("/sitemap.xml", async (_req, res) => {
    const base = process.env.SITE_URL || "https://bestafashion.in";
    const staticPaths = ["/", "/exchange-policy", "/shipping-policy", "/contact", "/terms", "/privacy",
      "/category/Mens", "/category/Ladies", "/category/Kids",
      "/category/Accessories", "/category/Footwear", "/category/Cosmetics"];

    let urls = staticPaths.map((p) =>
      `  <url><loc>${base}${p}</loc><changefreq>weekly</changefreq><priority>${p === "/" ? "1.0" : "0.8"}</priority></url>`
    );

    try {
      const products = await storage.getProducts();
      const productUrls = products.map((p) =>
        `  <url><loc>${base}/product/${p.id}</loc><changefreq>weekly</changefreq><priority>0.7</priority></url>`
      );
      urls = urls.concat(productUrls);
    } catch {
      // If DB is unavailable, return static-only sitemap
    }

    res.set("Content-Type", "application/xml");
    res.send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>`);
  });

  // ---------------------------------------------------------------------------
  // WhatsApp AI Stylist Webhook
  // Twilio sends incoming WhatsApp messages here
  // ---------------------------------------------------------------------------
  app.post("/api/webhooks/whatsapp", async (req, res) => {
    // Always respond with TwiML XML
    res.set("Content-Type", "text/xml");

    // Verify Twilio webhook signature.
    // Twilio signs every inbound webhook with HMAC-SHA1 over the full URL +
    // sorted form params, and sends the base64 result in X-Twilio-Signature.
    // Endpoint is fail-closed: if TWILIO_AUTH_TOKEN is absent we reject all
    // requests rather than trusting arbitrary internet traffic.
    const twilioAuthToken = process.env.TWILIO_AUTH_TOKEN;
    if (!twilioAuthToken || twilioAuthToken.length <= 10) {
      console.error("[AI Stylist] Rejected: TWILIO_AUTH_TOKEN is not configured");
      return res.status(503).send("<Response></Response>");
    }
    const twilioSig = (req.headers["x-twilio-signature"] as string | undefined) ?? "";
    if (!twilioSig) {
      console.warn("[AI Stylist] Rejected: missing X-Twilio-Signature header");
      return res.status(403).send("<Response></Response>");
    }
    // Reconstruct the full URL Twilio signed — must match exactly what is
    // registered in the Twilio console. Respects Replit's reverse-proxy headers.
    const protocol = req.headers["x-forwarded-proto"] || req.protocol || "https";
    const host = req.headers["x-forwarded-host"] || req.headers.host || "";
    const webhookUrl = `${protocol}://${host}/api/webhooks/whatsapp`;
    const twilioMod = await import("twilio");
    const validateRequest = (twilioMod as any).validateRequest ?? (twilioMod as any).default?.validateRequest;
    const sigValid = validateRequest(twilioAuthToken, twilioSig, webhookUrl, req.body);
    if (!sigValid) {
      console.warn("[AI Stylist] Rejected: invalid Twilio signature for URL", webhookUrl);
      return res.status(403).send("<Response></Response>");
    }

    try {
      const { Body: messageBody, From: from, To: to } = req.body;

      if (!messageBody || !from) {
        return res.send("<Response></Response>");
      }

      // Extract 10-digit Indian mobile from "whatsapp:+91XXXXXXXXXX"
      const mobile = from.replace("whatsapp:+91", "").replace("whatsapp:+", "");
      const userMessage = messageBody.trim();

      console.log(`[AI Stylist] Message from +91${mobile}: ${userMessage.substring(0, 100)}`);

      // Save user message
      await storage.addStylistMessage({
        mobile,
        role: "user",
        message: userMessage,
        productIds: null,
      });

      let reply: string;
      let productIds: number[] = [];

      if (isAIStylistConfigured()) {
        // Get conversation history
        const history = await storage.getStylistConversation(mobile);
        // Get product catalog
        const products = await storage.getProducts();

        const result = await processStylistMessage(mobile, userMessage, history, products);
        reply = result.reply;
        productIds = result.productIds;
      } else {
        // Demo mode — no OpenAI key
        reply = getDemoResponse(userMessage);
      }

      // Save assistant response
      await storage.addStylistMessage({
        mobile,
        role: "assistant",
        message: reply,
        productIds: productIds.length > 0 ? productIds.join(",") : null,
      });

      // Send reply via WhatsApp
      await sendWhatsApp(mobile, reply);

      console.log(`[AI Stylist] Replied to +91${mobile} (${productIds.length} products recommended)`);

      // Respond with empty TwiML (we send the reply via REST API instead)
      res.send("<Response></Response>");
    } catch (error) {
      console.error("[AI Stylist] Webhook error:", error);
      res.send("<Response></Response>");
    }
  });

  // Admin endpoint — AI Stylist stats
  app.get("/api/admin/stylist/stats", requireAdmin, async (_req, res) => {
    const stats = await storage.getStylistStats();
    res.json(stats);
  });

  // Admin endpoint — recent stylist conversations
  app.get("/api/admin/stylist/conversations", requireAdmin, async (_req, res) => {
    // Get unique mobiles with their latest message
    const allMessages = await storage.getStylistConversation("", 200);
    res.json(allMessages);
  });

  // ---------------------------------------------------------------------------
  // Wishlist routes
  // ---------------------------------------------------------------------------
  app.get("/api/wishlist", requireAuth, async (req, res) => {
    const userId = (req as any).user.id;
    const rows = await db
      .select({ product: products })
      .from(wishlists)
      .innerJoin(products, eq(wishlists.productId, products.id))
      .where(eq(wishlists.userId, userId));
    res.json(rows.map(r => r.product));
  });

  app.post("/api/wishlist/:productId", requireAuth, async (req, res) => {
    const userId = (req as any).user.id;
    const productId = parseInt(req.params.productId);
    if (isNaN(productId)) return res.status(400).json({ message: "Invalid product ID" });
    try {
      await db.insert(wishlists).values({ userId, productId }).onConflictDoNothing();
      res.json({ added: true });
    } catch {
      res.status(500).json({ message: "Failed to add to wishlist" });
    }
  });

  app.delete("/api/wishlist/:productId", requireAuth, async (req, res) => {
    const userId = (req as any).user.id;
    const productId = parseInt(req.params.productId);
    if (isNaN(productId)) return res.status(400).json({ message: "Invalid product ID" });
    await db.delete(wishlists).where(and(eq(wishlists.userId, userId), eq(wishlists.productId, productId)));
    res.json({ removed: true });
  });

  registerSizeProfileRoutes(app, requireAuth);

  // ---------------------------------------------------------------------------
  // Reviews routes
  // ---------------------------------------------------------------------------
  app.get("/api/products/:id/reviews", async (req, res) => {
    const productId = parseInt(req.params.id);
    if (isNaN(productId)) return res.status(400).json({ message: "Invalid product ID" });
    const rows = await db.select().from(reviews).where(eq(reviews.productId, productId)).orderBy(desc(reviews.createdAt));
    res.json(rows);
  });

  app.post("/api/products/:id/reviews", requireAuth, async (req, res) => {
    const userId = (req as any).user.id;
    const productId = parseInt(req.params.id);
    if (isNaN(productId)) return res.status(400).json({ message: "Invalid product ID" });
    const schema = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().max(500).default("") });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
    try {
      const [review] = await db.insert(reviews).values({ userId, productId, ...parsed.data })
        .onConflictDoUpdate({ target: [reviews.userId, reviews.productId], set: { rating: parsed.data.rating, comment: parsed.data.comment } })
        .returning();
      res.json(review);
    } catch {
      res.status(500).json({ message: "Failed to submit review" });
    }
  });

  await seedDatabase();

  return httpServer;
}

export type SeedStorage = Pick<
  IStorage,
  | "getStores"
  | "createStore"
  | "getProducts"
  | "upsertInventory"
  | "getUserByMobile"
  | "createUser"
  | "createProduct"
>;

export async function seedDatabase(storageImpl: SeedStorage = storage) {
  try {
    // Product catalogue is admin-managed via the Articles page.
    // Never auto-seed or wipe products. Only seed stores / admin.
    await seedStoresAndInventory(storageImpl);
    await seedAdminUser(storageImpl);
  } catch (error) {
    console.error("Error seeding database:", error);
  }
}

export async function seedAdminUser(storageImpl: SeedStorage = storage) {
  const adminMobile = process.env.ADMIN_MOBILE;
  const adminPin = process.env.ADMIN_PIN;

  if (!adminMobile || !adminPin) {
    console.warn("⚠️  ADMIN_MOBILE / ADMIN_PIN env vars not set — skipping admin seed. Set them in your .env to create the admin account.");
    return;
  }

  const existing = await storageImpl.getUserByMobile(adminMobile);
  if (existing) return;

  const hashedPin = await bcrypt.hash(adminPin, 10);
  await storageImpl.createUser({
    name: "Admin",
    mobile: adminMobile,
    email: process.env.ADMIN_EMAIL || "admin@besta.in",
    pin: hashedPin,
    birthday: "1990-01-01",
    role: "admin",
  });
  console.log(`Admin user seeded (mobile: ${adminMobile})`);
}

export async function seedStoresAndInventory(storageImpl: SeedStorage = storage) {
  const existingStores = await storageImpl.getStores();
  if (existingStores.length > 0) return;

  const storeData = [
    { name: "BESTA Mumbai Central", city: "Mumbai", state: "Maharashtra", pincode: "400008", address: "Ground Floor, Phoenix Mills, Lower Parel", phone: "022-24001234", isActive: true, latitude: "19.0073", longitude: "72.8311" },
    { name: "BESTA Delhi CP", city: "New Delhi", state: "Delhi", pincode: "110001", address: "N Block, Connaught Place", phone: "011-23451234", isActive: true, latitude: "28.6315", longitude: "77.2167" },
    { name: "BESTA Bangalore Indiranagar", city: "Bangalore", state: "Karnataka", pincode: "560038", address: "100 Feet Road, Indiranagar", phone: "080-25671234", isActive: true, latitude: "12.9784", longitude: "77.6408" },
    { name: "BESTA Chennai T Nagar", city: "Chennai", state: "Tamil Nadu", pincode: "600017", address: "Usman Road, T Nagar", phone: "044-24341234", isActive: true, latitude: "13.0418", longitude: "80.2341" },
    { name: "BESTA Kolkata Park Street", city: "Kolkata", state: "West Bengal", pincode: "700016", address: "22 Park Street", phone: "033-22291234", isActive: true, latitude: "22.5526", longitude: "88.3520" },
    { name: "BESTA Hyderabad Banjara Hills", city: "Hyderabad", state: "Telangana", pincode: "500034", address: "Road No. 2, Banjara Hills", phone: "040-23551234", isActive: true, latitude: "17.4156", longitude: "78.4347" },
    { name: "BESTA Pune FC Road", city: "Pune", state: "Maharashtra", pincode: "411004", address: "Fergusson College Road", phone: "020-25671234", isActive: true, latitude: "18.5247", longitude: "73.8409" },
    { name: "BESTA Ahmedabad SG Highway", city: "Ahmedabad", state: "Gujarat", pincode: "380054", address: "SG Highway, Bodakdev", phone: "079-26851234", isActive: true, latitude: "23.0395", longitude: "72.5112" },
    { name: "BESTA Jaipur MI Road", city: "Jaipur", state: "Rajasthan", pincode: "302001", address: "MI Road, C-Scheme", phone: "0141-2371234", isActive: true, latitude: "26.9124", longitude: "75.7873" },
    { name: "BESTA Lucknow Hazratganj", city: "Lucknow", state: "Uttar Pradesh", pincode: "226001", address: "Hazratganj Main Road", phone: "0522-2201234", isActive: true, latitude: "26.8512", longitude: "80.9462" },
  ];

  const createdStores = [];
  for (const s of storeData) {
    const store = await storageImpl.createStore(s);
    createdStores.push(store);
  }
  console.log(`Seeded ${createdStores.length} stores`);

  const allProducts = await storageImpl.getProducts();
  let invCount = 0;
  for (const product of allProducts) {
    const numStores = 3 + Math.floor(Math.random() * 5);
    const shuffledStores = [...createdStores].sort(() => Math.random() - 0.5).slice(0, numStores);
    for (const store of shuffledStores) {
      const qty = 5 + Math.floor(Math.random() * 46);
      await storage.upsertInventory({
        productId: product.id,
        storeId: store.id,
        quantity: qty,
        reservedQty: 0,
      });
      invCount++;
    }
  }
  console.log(`Seeded ${invCount} inventory records`);
}
