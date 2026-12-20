import { test } from "node:test";
import assert from "node:assert/strict";

import {
  seedDemoCatalogue,
  DEMO_PRODUCTS,
  type DemoSeedStorage,
} from "../demo-catalogue";
import type {
  Product,
  InsertProduct,
  Store,
  Inventory,
  InsertInventory,
} from "@shared/schema";

/**
 * In-memory throwaway storage implementing only the slice of IStorage the demo
 * catalogue seeding touches. It never connects to a real database, so running
 * this test cannot read, write, or wipe production data.
 *
 * It records every mutation so we can assert the seeding code is additive only:
 * it never modifies or deletes existing products.
 */
class FakeDemoStorage implements DemoSeedStorage {
  products: Product[] = [];
  stores: Store[] = [];
  inventory: Inventory[] = [];
  updateProductCalls: Array<{ id: number; patch: Partial<InsertProduct> }> = [];

  private nextProductId = 1;
  private nextStoreId = 1;
  private nextInventoryId = 1;

  constructor(
    seedProducts: Array<Partial<Product>> = [],
    seedStores: Array<Partial<Store>> = [],
  ) {
    for (const p of seedProducts) {
      this.products.push({ id: this.nextProductId++, ...(p as Product) });
    }
    for (const s of seedStores) {
      this.stores.push({ id: this.nextStoreId++, ...(s as Store) });
    }
  }

  async getProducts(): Promise<Product[]> {
    return [...this.products];
  }

  async getStores(): Promise<Store[]> {
    return [...this.stores];
  }

  async createProduct(product: InsertProduct): Promise<Product> {
    const created = { id: this.nextProductId++, ...(product as object) } as Product;
    this.products.push(created);
    return created;
  }

  async updateProduct(
    id: number,
    patch: Partial<InsertProduct>,
  ): Promise<Product | undefined> {
    this.updateProductCalls.push({ id, patch });
    const existing = this.products.find((p) => p.id === id);
    if (!existing) return undefined;
    Object.assign(existing, patch);
    return existing;
  }

  async upsertInventory(data: InsertInventory): Promise<Inventory> {
    const created = { id: this.nextInventoryId++, ...(data as object) } as Inventory;
    this.inventory.push(created);
    return created;
  }
}

const DEMO_STORE: Array<Partial<Store>> = [
  { name: "Demo Store", city: "Mumbai", state: "Maharashtra", isActive: true },
];

test("seedDemoCatalogue creates every demo product exactly once on a fresh store", async () => {
  const fake = new FakeDemoStorage([], DEMO_STORE);

  const result = await seedDemoCatalogue(fake);

  assert.equal(
    result.created,
    DEMO_PRODUCTS.length,
    "first run should create every demo product",
  );
  assert.equal(result.skipped, 0, "nothing should be skipped on a fresh store");

  const products = await fake.getProducts();
  assert.equal(
    products.length,
    DEMO_PRODUCTS.length,
    "product count should match the demo catalogue size",
  );

  // No duplicate names were created.
  const names = products.map((p) => p.name.trim().toLowerCase());
  assert.equal(
    new Set(names).size,
    names.length,
    "no duplicate product names should be created",
  );
});

test("running seedDemoCatalogue twice creates each demo product only once (idempotent)", async () => {
  const fake = new FakeDemoStorage([], DEMO_STORE);

  await seedDemoCatalogue(fake);
  const countAfterFirst = (await fake.getProducts()).length;

  const second = await seedDemoCatalogue(fake);

  assert.equal(
    second.created,
    0,
    "second run must not create any products",
  );
  assert.equal(
    second.skipped,
    DEMO_PRODUCTS.length,
    "second run must skip every already-present demo product",
  );

  const countAfterSecond = (await fake.getProducts()).length;
  assert.equal(
    countAfterSecond,
    countAfterFirst,
    "product count must not grow on a repeated run (no duplicates)",
  );

  // Still no duplicate names overall.
  const names = (await fake.getProducts()).map((p) => p.name.trim().toLowerCase());
  assert.equal(new Set(names).size, names.length, "no duplicate names after re-seed");
});

test("seedDemoCatalogue never modifies or deletes existing products with matching names", async () => {
  // Pre-seed real, admin-managed products. Two of them collide (case-insensitively)
  // with demo product names but hold intentionally different data.
  const demoNameA = DEMO_PRODUCTS[0].name;
  const demoNameB = DEMO_PRODUCTS[1].name;
  const existingProducts: Array<Partial<Product>> = [
    {
      name: demoNameA.toUpperCase(), // same name, different case
      description: "REAL admin description — must not change",
      price: "123456",
      category: "Mens",
      subcategory: "Custom",
      barcode: "0000000000000",
    },
    {
      name: `  ${demoNameB}  `, // same name with surrounding whitespace
      description: "Another real product",
      price: "999999",
      category: "Ladies",
      subcategory: "Custom",
      barcode: "1111111111111",
    },
    {
      name: "Totally Unrelated Real Product",
      description: "Should be untouched",
      price: "555",
      category: "Kids",
      subcategory: "Custom",
      barcode: "2222222222222",
    },
  ];
  const fake = new FakeDemoStorage(existingProducts, DEMO_STORE);

  // Snapshot existing products before seeding.
  const before = (await fake.getProducts()).map((p) => ({ ...p }));
  const existingIds = new Set(before.map((p) => p.id));

  const result = await seedDemoCatalogue(fake);

  // The two name-colliding demo products were skipped (not recreated).
  assert.ok(result.skipped >= 2, "name collisions must be skipped");
  assert.equal(
    result.created,
    DEMO_PRODUCTS.length - 2,
    "only non-colliding demo products should be created",
  );

  // Existing products are byte-for-byte unchanged.
  const after = await fake.getProducts();
  for (const original of before) {
    const current = after.find((p) => p.id === original.id);
    assert.ok(current, `existing product ${original.id} must still exist (not deleted)`);
    assert.deepEqual(
      current,
      original,
      `existing product ${original.id} must not be modified`,
    );
  }

  // updateProduct (which sets generated barcodes) was only ever called on
  // newly-created products, never on the pre-existing admin-managed ones.
  for (const call of fake.updateProductCalls) {
    assert.ok(
      !existingIds.has(call.id),
      "updateProduct must never target a pre-existing product",
    );
  }
});
