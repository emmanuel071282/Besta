/**
 * Suggests a size from what the customer kept before, then from the
 * measurements in their size profile. Runs on our server only: measurements
 * are not sent to an AI provider, which the privacy policy does not cover.
 */
import type { Product, UserSizeProfile } from "@shared/schema";

export interface SizeRecommendation {
  recommendedSize: string | null;
  confidence: "low" | "medium" | "high";
  reason: string;
  source: "history" | "measurements" | "none";
}

/** Sizes the customer bought and kept, newest first. */
export type OrderSizeHistory = Array<{ category: string; subcategory: string; size: string | null }>;

type SizedProduct = Pick<Product, "category" | "subcategory">;

const LETTER_SIZES = ["XS", "S", "M", "L", "XL", "XXL"];

function none(reason: string): SizeRecommendation {
  return { recommendedSize: null, confidence: "low", reason, source: "none" };
}

function mostFrequent(values: string[]): { size: string; count: number } | null {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: { size: string; count: number } | null = null;
  counts.forEach((count, size) => {
    if (!best || count > best.count) best = { size, count };
  });
  return best;
}

/** "8", "uk8" and "UK 8" all mean the chart's "UK 8". */
function normaliseShoeSize(value: string): string {
  return value.toUpperCase().replace(/\s+/g, "").replace(/^(UK)?(?=\d)/, "UK ");
}

function fromMeasurements(product: SizedProduct, availableSizes: string[], profile: UserSizeProfile): SizeRecommendation {
  if (availableSizes.some((s) => s.startsWith("UK "))) {
    const shoeSize = profile.shoeSize ? normaliseShoeSize(profile.shoeSize) : null;
    if (shoeSize && availableSizes.includes(shoeSize)) {
      return { recommendedSize: shoeSize, confidence: "high", reason: `Matches your saved shoe size (${shoeSize}).`, source: "measurements" };
    }
    return none("No match for your saved shoe size.");
  }

  // Height and weight say nothing about a belt, or about clothes for someone else.
  const otherPersonsRange =
    (profile.gender === "male" && product.category === "Ladies") ||
    (profile.gender === "female" && product.category === "Mens") ||
    profile.gender === "kids";
  const letters = LETTER_SIZES.filter((s) => availableSizes.includes(s));
  const height = Number(profile.heightCm ?? 0);
  const weight = Number(profile.weightKg ?? 0);
  if (product.subcategory === "Belts" || otherPersonsRange || letters.length === 0 || !height || !weight) {
    return none("Not enough measurements to suggest a size for this product.");
  }

  const bmi = weight / (height / 100) ** 2;
  let index = [18, 22, 26, 30, 34].filter((limit) => bmi >= limit).length;
  if (profile.preferredFit === "relaxed" || profile.preferredFit === "oversized") index += 1;
  if (profile.preferredFit === "slim") index -= 1;
  const size = LETTER_SIZES[Math.min(LETTER_SIZES.length - 1, Math.max(0, index))];
  if (!letters.includes(size)) return none("This product may not come in your size.");
  return {
    recommendedSize: size,
    confidence: "medium",
    reason: `An estimate from your height, weight and ${profile.preferredFit ?? "regular"} fit.`,
    source: "measurements",
  };
}

export function predictSize(
  product: SizedProduct,
  availableSizes: string[],
  profile: UserSizeProfile | undefined,
  history: OrderSizeHistory,
): SizeRecommendation {
  if (availableSizes.length === 0) return none("No sizes available for this product.");
  if (availableSizes.length === 1) {
    return { recommendedSize: availableSizes[0], confidence: "high", reason: "Only size available.", source: "measurements" };
  }

  const kept = history
    .filter((h) => h.category === product.category && h.subcategory === product.subcategory)
    .map((h) => h.size)
    .filter((s): s is string => !!s && availableSizes.includes(s));
  const usual = mostFrequent(kept);
  if (usual) {
    return {
      recommendedSize: usual.size,
      confidence: usual.count >= 2 ? "high" : "medium",
      reason: `You bought ${usual.size} in ${product.subcategory || product.category} before.`,
      source: "history",
    };
  }

  if (!profile) return none("Add your measurements to get a size suggestion.");
  return fromMeasurements(product, availableSizes, profile);
}
