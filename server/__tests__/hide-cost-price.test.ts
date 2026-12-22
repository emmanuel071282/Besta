import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { hideCostPrice } from "../hide-cost-price";

const createdAt = new Date("2026-12-12T03:31:39.459Z");
const product = { id: 1, name: "Hoodie", price: "599", costPrice: "280", vendor: "Auguri", sizeBarcodes: { S: "1-S" }, createdAt };

let server: http.Server;
let base: string;

before(async () => {
  const app = express();
  app.use("/api", hideCostPrice);
  app.get("/api/products", (_req, res) => res.json([product]));
  app.get("/api/products/1", (_req, res) => res.json(product));
  app.get("/api/orders/1", (_req, res) => res.json({ id: 9, items: [{ quantity: 1, costPrice: "280", product }] }));
  app.get("/api/missing", (_req, res) => res.status(404).json({ message: "Not found" }));
  app.get("/api/nothing", (_req, res) => res.json(null));
  app.get("/api/admin/products", (_req, res) => res.json([product]));
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => server.close());

test("public product and order responses never include the cost price or vendor", async () => {
  for (const path of ["/api/products", "/api/products/1", "/api/orders/1", "/API/Products"]) {
    const text = await (await fetch(base + path)).text();
    assert.ok(!/cost_?price|vendor/i.test(text), `${path} leaked: ${text}`);
    assert.ok(text.includes('"price":"599"'), `${path} lost the selling price`);
  }
});

test("other fields, dates and status codes are unchanged", async () => {
  const { costPrice, vendor, ...rest } = product;
  assert.deepEqual(await (await fetch(`${base}/api/products/1`)).json(), { ...rest, createdAt: createdAt.toISOString() });
  const missing = await fetch(`${base}/api/missing`);
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { message: "Not found" });
  assert.equal(await (await fetch(`${base}/api/nothing`)).json(), null);
});

test("admin responses keep the cost price", async () => {
  const [p] = await (await fetch(`${base}/api/admin/products`)).json();
  assert.equal(p.costPrice, "280");
});
