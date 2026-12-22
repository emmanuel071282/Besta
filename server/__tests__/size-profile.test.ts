import { test } from "node:test";
import assert from "node:assert/strict";
import { sizeProfileInputSchema, type UserSizeProfile } from "@shared/schema";
import { predictSize } from "../size-predictor";

const LETTERS = ["S", "M", "L", "XL", "XXL"];
const TEE = { category: "Mens", subcategory: "T-Shirts" };

function profile(patch: Partial<UserSizeProfile> = {}): UserSizeProfile {
  return {
    id: 1, userId: 1, gender: "male", heightCm: "172", weightKg: "70", chestCm: null, waistCm: null, hipCm: null,
    shoeSize: null, preferredFit: null, updatedAt: new Date(), ...patch,
  };
}

test("the form's text values are accepted and blanks become null", () => {
  const saved = sizeProfileInputSchema.parse({ gender: "male", heightCm: "172.5", weightKg: "", shoeSize: " UK 8 ", preferredFit: null });
  assert.deepEqual(saved, {
    gender: "male", heightCm: "172.5", weightKg: null, chestCm: null, waistCm: null, hipCm: null, shoeSize: "UK 8", preferredFit: null,
  });
});

test("impossible measurements are refused with a readable message", () => {
  for (const heightCm of ["5.8", "999", "abc"]) {
    const result = sizeProfileInputSchema.safeParse({ heightCm });
    assert.equal(result.success, false);
    assert.equal(result.error!.issues[0].message, "Height must be between 50 and 250 cm");
  }
});

test("height, weight and fit give a clothing size", () => {
  assert.equal(predictSize(TEE, LETTERS, profile(), []).recommendedSize, "M");
  assert.equal(predictSize(TEE, LETTERS, profile({ preferredFit: "oversized" }), []).recommendedSize, "L");
});

test("no guess without measurements, for a belt, or for someone else's range", () => {
  assert.equal(predictSize(TEE, LETTERS, undefined, []).recommendedSize, null);
  assert.equal(predictSize(TEE, LETTERS, profile({ weightKg: null }), []).recommendedSize, null);
  assert.equal(predictSize({ category: "Mens", subcategory: "Belts" }, LETTERS, profile(), []).recommendedSize, null);
  assert.equal(predictSize({ category: "Ladies", subcategory: "Tops" }, LETTERS, profile(), []).recommendedSize, null);
});

test("shoe size matches however it was typed", () => {
  const shoes = { category: "Mens", subcategory: "Sneakers" };
  for (const shoeSize of ["8", "uk8", "UK 8"]) {
    assert.equal(predictSize(shoes, ["UK 7", "UK 8"], profile({ shoeSize }), []).recommendedSize, "UK 8");
  }
  assert.equal(predictSize(shoes, ["UK 7", "UK 8"], profile({ shoeSize: "12" }), []).recommendedSize, null);
});

test("a size bought before in the same range wins over measurements", () => {
  assert.equal(predictSize(TEE, LETTERS, profile(), [{ ...TEE, size: "XL" }]).recommendedSize, "XL");
  assert.equal(predictSize(TEE, LETTERS, profile(), [{ category: "Kids", subcategory: "T-Shirts", size: "XL" }]).recommendedSize, "M");
});
