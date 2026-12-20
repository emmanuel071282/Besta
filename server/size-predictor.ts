/**
 * BESTA Smart Size Prediction
 *
 * Combines:
 *  - User body measurements (height, weight, chest, waist, hip, shoe size, fit pref)
 *  - User's past order size history (what sizes they kept across categories)
 *  - Product category/subcategory size chart
 *
 * Sends a structured prompt to OpenAI GPT-4o-mini for a recommended size + confidence.
 * Falls back to a deterministic rule-based estimator when OpenAI isn't configured
 * or the API call fails.
 */

import type { Product, UserSizeProfile } from "@shared/schema";

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

export interface SizeRecommendation {
  recommendedSize: string | null;
  confidence: "low" | "medium" | "high";
  reason: string;
  source: "ai" | "history" | "measurements" | "none";
}

export type OrderSizeHistory = Array<{
  category: string;
  subcategory: string;
  size: string | null;
  productName: string;
}>;

function pickMostFrequent(values: Array<string | null | undefined>): string | null {
  const counts = new Map<string, number>();
  for (const v of values) {
    if (!v) continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestCount = 0;
  Array.from(counts.entries()).forEach(([k, c]) => {
    if (c > bestCount) {
      best = k;
      bestCount = c;
    }
  });
  return best;
}

// ---------------------------------------------------------------------------
// Deterministic fallback (BMI / measurement based) for clothing.
// ---------------------------------------------------------------------------
function ruleBasedSize(
  product: Product,
  availableSizes: string[],
  profile: UserSizeProfile | undefined,
): SizeRecommendation {
  if (availableSizes.length === 1) {
    return { recommendedSize: availableSizes[0], confidence: "high", reason: "Only size available.", source: "measurements" };
  }
  if (!profile) {
    return { recommendedSize: null, confidence: "low", reason: "Add your measurements to get a size recommendation.", source: "none" };
  }

  const category = product.category;
  const sub = product.subcategory;

  // Footwear — use shoeSize directly if it matches
  if (category === "Footwear" || /Shoe|Sneaker|Sandal|Heel|Boot|Loafer|Flat/i.test(sub)) {
    if (profile.shoeSize && availableSizes.includes(profile.shoeSize)) {
      return { recommendedSize: profile.shoeSize, confidence: "high", reason: `Matches your saved shoe size (${profile.shoeSize}).`, source: "measurements" };
    }
  }

  // Clothing — BMI heuristic
  const h = profile.heightCm ? Number(profile.heightCm) : 0;
  const w = profile.weightKg ? Number(profile.weightKg) : 0;
  if (h > 0 && w > 0) {
    const bmi = w / Math.pow(h / 100, 2);
    let target: string;
    if (bmi < 18) target = "XS";
    else if (bmi < 22) target = "S";
    else if (bmi < 26) target = "M";
    else if (bmi < 30) target = "L";
    else if (bmi < 34) target = "XL";
    else target = "XXL";

    // Adjust by preferred fit
    const order = ["XS", "S", "M", "L", "XL", "XXL"];
    let idx = order.indexOf(target);
    if (profile.preferredFit === "relaxed" || profile.preferredFit === "oversized") idx = Math.min(order.length - 1, idx + 1);
    if (profile.preferredFit === "slim") idx = Math.max(0, idx - 1);
    target = order[idx];

    if (availableSizes.includes(target)) {
      return { recommendedSize: target, confidence: "medium", reason: `Based on your height/weight and ${profile.preferredFit ?? "regular"} fit preference.`, source: "measurements" };
    }
  }

  return { recommendedSize: null, confidence: "low", reason: "Not enough measurement data for this category. Update your size profile.", source: "none" };
}

// ---------------------------------------------------------------------------
// OpenAI-powered prediction
// ---------------------------------------------------------------------------
async function callOpenAI(prompt: string): Promise<string | null> {
  if (!OPENAI_API_KEY) return null;
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content:
              "You are BESTA's size-fit expert for Indian fashion. Given a customer's measurements, past purchase sizes, fit preference, and a product, return the best size from the AVAILABLE_SIZES list. Be conservative — when unsure, pick the size most consistent with their order history. Respond ONLY with strict JSON: {\"size\":\"<one of available>\",\"confidence\":\"low|medium|high\",\"reason\":\"<short, friendly, <=120 chars>\"}.",
          },
          { role: "user", content: prompt },
        ],
        max_tokens: 150,
        temperature: 0.2,
        response_format: { type: "json_object" },
      }),
    });
    if (!res.ok) {
      console.error(`[Size Predictor] OpenAI ${res.status}:`, await res.text());
      return null;
    }
    const data = await res.json();
    return data.choices?.[0]?.message?.content ?? null;
  } catch (err) {
    console.error("[Size Predictor] OpenAI call failed:", err);
    return null;
  }
}

