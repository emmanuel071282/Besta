import type { Express, RequestHandler } from "express";
import { and, desc, eq, notInArray } from "drizzle-orm";
import { getSizesForProduct, orderItems, orders, products, sizeProfileInputSchema, userSizeProfiles } from "@shared/schema";
import { db } from "./db";
import { predictSize } from "./size-predictor";

async function getSizeProfile(userId: number) {
  const [profile] = await db.select().from(userSizeProfiles).where(eq(userSizeProfiles.userId, userId));
  return profile;
}

export function registerSizeProfileRoutes(app: Express, requireAuth: RequestHandler) {
  app.get("/api/user/size-profile", requireAuth, async (req, res) => {
    res.json((await getSizeProfile((req as any).user.id)) ?? null);
  });

  app.post("/api/user/size-profile", requireAuth, async (req, res) => {
    const parsed = sizeProfileInputSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
    const values = { ...parsed.data, updatedAt: new Date() };
    const [saved] = await db
      .insert(userSizeProfiles)
      .values({ userId: (req as any).user.id, ...values })
      .onConflictDoUpdate({ target: userSizeProfiles.userId, set: values })
      .returning();
    res.json(saved);
  });

  app.get("/api/products/:id/size-recommendation", requireAuth, async (req, res) => {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId)) return res.status(400).json({ message: "Invalid product ID" });
    const [product] = await db
      .select({ category: products.category, subcategory: products.subcategory, sizes: products.sizes })
      .from(products)
      .where(eq(products.id, productId));
    if (!product) return res.status(404).json({ message: "Product not found" });

    const userId = (req as any).user.id;
    const [profile, history] = await Promise.all([
      getSizeProfile(userId),
      db
        .select({ category: products.category, subcategory: products.subcategory, size: orderItems.size })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .innerJoin(products, eq(orderItems.productId, products.id))
        .where(and(eq(orders.userId, userId), notInArray(orders.status, ["cancelled", "returned", "rto"])))
        .orderBy(desc(orders.createdAt))
        .limit(50),
    ]);
    const sizes = product.sizes?.length ? product.sizes : getSizesForProduct(product.category, product.subcategory);
    res.json({ ...predictSize(product, sizes, profile, history), hasProfile: !!profile });
  });
}
