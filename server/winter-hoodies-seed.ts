/**
 * Idempotent startup seed for the Ladies Winter Wear hoodie collection
 * (22 products under Ladies › Sweatshirts).
 *
 * Runs on every boot (workspace and production). For each product it checks
 * for an existing product with exactly the same name and only creates the
 * missing ones. It never modifies or deletes existing products, stock or orders.
 *
 * Creation mirrors POST /api/admin/products: create the product, then set an
 * EAN-13 barcode + per-size barcodes, then add per-size stock rows at the
 * default store (the first active store, see pickDefaultStoreId).
 *
 * Photos are static files shipped with the app in client/public/products/winter/
 * and served as /products/winter/<slug>.jpg (never base64 in the database).
 */
import {
  insertProductSchema,
  generateEAN13Barcode,
  generateSizeBarcodes,
  type Product,
  type InsertProduct,
  type Store,
  type InsertInventory,
} from "@shared/schema";
import { pickDefaultStoreId } from "./default-store";

export const WINTER_HOODIE_SIZES = ["XS", "S", "M", "L", "XL", "XXL"] as const;

export const STOCK_A: Record<string, number> = { XS: 30, S: 60, M: 90, L: 60, XL: 30, XXL: 30 };
export const STOCK_B: Record<string, number> = { XS: 20, S: 40, M: 60, L: 40, XL: 20, XXL: 20 };

export type WinterHoodie = {
  slug: string;
  name: string;
  description: string;
  stock: "A" | "B";
};

const RELAXED_TERRY = "Relaxed fit hoodie with kangaroo pocket. 60/40 cotton-poly terry, 280 GSM.";
const OVERSIZED_TERRY = "Oversize fit hoodie with kangaroo pocket. 60/40 cotton-poly terry, 280 GSM.";
const CROPPED_ZIP_FLEECE = "Relaxed fit hoodie without kangaroo pocket. 60/40 cotton-poly fleece, 310 GSM.";
const REGULAR_FLEECE = "Regular fit hoodie with kangaroo pocket. 60/40 cotton-poly fleece, 310 GSM.";
const JUST_A_GIRL = 'Oversize fit hoodie with kangaroo pocket and "I\'m Just A Girl" print. 60/40 cotton-poly terry, 280 GSM.';
const NY_BROOKLYN = 'Relaxed fit hoodie with "New York Brooklyn 1988" print. 60/40 cotton-poly fleece, 310 GSM.';

export const WINTER_HOODIES: WinterHoodie[] = [
  { slug: "relaxed-terry-hoodie-black", name: "Relaxed Fit Terry Hoodie - Black", description: RELAXED_TERRY, stock: "A" },
  { slug: "relaxed-terry-hoodie-dark-navy", name: "Relaxed Fit Terry Hoodie - Dark Navy", description: RELAXED_TERRY, stock: "A" },
  { slug: "relaxed-terry-hoodie-grey-melange", name: "Relaxed Fit Terry Hoodie - Grey Melange", description: RELAXED_TERRY, stock: "A" },
  { slug: "relaxed-terry-hoodie-sage-green", name: "Relaxed Fit Terry Hoodie - Sage Green", description: RELAXED_TERRY, stock: "A" },
  { slug: "relaxed-terry-hoodie-off-white", name: "Relaxed Fit Terry Hoodie - Off White", description: RELAXED_TERRY, stock: "A" },
  { slug: "oversized-terry-hoodie-off-white", name: "Oversized Terry Hoodie - Off White", description: OVERSIZED_TERRY, stock: "A" },
  { slug: "oversized-terry-hoodie-dark-grey", name: "Oversized Terry Hoodie - Dark Grey", description: OVERSIZED_TERRY, stock: "A" },
  { slug: "oversized-terry-hoodie-sage-green", name: "Oversized Terry Hoodie - Sage Green", description: OVERSIZED_TERRY, stock: "A" },
  { slug: "cropped-zip-fleece-hoodie-dark-navy", name: "Cropped Zip-Up Fleece Hoodie - Dark Navy", description: CROPPED_ZIP_FLEECE, stock: "B" },
  { slug: "cropped-zip-fleece-hoodie-black", name: "Cropped Zip-Up Fleece Hoodie - Black", description: CROPPED_ZIP_FLEECE, stock: "B" },
  { slug: "cropped-zip-fleece-hoodie-wine", name: "Cropped Zip-Up Fleece Hoodie - Wine", description: CROPPED_ZIP_FLEECE, stock: "B" },
  { slug: "cropped-zip-fleece-hoodie-olive", name: "Cropped Zip-Up Fleece Hoodie - Olive", description: CROPPED_ZIP_FLEECE, stock: "B" },
  { slug: "regular-fleece-hoodie-light-purple", name: "Regular Fit Fleece Hoodie - Light Purple", description: REGULAR_FLEECE, stock: "A" },
  { slug: "regular-fleece-hoodie-black", name: "Regular Fit Fleece Hoodie - Black", description: REGULAR_FLEECE, stock: "A" },
  { slug: "regular-fleece-hoodie-wine", name: "Regular Fit Fleece Hoodie - Wine", description: REGULAR_FLEECE, stock: "A" },
  { slug: "regular-fleece-hoodie-olive", name: "Regular Fit Fleece Hoodie - Olive", description: REGULAR_FLEECE, stock: "A" },
  { slug: "regular-fleece-hoodie-dark-navy", name: "Regular Fit Fleece Hoodie - Dark Navy", description: REGULAR_FLEECE, stock: "A" },
  { slug: "just-a-girl-oversized-hoodie-sage-green", name: '"I\'m Just A Girl" Oversized Hoodie - Sage Green', description: JUST_A_GIRL, stock: "B" },
  { slug: "just-a-girl-oversized-hoodie-black", name: '"I\'m Just A Girl" Oversized Hoodie - Black', description: JUST_A_GIRL, stock: "B" },
  { slug: "new-york-brooklyn-cropped-zip-hoodie-off-white", name: "New York Brooklyn Cropped Zip Hoodie - Off White", description: NY_BROOKLYN, stock: "B" },
  { slug: "new-york-brooklyn-cropped-zip-hoodie-dark-navy", name: "New York Brooklyn Cropped Zip Hoodie - Dark Navy", description: NY_BROOKLYN, stock: "B" },
  { slug: "new-york-brooklyn-cropped-zip-hoodie-wine", name: "New York Brooklyn Cropped Zip Hoodie - Wine", description: NY_BROOKLYN, stock: "B" },
];

