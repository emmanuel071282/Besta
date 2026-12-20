/**
 * BESTA Visual Search
 *
 * Customer uploads/snaps a photo of an outfit. We send it to OpenAI GPT-4o
 * vision with a structured-JSON system prompt that maps the image to BESTA
 * catalog facets (category, subcategory, color, pattern, style, gender).
 * Then we score candidate products from the matching category/subcategory
 * and return the top results.
 */

import type { Product } from "@shared/schema";

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

export interface VisionAnalysis {
  category: string;       // BESTA top-level category
  subcategory: string;    // BESTA subcategory
  color: string;          // primary color (lowercase)
  secondaryColors: string[];
  pattern: string;        // "solid" | "striped" | "printed" | "floral" | "checked" | ...
  style: string;          // "casual" | "formal" | "ethnic" | "athleisure" | ...
  gender: string;         // "mens" | "ladies" | "kids" | "unisex"
  keywords: string[];     // free-form descriptors
  confidence: "low" | "medium" | "high";
}

export interface VisualSearchResult {
  analysis: VisionAnalysis;
  products: Product[];
}

const CATEGORIES = ["Mens", "Ladies", "Kids", "Accessories", "Footwear"];

const SYSTEM_PROMPT = `You are BESTA's visual-search analyst. Look at the image of a fashion item and map it to BESTA's catalog facets.

BESTA CATEGORIES: ${CATEGORIES.join(", ")}.
BESTA SUBCATEGORIES include (use the most appropriate label, even if not in this list):
- Mens: T-Shirts, Muscle Tees, Shirts, Trousers, Jeans, Jackets, Kurtas, Joggers, Track Pants, Hoodies, Watches, Belts, Wallets, Sunglasses, Sneakers, Formal Shoes, Sandals, Loafers
- Ladies: Tops, Dresses, Jeans, Skirts, Jackets, Cord Sets, Kurtas, Kurta Sets, Lehengas, Nightdresses, Pyjama Sets, Bras, Lingerie Sets, Heels, Flats, Sneakers
- Kids: T-Shirts, Shirts, Jeans, Shorts, Dresses, Tops, Rompers, Onesies, Sets, Sleepsuits
- Accessories: Watches, Bags, Belts, Sunglasses, Jewellery, Scarves
- Footwear: Sneakers, Formal Shoes, Sandals, Heels, Boots, Loafers

Respond ONLY with strict JSON of this shape:
{"category":"<one of CATEGORIES>","subcategory":"<best-match label>","color":"<primary color lowercase>","secondaryColors":["..."],"pattern":"<solid|striped|printed|floral|checked|graphic|embroidered|...>","style":"<casual|formal|ethnic|athleisure|partywear|...>","gender":"<mens|ladies|kids|unisex>","keywords":["short","descriptors","like","crew neck","oversized"],"confidence":"low|medium|high"}

Rules:
- "category" MUST be one of: ${CATEGORIES.join(", ")}.
- If the photo is not a fashion item, return confidence "low" and your best guess.
- Be specific in keywords (silhouette, neckline, sleeve length, fit) — these drive product matching.`;

function tryParseJSON(text: string): VisionAnalysis | null {
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object") return null;
    const cat = String(parsed.category ?? "");
    if (!CATEGORIES.includes(cat)) return null;
    return {
      category: cat,
      subcategory: String(parsed.subcategory ?? ""),
      color: String(parsed.color ?? "").toLowerCase(),
      secondaryColors: Array.isArray(parsed.secondaryColors) ? parsed.secondaryColors.map(String) : [],
      pattern: String(parsed.pattern ?? "").toLowerCase(),
      style: String(parsed.style ?? "").toLowerCase(),
      gender: String(parsed.gender ?? "unisex").toLowerCase(),
      keywords: Array.isArray(parsed.keywords) ? parsed.keywords.map(String).filter(Boolean) : [],
      confidence: ["low", "medium", "high"].includes(parsed.confidence) ? parsed.confidence : "medium",
    };
  } catch {
    return null;
  }
}

export async function analyzeImage(imageDataUrl: string): Promise<VisionAnalysis | null> {
  if (!OPENAI_API_KEY) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);

  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: [
              { type: "text", text: "Analyze this fashion image and return the JSON described in the system prompt." },
              { type: "image_url", image_url: { url: imageDataUrl, detail: "low" } },
            ],
          },
        ],
        max_tokens: 400,
        temperature: 0.1,
        response_format: { type: "json_object" },
      }),
    });

    if (!res.ok) {
      console.error(`[Visual Search] OpenAI ${res.status}:`, await res.text());
      return null;
    }
    const data = await res.json();
    const content = data.choices?.[0]?.message?.content ?? "";
    return tryParseJSON(content);
  } catch (err) {
    console.error("[Visual Search] OpenAI call failed:", err);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

// ---------------------------------------------------------------------------
// Score & rank candidate products against the analysis
// ---------------------------------------------------------------------------
export function rankProducts(analysis: VisionAnalysis, candidates: Product[], limit = 12): Product[] {
  const haystack = (p: Product) =>
    `${p.name} ${p.description} ${p.subcategory}`.toLowerCase();

  const tokens = [
    analysis.color,
    ...analysis.secondaryColors.map((c) => c.toLowerCase()),
    analysis.pattern,
    analysis.style,
    ...analysis.keywords.map((k) => k.toLowerCase()),
  ].filter((t) => t && t.length > 2);

  const scored = candidates.map((p) => {
    const text = haystack(p);
    let score = 0;
    if (analysis.subcategory && p.subcategory.toLowerCase() === analysis.subcategory.toLowerCase()) score += 50;
    if (analysis.color && text.includes(analysis.color)) score += 20;
    if (analysis.pattern && text.includes(analysis.pattern)) score += 10;
    if (analysis.style && text.includes(analysis.style)) score += 5;
    for (const tok of tokens) {
      if (text.includes(tok)) score += 3;
    }
    return { product: p, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.product);
}
