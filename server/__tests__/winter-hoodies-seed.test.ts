/**
 * Winter hoodies seed: creates the 22 products once with barcodes, size
 * barcodes and per-size stock at the first store; never duplicates or touches
 * existing products. In-memory storage only — no database access.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type { Product, InsertProduct, Store, InsertInventory } from "@shared/schema";
import { seedWinterHoodies, WINTER_HOODIES, STOCK_A, STOCK_B, type WinterSeedStorage } from "../winter-hoodies-seed";

class FakeStorage implements WinterSeedStorage {
  products: Product[] = [];
  inventory: InsertInventory[] = [];
  updates: Array<{ id: number; data: any }> = [];
  stores = [{ id: 7, name: "First" }, { id: 9, name: "Second" }] as Store[];
  private nextId = 100;
  constructor(existing: Array<Partial<Product>> = []) {
    for (const p of existing) this.products.push({ id: this.nextId++, ...(p as Product) });
  }
  async getProducts() { return this.products; }
  async getStores() { return this.stores; }
  async createProduct(p: InsertProduct) {
    const product = { id: this.nextId++, ...(p as any) } as Product;
    this.products.push(product);
    return product;
  }
  async updateProduct(id: number, data: any) {
    this.updates.push({ id, data });
    const p = this.products.find((x) => x.id === id)!;
    Object.assign(p, data);
    return p;
  }
  async upsertInventory(d: InsertInventory) { this.inventory.push(d); return d; }
}

test("creates all 22 products with price, sizes, barcodes and per-size stock at the first store", async () => {
  const s = new FakeStorage();
  const r = await seedWinterHoodies(s);
  assert.deepEqual(r, { created: 22, skipped: 0, waitingForPhoto: 0 });
  assert.equal(s.products.length, 22);
  for (const p of s.products) {
    assert.equal(p.category, "Ladies");
    assert.equal(p.subcategory, "Sweatshirts");
    assert.equal(String(p.price), "599");
    assert.equal(String(p.costPrice), "280");
    assert.deepEqual(p.sizes, ["XS", "S", "M", "L", "XL", "XXL"]);
    assert.match(p.imageUrl, /^\/products\/winter\/[a-z0-9-]+\.jpg$/);
    assert.deepEqual(p.images, [p.imageUrl]);
    assert.match(String(p.barcode), /^890\d{10}$/);
    assert.equal(Object.keys(p.sizeBarcodes as any).length, 6);
  }
  assert.equal(s.inventory.length, 22 * 6);
  assert.ok(s.inventory.every((i) => i.storeId === 7));
  const black = s.products.find((p) => p.name === "Relaxed Fit Terry Hoodie - Black")!;
  const blackStock = Object.fromEntries(s.inventory.filter((i) => i.productId === black.id).map((i) => [i.size, i.quantity]));
  assert.deepEqual(blackStock, STOCK_A);
  const zip = s.products.find((p) => p.name === "Cropped Zip-Up Fleece Hoodie - Wine")!;
  const zipStock = Object.fromEntries(s.inventory.filter((i) => i.productId === zip.id).map((i) => [i.size, i.quantity]));
  assert.deepEqual(zipStock, STOCK_B);
});

test("second run creates nothing and existing products are left untouched", async () => {
  const s = new FakeStorage([{ name: "Code Set", price: "999" } as any, { name: "Relaxed Fit Terry Hoodie - Black", price: "1" } as any]);
  const first = await seedWinterHoodies(s);
  assert.deepEqual(first, { created: 21, skipped: 1, waitingForPhoto: 0 });
  const before = s.updates.length;
  const second = await seedWinterHoodies(s);
  assert.deepEqual(second, { created: 0, skipped: 22, waitingForPhoto: 0 });
  assert.equal(s.updates.length, before);
  assert.equal(s.products.find((p) => p.name === "Code Set")!.price, "999");
  assert.equal(s.products.find((p) => p.name === "Relaxed Fit Terry Hoodie - Black")!.price, "1");
  assert.equal(s.products.filter((p) => p.name === "Relaxed Fit Terry Hoodie - Black").length, 1);
});

test("products without a shipped photo are skipped and created on a later run", async () => {
  const s = new FakeStorage();
  const first = await seedWinterHoodies(s, (slug) => !slug.startsWith("new-york"));
  assert.deepEqual(first, { created: 19, skipped: 0, waitingForPhoto: 3 });
  const second = await seedWinterHoodies(s, () => true);
  assert.deepEqual(second, { created: 3, skipped: 19, waitingForPhoto: 0 });
  assert.equal(s.products.length, 22);
});

test("every product has a shipped photo file", { todo: process.env.WINTER_PHOTOS_PENDING ? "photos pending" : undefined }, () => {
  for (const h of WINTER_HOODIES) {
    const f = path.resolve(process.cwd(), "client", "public", "products", "winter", `${h.slug}.jpg`);
    assert.ok(fs.existsSync(f), `missing ${f}`);
  }
});

test("stock totals", () => {
  assert.equal(Object.values(STOCK_A).reduce((a, b) => a + b, 0), 300);
  assert.equal(Object.values(STOCK_B).reduce((a, b) => a + b, 0), 200);
});