export function winterHoodieImageUrl(slug: string): string {
  return `/products/winter/${slug}.jpg`;
}

/** The slice of storage this seed uses (same calls as the admin create route). */
export interface WinterSeedStorage {
  getProducts(): Promise<Product[]>;
  createProduct(product: InsertProduct): Promise<Product>;
  updateProduct(id: number, data: Partial<InsertProduct>): Promise<Product | undefined>;
  getStores(): Promise<Store[]>;
  upsertInventory(data: InsertInventory): Promise<unknown>;
}

/**
 * hasPhoto(slug) lets the caller skip products whose photo file is not shipped
 * yet, so a product is never created with a broken image. They are created on a
 * later boot once the photo exists (the seed is idempotent by name).
 */
export async function seedWinterHoodies(
  storage: WinterSeedStorage,
  hasPhoto: (slug: string) => boolean = () => true,
): Promise<{ created: number; skipped: number; waitingForPhoto: number }> {
  const existingNames = new Set((await storage.getProducts()).map((p) => p.name));
  const defaultStoreId = pickDefaultStoreId(await storage.getStores()); // same rule as POST /api/admin/products

  let created = 0;
  let skipped = 0;
  let waitingForPhoto = 0;
  for (const item of WINTER_HOODIES) {
    if (existingNames.has(item.name)) {
      skipped++;
      continue;
    }
    if (!hasPhoto(item.slug)) {
      waitingForPhoto++;
      continue;
    }
    const imageUrl = winterHoodieImageUrl(item.slug);
    const parsed = insertProductSchema.parse({
      name: item.name,
      description: item.description,
      price: "599",
      costPrice: "280",
      category: "Ladies",
      subcategory: "Sweatshirts",
      sizes: [...WINTER_HOODIE_SIZES],
      imageUrl,
      images: [imageUrl],
    });
    const product = await storage.createProduct(parsed);
    const barcode = generateEAN13Barcode(product.id);
    const sizeBarcodes = generateSizeBarcodes(barcode, [...WINTER_HOODIE_SIZES]);
    await storage.updateProduct(product.id, { barcode, sizeBarcodes } as any);

    if (defaultStoreId) {
      const qty = item.stock === "A" ? STOCK_A : STOCK_B;
      for (const size of WINTER_HOODIE_SIZES) {
        await storage.upsertInventory({ productId: product.id, storeId: defaultStoreId, size, quantity: qty[size], reservedQty: 0 });
      }
    }
    existingNames.add(item.name);
    created++;
  }
  return { created, skipped, waitingForPhoto };
}