function buildPrompt(
  product: Product,
  availableSizes: string[],
  profile: UserSizeProfile | undefined,
  history: OrderSizeHistory,
): string {
  const relevantHistory = history
    .filter((h) => h.size && (h.category === product.category || h.subcategory === product.subcategory))
    .slice(0, 10)
    .map((h) => `- ${h.productName} (${h.category}/${h.subcategory}): ${h.size}`);

  return [
    `PRODUCT: ${product.name}`,
    `CATEGORY: ${product.category} / ${product.subcategory}`,
    `AVAILABLE_SIZES: ${JSON.stringify(availableSizes)}`,
    "",
    "USER PROFILE:",
    profile
      ? [
          `- Gender: ${profile.gender ?? "unspecified"}`,
          `- Height: ${profile.heightCm ?? "?"} cm`,
          `- Weight: ${profile.weightKg ?? "?"} kg`,
          `- Chest: ${profile.chestCm ?? "?"} cm`,
          `- Waist: ${profile.waistCm ?? "?"} cm`,
          `- Hip: ${profile.hipCm ?? "?"} cm`,
          `- Shoe size: ${profile.shoeSize ?? "?"}`,
          `- Preferred fit: ${profile.preferredFit ?? "regular"}`,
        ].join("\n")
      : "(no measurements saved)",
    "",
    "RECENT ORDER SIZE HISTORY (most recent first):",
    relevantHistory.length > 0 ? relevantHistory.join("\n") : "(no relevant history)",
  ].join("\n");
}

export async function predictSize(
  product: Product,
  availableSizes: string[],
  profile: UserSizeProfile | undefined,
  history: OrderSizeHistory,
): Promise<SizeRecommendation> {
  if (availableSizes.length === 0) {
    return { recommendedSize: null, confidence: "low", reason: "No sizes available for this product.", source: "none" };
  }
  if (availableSizes.length === 1) {
    return { recommendedSize: availableSizes[0], confidence: "high", reason: "Only size available.", source: "measurements" };
  }

  // Quick history match — same subcategory, most frequent size
  const subMatches = history.filter((h) => h.subcategory === product.subcategory && h.size && availableSizes.includes(h.size!));
  const historyBest = pickMostFrequent(subMatches.map((h) => h.size));
  const hasMeasurements = profile && (profile.heightCm || profile.weightKg || profile.chestCm || profile.shoeSize);

  // No measurements and no relevant history → bail early
  if (!hasMeasurements && !historyBest) {
    return { recommendedSize: null, confidence: "low", reason: "Add your measurements to get a size recommendation.", source: "none" };
  }

  // Try OpenAI first
  if (OPENAI_API_KEY) {
    const raw = await callOpenAI(buildPrompt(product, availableSizes, profile, history));
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        const size = String(parsed.size ?? "");
        if (availableSizes.includes(size)) {
          const conf = ["low", "medium", "high"].includes(parsed.confidence) ? parsed.confidence : "medium";
          const reason = String(parsed.reason ?? "Based on your profile and order history.").slice(0, 160);
          return { recommendedSize: size, confidence: conf, reason, source: "ai" };
        }
      } catch (err) {
        console.error("[Size Predictor] Failed to parse OpenAI JSON:", raw);
      }
    }
  }

  // Fallback 1: history
  if (historyBest) {
    return {
      recommendedSize: historyBest,
      confidence: subMatches.length >= 2 ? "high" : "medium",
      reason: `You've consistently bought ${historyBest} in ${product.subcategory || product.category}.`,
      source: "history",
    };
  }

  // Fallback 2: rule-based
  return ruleBasedSize(product, availableSizes, profile);
}
