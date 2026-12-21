import sharp from "sharp";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "./db";
import { products } from "@shared/schema";
import { UPLOADS_DIR, UPLOADS_URL_PREFIX } from "./image-processor";

/**
 * The admin "Add Article" form sends photos as base64 data URLs. Stored as-is in
 * the products table, one photo makes /api/products several megabytes, which made
 * every storefront page slow. These helpers turn data URLs into compressed WebP
 * files in uploads/ and store the short /uploads/... URL instead.
 */

const DATA_URL_RE = /^data:image\/[a-z0-9.+-]+;base64,/i;

export function isDataUrl(value: unknown): value is string {
  return typeof value === "string" && DATA_URL_RE.test(value);
}

export async function externalizeImage(value: string): Promise<string> {
  if (!isDataUrl(value)) return value;
  const buffer = Buffer.from(value.slice(value.indexOf(",") + 1), "base64");
  const hash = crypto.createHash("sha1").update(buffer).digest("hex").slice(0, 16);
  const fileName = `inline-${hash}.webp`;
  const filePath = path.join(UPLOADS_DIR, fileName);
  if (!fs.existsSync(filePath)) {
    await sharp(buffer)
      .rotate()
      .resize(1500, 2000, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82, effort: 4 })
      .toFile(filePath);
  }
  return `${UPLOADS_URL_PREFIX}/${fileName}`;
}

/** Replaces data URLs in imageUrl / images of a product payload, in place. */
export async function externalizeProductImages<T extends { imageUrl?: unknown; images?: unknown }>(data: T): Promise<T> {
  if (isDataUrl(data.imageUrl)) {
    (data as any).imageUrl = await externalizeImage(data.imageUrl);
  }
  if (Array.isArray(data.images)) {
    (data as any).images = await Promise.all(
      data.images.map((img) => (isDataUrl(img) ? externalizeImage(img) : img)),
    );
  }
  return data;
}

/** One-off clean-up for products saved before this existed. Safe to run on every boot. */
export async function migrateInlineProductImages(log: (msg: string) => void = console.log): Promise<void> {
  const result = await db.execute(
    sql`SELECT id, image_url, images FROM products WHERE image_url LIKE 'data:%' OR images::text LIKE '%data:image%'`,
  );
  const rows: any[] = (result as any).rows ?? [];
  let fixed = 0;
  for (const row of rows) {
    try {
      const imageUrl = await externalizeImage(row.image_url ?? "");
      const images: string[] = await Promise.all(
        (Array.isArray(row.images) ? row.images : []).map((img: string) => externalizeImage(img)),
      );
      await db.update(products).set({ imageUrl, images }).where(eq(products.id, row.id));
      fixed++;
    } catch (err) {
      console.error(`inline image migration failed for product ${row.id}:`, err);
    }
  }
  if (fixed > 0) log(`Moved inline photos of ${fixed} product(s) to uploads/`);
}
