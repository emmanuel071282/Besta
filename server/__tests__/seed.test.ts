import { test } from "node:test";
import assert from "node:assert/strict";

import { seedDatabase, type SeedStorage } from "../routes";
import type {
  Product,
  InsertProduct,
  Store,
  InsertStore,
  User,
  InsertUser,
  Inventory,
  InsertInventory,
} from "@shared/schema";

/**
 * In-memory throwaway storage that implements only the slice of IStorage the
 * seeding code touches. It never connects to a real database, so running this
 * test cannot read, write, or wipe production data.
 *
 * It records every createProduct call so we can assert the seeding code never
 * auto-creates products.
 */
class FakeSeedStorage implements SeedStorage {
  products: Product[] = [];
  stores: Store[] = [];
  users: User[] = [];
  inventory: Inventory[] = [];
  createProductCalls = 0;

  private nextProductId = 1;
  private nextStoreId = 1;
  private nextUserId = 1;
  private nextInventoryId = 1;

  constructor(seedProducts: Array<Partial<Product>> = []) {
    for (const p of seedProducts) {
      this.products.push({
        id: this.nextProductId++,
        ...(p as Product),
      });
    }
  }

  async getProducts(): Promise<Product[]> {
    return [...this.products];
  }

  async createProduct(product: InsertProduct): Promise<Product> {
    this.createProductCalls++;
    const created = { id: this.nextProductId++, ...(product as object) } as Product;
    this.products.push(created);
    return created;
  }

  async getStores(): Promise<Store[]> {
    return [...this.stores];
  }

  async createStore(store: InsertStore): Promise<Store> {
    const created = { id: this.nextStoreId++, ...(store as object) } as Store;
    this.stores.push(created);
    return created;
  }

  async upsertInventory(data: InsertInventory): Promise<Inventory> {
    const created = { id: this.nextInventoryId++, ...(data as object) } as Inventory;
    this.inventory.push(created);
    return created;
  }

  async getUserByMobile(mobile: string): Promise<User | undefined> {
    return this.users.find((u) => u.mobile === mobile);
  }

  async createUser(user: InsertUser): Promise<User> {
    const created = { id: this.nextUserId++, ...(user as object) } as User;
    this.users.push(created);
    return created;
  }
}

const ADMIN_MOBILE = "9990000000";
const ADMIN_PIN = "1234";

function withAdminEnv(fn: () => Promise<void>): () => Promise<void> {
  return async () => {
    const prevMobile = process.env.ADMIN_MOBILE;
    const prevPin = process.env.ADMIN_PIN;
    process.env.ADMIN_MOBILE = ADMIN_MOBILE;
    process.env.ADMIN_PIN = ADMIN_PIN;
    try {
      await fn();
    } finally {
      if (prevMobile === undefined) delete process.env.ADMIN_MOBILE;
      else process.env.ADMIN_MOBILE = prevMobile;
      if (prevPin === undefined) delete process.env.ADMIN_PIN;
      else process.env.ADMIN_PIN = prevPin;
    }
  };
}

test(
  "seedDatabase seeds stores and the admin user but never auto-creates products",
  withAdminEnv(async () => {
    const existingProducts: Array<Partial<Product>> = [
      { name: "Admin Managed Tee", category: "Mens" },
      { name: "Admin Managed Kurta", category: "Mens" },
      { name: "Admin Managed Dress", category: "Ladies" },
    ];
    const fake = new FakeSeedStorage(existingProducts);
    const productCountBefore = (await fake.getProducts()).length;

    await seedDatabase(fake);

    // Stores were seeded.
    const stores = await fake.getStores();
    assert.ok(stores.length > 0, "expected stores to be seeded");

    // Admin user was seeded.
    const admin = await fake.getUserByMobile(ADMIN_MOBILE);
    assert.ok(admin, "expected admin user to be seeded");
    assert.equal(admin?.role, "admin");

    // Products were NOT touched: count unchanged and createProduct never called.
    const productCountAfter = (await fake.getProducts()).length;
    assert.equal(
      productCountAfter,
      productCountBefore,
      "seedDatabase must not change the product count",
    );
    assert.equal(
      fake.createProductCalls,
      0,
      "seedDatabase must never call createProduct (no product auto-seeding)",
    );
  }),
);

test(
  "seedDatabase does not auto-create products even when the catalogue is empty",
  withAdminEnv(async () => {
    const fake = new FakeSeedStorage([]);

    await seedDatabase(fake);

    const products = await fake.getProducts();
    assert.equal(products.length, 0, "an empty catalogue must stay empty after seeding");
    assert.equal(fake.createProductCalls, 0, "seedDatabase must never call createProduct");

    // Stores/admin still get seeded regardless of product state.
    assert.ok((await fake.getStores()).length > 0, "expected stores to be seeded");
    assert.ok(await fake.getUserByMobile(ADMIN_MOBILE), "expected admin user to be seeded");
  }),
);
