import sharp from "sharp";
import fs from "fs";
import path from "path";
import crypto from "crypto";

const TARGET_W = 1500;
const TARGET_H = 2000;
const QUALITY = 85;

export const UPLOADS_DIR = path.resolve(process.cwd(), "uploads");
export const UPLOADS_URL_PREFIX = "/uploads";

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const OPENAI_KEY = process.env.OPENAI_API_KEY;

export type SmartCrop = {
  product_center: { x_percent: number; y_percent: number };
  crop_suggestion: { top: number; left: number; width: number; height: number };
  is_on_model: boolean;
};

const DEFAULT_CROP: SmartCrop = {
  product_center: { x_percent: 50, y_percent: 50 },
  crop_suggestion: { top: 0, left: 0, width: 100, height: 100 },
  is_on_model: false,
};

export async function analyzeImageWithAI(buffer: Buffer, mime = "image/jpeg"): Promise<SmartCrop> {
  if (!OPENAI_KEY) return DEFAULT_CROP;
  try {
    const dataUrl = `data:${mime};base64,${buffer.toString("base64")}`;
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENAI_KEY}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        response_format: { type: "json_object" },
        max_tokens: 200,
        messages: [
          {
            role: "system",
            content:
              "You analyze fashion product photos to find the main product's optimal crop for a 3:4 portrait e-commerce thumbnail. Always respond with strict JSON.",
          },
          {
            role: "user",
            content: [
              {
                type: "text",
                text:
                  'Return JSON with this exact shape: {"product_center":{"x_percent":<0-100>,"y_percent":<0-100>},"crop_suggestion":{"top":<0-100>,"left":<0-100>,"width":<1-100>,"height":<1-100>},"is_on_model":<bool>}. crop_suggestion values are percentages of the original image. Choose a crop that fully contains the product with a small margin and matches a 3:4 portrait when possible.',
              },
              { type: "image_url", image_url: { url: dataUrl, detail: "low" } },
            ],
          },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI ${res.status}`);
    const json: any = await res.json();
    const txt = json.choices?.[0]?.message?.content ?? "{}";
    const parsed = JSON.parse(txt);
    if (
      parsed?.crop_suggestion &&
      typeof parsed.crop_suggestion.width === "number" &&
      typeof parsed.crop_suggestion.height === "number"
    ) {
      return {
        product_center: parsed.product_center ?? DEFAULT_CROP.product_center,
        crop_suggestion: parsed.crop_suggestion,
        is_on_model: Boolean(parsed.is_on_model),
      };
    }
  } catch (err) {
    console.warn("[image-processor] AI analysis failed, using default crop:", (err as Error).message);
  }
  return DEFAULT_CROP;
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

export type ProcessResult = {
  webpUrl: string;
  jpegUrl: string;
  originalUrl: string;
  width: number;
  height: number;
  smartCrop: SmartCrop;
  isOnModel: boolean;
};

export async function processImageBuffer(
  buffer: Buffer,
  opts: { useAI?: boolean; originalName?: string } = {},
): Promise<ProcessResult> {
  const useAI = opts.useAI !== false;
  const slug = (opts.originalName ?? "image")
    .toLowerCase()
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32) || "image";
  const id = `${slug}-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

  // Persist original (strip EXIF still applied to original-converted-jpeg backup)
  const originalPath = path.join(UPLOADS_DIR, `${id}_original.jpg`);
  await sharp(buffer).rotate().jpeg({ quality: 95 }).toFile(originalPath);

  // AI smart crop (best effort)
  const smart = useAI ? await analyzeImageWithAI(buffer) : DEFAULT_CROP;

  const meta = await sharp(buffer).rotate().metadata();
  const ow = meta.width ?? TARGET_W;
  const oh = meta.height ?? TARGET_H;

  // Convert AI percentages → pixel extract rect, clamp inside image.
  const cs = smart.crop_suggestion;
  let cropLeft = Math.round((cs.left / 100) * ow);
  let cropTop = Math.round((cs.top / 100) * oh);
  let cropW = Math.round((cs.width / 100) * ow);
  let cropH = Math.round((cs.height / 100) * oh);
  cropW = clamp(cropW, 1, ow);
  cropH = clamp(cropH, 1, oh);
  cropLeft = clamp(cropLeft, 0, ow - cropW);
  cropTop = clamp(cropTop, 0, oh - cropH);

  const cropped = sharp(buffer)
    .rotate()
    .withMetadata({ exif: {} }) // strip EXIF
    .extract({ left: cropLeft, top: cropTop, width: cropW, height: cropH });

  // Pipeline: resize-contain into 1500x2000 3:4 portrait with white background, strip EXIF.
  const resizedBuf = await cropped
    .resize(TARGET_W, TARGET_H, {
      fit: "contain",
      background: { r: 255, g: 255, b: 255, alpha: 1 },
      withoutEnlargement: false,
    })
    .toBuffer();

  const webpPath = path.join(UPLOADS_DIR, `${id}.webp`);
  const jpegPath = path.join(UPLOADS_DIR, `${id}.jpg`);

  await sharp(resizedBuf).webp({ quality: QUALITY, effort: 4 }).toFile(webpPath);
  await sharp(resizedBuf).jpeg({ quality: QUALITY, mozjpeg: true }).toFile(jpegPath);

  return {
    webpUrl: `${UPLOADS_URL_PREFIX}/${id}.webp`,
    jpegUrl: `${UPLOADS_URL_PREFIX}/${id}.jpg`,
    originalUrl: `${UPLOADS_URL_PREFIX}/${id}_original.jpg`,
    width: TARGET_W,
    height: TARGET_H,
    smartCrop: smart,
    isOnModel: smart.is_on_model,
  };
}

export type ProductDescription = {
  productType: string;
  color: string;
  pattern: string;
  material: string;
  style: string;
  fit: string;
  features: string;
  fullDescription: string;
};

export async function describeProductImage(buffer: Buffer, mime = "image/jpeg"): Promise<ProductDescription> {
  if (!OPENAI_KEY) throw new Error("OPENAI_API_KEY not configured");
  const dataUrl = `data:${mime};base64,${buffer.toString("base64")}`;
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${OPENAI_KEY}` },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      response_format: { type: "json_object" },
      max_tokens: 400,
      messages: [
        {
          role: "system",
          content:
            "You are a fashion product cataloguer. Inspect a product photo and return a precise structured description used to brief a photographer. Always reply with strict JSON.",
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text:
                'Return JSON exactly: {"productType":"","color":"","pattern":"","material":"","style":"","fit":"","features":"","fullDescription":""}. fullDescription should be a single dense sentence (max ~40 words) suitable as a photography prompt — combine type/color/pattern/material/style/fit/features.',
            },
            { type: "image_url", image_url: { url: dataUrl, detail: "low" } },
          ],
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI describe ${res.status}`);
  const json: any = await res.json();
  const parsed = JSON.parse(json.choices?.[0]?.message?.content ?? "{}");
  return {
    productType: parsed.productType ?? "garment",
    color: parsed.color ?? "",
    pattern: parsed.pattern ?? "",
    material: parsed.material ?? "",
    style: parsed.style ?? "",
    fit: parsed.fit ?? "",
    features: parsed.features ?? "",
    fullDescription:
      parsed.fullDescription ||
      [parsed.color, parsed.pattern, parsed.material, parsed.productType, parsed.style, parsed.fit, parsed.features]
        .filter(Boolean)
        .join(" "),
  };
}

