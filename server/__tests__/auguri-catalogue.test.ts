import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { AUGURI_PRODUCTS, AUGURI_STOCK } from "../auguri-catalogue";

test("44 uniquely named products, each with a shipped photo", () => {
  assert.equal(AUGURI_PRODUCTS.length, 44);
  assert.equal(new Set(AUGURI_PRODUCTS.map((p) => p.name)).size, 44);
  assert.equal(new Set(AUGURI_PRODUCTS.map((p) => p.imageUrl)).size, 44);
  for (const p of AUGURI_PRODUCTS) {
    assert.ok(fs.existsSync(path.join(process.cwd(), "client/public", p.imageUrl)), `missing ${p.imageUrl}`);
  }
});

test("prices follow the groups and cost is half the selling price", () => {
  const prices: Record<string, string> = { Tops: "599", Trousers: "799", "Cord Sets": "1299", Blazers: "1299", Jackets: "999", Dresses: "999", Cardigans: "699" };
  for (const p of AUGURI_PRODUCTS) {
    assert.equal(p.price, prices[/blazer/i.test(p.name) ? "Blazers" : p.subcategory], p.name);
    assert.equal(Number(p.costPrice) * 2, Number(p.price), p.name);
  }
});

test("stock per shade", () => {
  assert.deepEqual(AUGURI_STOCK, { S: 20, M: 40, L: 40, XL: 20, XXL: 20 });
});

test("the vendor is not in customer-facing text", () => {
  for (const p of AUGURI_PRODUCTS) assert.ok(!/auguri/i.test(p.name + p.description), p.name);
});
