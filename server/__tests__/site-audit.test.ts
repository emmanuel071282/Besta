import { test } from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_URL ||= "postgres://unused:unused@127.0.0.1:1/unused";
const { calculateGST, financialYear, formatInvoiceNumber } = await import("../invoice");
const { isAppPath } = await import("../static");

test("clothing GST is 5% up to ₹2,500 and 18% above", () => {
  assert.equal(calculateGST("Ladies", 999, 1, "Gujarat").gstRate, 5);
  assert.equal(calculateGST("Ladies", 2500, 1, "Gujarat").gstRate, 5);
  assert.equal(calculateGST("Mens", 2501, 1, "Delhi").gstRate, 18);
  assert.equal(calculateGST("Footwear", 1500, 1, "Delhi").gstRate, 5);
});

test("invoice numbers fit the 16 character limit and follow the Indian year", () => {
  assert.equal(financialYear(new Date("2026-12-22T00:00:00Z")), "2627");
  assert.equal(financialYear(new Date("2027-03-31T19:00:00Z")), "2728"); // already 1 April in India
  assert.equal(formatInvoiceNumber("2627", 1), "BESTA/2627/00001");
  assert.ok(formatInvoiceNumber("2627", 99999).length <= 16);
});

test("only real pages count as app pages", () => {
  for (const p of ["/", "/category/Mens", "/product/1058", "/terms", "/orders/4", "/admin/orders", "/store-locator"]) assert.ok(isAppPath(p), p);
  for (const p of ["/nope", "/product", "/category/a/b", "/administrator"]) assert.ok(!isAppPath(p), p);
});