export type GeneratedView = {
  label: "product" | "model" | "detail";
  title: string;
  url: string;
};

async function generateOneView(prompt: string, sourceImages: Buffer[], size: "1024x1024" | "1024x1536" | "1536x1024" = "1024x1536"): Promise<Buffer> {
  if (!OPENAI_KEY) throw new Error("OPENAI_API_KEY not configured");
  if (!sourceImages.length) throw new Error("at least one source image required");
  const [tw, th] = size.split("x").map(Number);
  const padded = await Promise.all(
    sourceImages.map(buf =>
      sharp(buf)
        .rotate()
        .resize(tw, th, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 1 } })
        .png()
        .toBuffer()
    )
  );
  const form = new FormData();
  form.append("model", "gpt-image-1");
  form.append("prompt", prompt);
  form.append("n", "1");
  form.append("size", size);
  padded.forEach((buf, i) => {
    form.append("image[]", new Blob([new Uint8Array(buf)], { type: "image/png" }), `source-${i}.png`);
  });

  const res = await fetch("https://api.openai.com/v1/images/edits", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENAI_KEY}` },
    body: form,
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Image edit API error ${res.status}: ${txt.slice(0, 200)}`);
  }
  const json: any = await res.json();
  const item = json.data?.[0];
  if (item?.b64_json) return Buffer.from(item.b64_json, "base64");
  if (item?.url) {
    const img = await fetch(item.url);
    if (!img.ok) throw new Error(`Failed to download edited image: ${img.status}`);
    return Buffer.from(await img.arrayBuffer());
  }
  throw new Error("Image edit API returned no image");
}

