import { test } from "node:test";
import assert from "node:assert/strict";
import { SUBCATEGORIES, getAllSubcategories, getSizesForProduct, subcategoriesOnPage } from "@shared/schema";
import { AUGURI_PRODUCTS } from "../auguri-catalogue";
import { WINTER_HOODIES } from "../winter-hoodies-seed";

test("a subcategory name appears once per category, so its page never mixes two sections", () => {
  for (const [category, config] of Object.entries(SUBCATEGORIES)) {
    const all = getAllSubcategories(config);
    assert.deepEqual(all.filter((s, i) => all.indexOf(s) !== i), [], category);
    // The bulk upload is a CSV, so names must not contain commas.
    assert.ok(all.every((s) => !s.includes(",")), category);
  }
});

test("products on sale stay in the menu", () => {
  for (const p of [...AUGURI_PRODUCTS, ...WINTER_HOODIES]) {
    const category = "category" in p ? String(p.category) : "Ladies";
    const subcategory = "subcategory" in p ? String(p.subcategory) : "Sweatshirts";
    assert.ok(getAllSubcategories(SUBCATEGORIES[category]).includes(subcategory), `${category} > ${subcategory}`);
  }
});

test("bags, caps and socks are free size", () => {
  for (const s of ["Backpacks", "Caps", "Socks"]) assert.deepEqual(getSizesForProduct("Mens", s), ["Free Size"]);
  assert.deepEqual(getSizesForProduct("Kids", "Bags"), ["Free Size"]);
});

test("the Winterwear page gathers cardigans, sweaters and sweatshirts", () => {
  assert.deepEqual(subcategoriesOnPage("Ladies", "Winterwear"), ["Winterwear", "Cardigans", "Sweaters", "Sweatshirts"]);
  assert.deepEqual(subcategoriesOnPage("Ladies", "Sweatshirts"), ["Sweatshirts"]);
  assert.deepEqual(subcategoriesOnPage("Accessories", "Bags"), ["Bags"]);
});