async function savePngBufferAsWebp(buf: Buffer, slug: string): Promise<string> {
  const id = `${slug}-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const webpPath = path.join(UPLOADS_DIR, `${id}.webp`);
  await sharp(buf)
    .resize(TARGET_W, TARGET_H, {
      fit: "contain",
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    })
    .webp({ quality: QUALITY, effort: 4 })
    .toFile(webpPath);
  return `${UPLOADS_URL_PREFIX}/${id}.webp`;
}

export async function generateMultiViews(buffers: Buffer | Buffer[]): Promise<{
  description: ProductDescription;
  views: GeneratedView[];
}> {
  const sources = Array.isArray(buffers) ? buffers : [buffers];
  const description = await describeProductImage(sources[0]);
  const d = description.fullDescription;
  const fidelity =
    "Use the supplied image as the absolute reference. Keep the garment identical: same exact colour, hue, saturation, pattern, print placement, fabric texture, cut, length, neckline, sleeves, trims and any embroidery. Do not invent new colours, prints or details. Only change the framing/setting described below.";
  const fullBodyFraming =
    "STRICT FRAMING RULES — failure to follow these makes the image unusable: " +
    "(1) The COMPLETE garment must be visible from the topmost point to the lowermost point — nothing cut at the edges. " +
    "(2) If a model is shown, the ENTIRE model must be inside the frame: full head with at least 10% headroom above the hair, full face never cropped or chopped, both shoulders, both arms, both hands, hips, legs and FEET all visible. Full-body shot only. " +
    "(3) Leave generous margin (at least 8% of the canvas) on all four sides between subject and edge. " +
    "(4) Portrait 3:4 composition (taller than wide). Subject vertically centred. " +
    "(5) Never zoom in past full-body / full-garment. When in doubt, zoom OUT. ";
  const prompts: { label: GeneratedView["label"]; title: string; prompt: string; size: "1024x1024" | "1024x1536" }[] = [
    {
      label: "product",
      title: "Product Shot",
      size: "1024x1536",
      prompt: `${fidelity} ${fullBodyFraming} Reframe the exact same garment (${d}) as a professional e-commerce ghost-mannequin / flat-lay product photo on a pure white seamless background, soft even studio lighting, no people, no props, sharp focus, portrait 3:4 composition. The entire garment (collar to hem, sleeve tip to sleeve tip) must be inside the frame with white space around it.`,
    },
    {
      label: "model",
      title: "On-Model Shot",
      size: "1024x1536",
      prompt: `${fidelity} ${fullBodyFraming} Show the exact same garment (${d}) being worn by a single full-body fashion model standing on a clean light-grey studio background, natural relaxed pose, arms slightly away from body, soft daylight, photorealistic, portrait 3:4 composition. Do not alter the garment itself. The shot is from a slight low angle showing head-to-toe; the model's face is fully visible and uncropped with hair fully inside the frame; feet are fully inside the frame at the bottom.`,
    },
    {
      label: "detail",
      title: "Detail Shot",
      size: "1024x1536",
      prompt: `${fidelity} Produce an extreme close-up macro of the same garment (${d}) showing the real fabric texture, weave, stitching and any prints/embroidery exactly as in the source. Studio macro photography, shallow depth of field, neutral background, photorealistic, portrait 3:4 composition.`,
    },
  ];
  const outBuffers = await Promise.all(prompts.map(p => generateOneView(p.prompt, sources, p.size)));
  const slug = (description.productType || "view").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24) || "view";
  const views = await Promise.all(
    outBuffers.map(async (buf, i) => ({
      label: prompts[i].label,
      title: prompts[i].title,
      url: await savePngBufferAsWebp(buf, `${slug}-${prompts[i].label}`),
    })),
  );
  return { description, views };
}

export async function fetchImageBuffer(url: string): Promise<Buffer> {
  if (url.startsWith("/uploads/")) {
    return fs.promises.readFile(path.join(UPLOADS_DIR, url.replace("/uploads/", "")));
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  const ab = await res.arrayBuffer();
  return Buffer.from(ab);
}
