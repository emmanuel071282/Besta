import { db } from "./db";
import { deliveryZones, type DeliveryZone, type InsertDeliveryZone } from "@shared/schema";
import { eq, sql } from "drizzle-orm";

export const FREE_DELIVERY_THRESHOLD = 1500;
const REST_OF_INDIA_FEE = 9900; // paise
/**
 * Express is off: orders ship with the courier Shiprocket assigns, so a paid
 * "1-2 day" promise cannot be kept. Turn on once express couriers are booked.
 */
const EXPRESS_ENABLED = false;

const SEED_ZONES: InsertDeliveryZone[] = [
  { pincode: "400001", city: "Mumbai",     state: "Maharashtra",  deliveryDays: 2, deliveryFee: 0,     expressFee: 9900,  isServiceable: true },
  { pincode: "400050", city: "Mumbai",     state: "Maharashtra",  deliveryDays: 2, deliveryFee: 0,     expressFee: 9900,  isServiceable: true },
  { pincode: "400070", city: "Mumbai",     state: "Maharashtra",  deliveryDays: 2, deliveryFee: 0,     expressFee: 9900,  isServiceable: true },
  { pincode: "110001", city: "New Delhi",  state: "Delhi",        deliveryDays: 3, deliveryFee: 5900,  expressFee: 12900, isServiceable: true },
  { pincode: "110017", city: "New Delhi",  state: "Delhi",        deliveryDays: 3, deliveryFee: 5900,  expressFee: 12900, isServiceable: true },
  { pincode: "560001", city: "Bangalore",  state: "Karnataka",    deliveryDays: 3, deliveryFee: 5900,  expressFee: 12900, isServiceable: true },
  { pincode: "560034", city: "Bangalore",  state: "Karnataka",    deliveryDays: 3, deliveryFee: 5900,  expressFee: 12900, isServiceable: true },
  { pincode: "560066", city: "Bangalore",  state: "Karnataka",    deliveryDays: 3, deliveryFee: 5900,  expressFee: 12900, isServiceable: true },
  { pincode: "380001", city: "Ahmedabad",  state: "Gujarat",      deliveryDays: 2, deliveryFee: 0,     expressFee: 9900,  isServiceable: true },
  { pincode: "380054", city: "Ahmedabad",  state: "Gujarat",      deliveryDays: 1, deliveryFee: 0,     expressFee: 7900,  isServiceable: true },
  { pincode: "380015", city: "Ahmedabad",  state: "Gujarat",      deliveryDays: 1, deliveryFee: 0,     expressFee: 7900,  isServiceable: true },
  { pincode: "395007", city: "Surat",      state: "Gujarat",      deliveryDays: 2, deliveryFee: 0,     expressFee: 9900,  isServiceable: true },
  { pincode: "390001", city: "Vadodara",   state: "Gujarat",      deliveryDays: 2, deliveryFee: 0,     expressFee: 9900,  isServiceable: true },
  { pincode: "600001", city: "Chennai",    state: "Tamil Nadu",   deliveryDays: 4, deliveryFee: 7900,  expressFee: 14900, isServiceable: true },
  { pincode: "600040", city: "Chennai",    state: "Tamil Nadu",   deliveryDays: 4, deliveryFee: 7900,  expressFee: 14900, isServiceable: true },
  { pincode: "700001", city: "Kolkata",    state: "West Bengal",  deliveryDays: 5, deliveryFee: 9900,  expressFee: null,  isServiceable: true },
  { pincode: "700091", city: "Kolkata",    state: "West Bengal",  deliveryDays: 5, deliveryFee: 9900,  expressFee: null,  isServiceable: true },
  { pincode: "500001", city: "Hyderabad",  state: "Telangana",    deliveryDays: 4, deliveryFee: 7900,  expressFee: 14900, isServiceable: true },
  { pincode: "500032", city: "Hyderabad",  state: "Telangana",    deliveryDays: 4, deliveryFee: 7900,  expressFee: 14900, isServiceable: true },
  { pincode: "411001", city: "Pune",       state: "Maharashtra",  deliveryDays: 3, deliveryFee: 5900,  expressFee: 12900, isServiceable: true },
  { pincode: "411014", city: "Pune",       state: "Maharashtra",  deliveryDays: 3, deliveryFee: 5900,  expressFee: 12900, isServiceable: true },
  { pincode: "302001", city: "Jaipur",     state: "Rajasthan",    deliveryDays: 4, deliveryFee: 7900,  expressFee: null,  isServiceable: true },
  { pincode: "201301", city: "Noida",      state: "Uttar Pradesh",deliveryDays: 3, deliveryFee: 5900,  expressFee: 12900, isServiceable: true },
  { pincode: "122001", city: "Gurugram",   state: "Haryana",      deliveryDays: 3, deliveryFee: 5900,  expressFee: 12900, isServiceable: true },
  { pincode: "160017", city: "Chandigarh", state: "Chandigarh",   deliveryDays: 4, deliveryFee: 7900,  expressFee: null,  isServiceable: true },
  { pincode: "682001", city: "Kochi",      state: "Kerala",       deliveryDays: 5, deliveryFee: 9900,  expressFee: null,  isServiceable: true },
  { pincode: "751001", city: "Bhubaneswar",state: "Odisha",       deliveryDays: 6, deliveryFee: 9900,  expressFee: null,  isServiceable: true },
  { pincode: "226001", city: "Lucknow",    state: "Uttar Pradesh",deliveryDays: 5, deliveryFee: 7900,  expressFee: null,  isServiceable: true },
  { pincode: "452001", city: "Indore",     state: "Madhya Pradesh", deliveryDays: 4, deliveryFee: 7900, expressFee: null, isServiceable: true },
  { pincode: "800001", city: "Patna",      state: "Bihar",        deliveryDays: 6, deliveryFee: 9900,  expressFee: null,  isServiceable: true },
];

const STATE_PREFIX_FALLBACK: Array<{ prefix: string; city: string; state: string; days: number; fee: number }> = [
  { prefix: "11", city: "Delhi NCR",  state: "Delhi",          days: 4, fee: 7900 },
  { prefix: "20", city: "Uttar Pradesh", state: "Uttar Pradesh", days: 6, fee: 9900 },
  { prefix: "30", city: "Rajasthan",  state: "Rajasthan",      days: 5, fee: 7900 },
  { prefix: "36", city: "Gujarat",    state: "Gujarat",        days: 2, fee: 0    },
  { prefix: "37", city: "Gujarat",    state: "Gujarat",        days: 2, fee: 0    },
  { prefix: "38", city: "Gujarat",    state: "Gujarat",        days: 2, fee: 0    },
  { prefix: "39", city: "Gujarat",    state: "Gujarat",        days: 2, fee: 0    },
  { prefix: "40", city: "Maharashtra",state: "Maharashtra",    days: 3, fee: 5900 },
  { prefix: "41", city: "Maharashtra",state: "Maharashtra",    days: 3, fee: 5900 },
  { prefix: "50", city: "Telangana",  state: "Telangana",      days: 4, fee: 7900 },
  { prefix: "56", city: "Karnataka",  state: "Karnataka",      days: 4, fee: 7900 },
  { prefix: "60", city: "Tamil Nadu", state: "Tamil Nadu",     days: 5, fee: 7900 },
  { prefix: "68", city: "Kerala",     state: "Kerala",         days: 6, fee: 9900 },
  { prefix: "70", city: "West Bengal",state: "West Bengal",    days: 6, fee: 9900 },
  { prefix: "12", city: "Haryana",    state: "Haryana",        days: 4, fee: 5900 },
  { prefix: "16", city: "Punjab",     state: "Punjab",         days: 5, fee: 7900 },
];

export async function seedDeliveryZones(): Promise<void> {
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(deliveryZones);
  if (count > 0) return;
  await db.insert(deliveryZones).values(SEED_ZONES);
  console.log(`Seeded ${SEED_ZONES.length} delivery zones`);
}

export type DeliveryEstimate = {
  serviceable: boolean;
  pincode: string;
  city?: string;
  state?: string;
  deliveryDays?: number;
  deliveryFee?: number;       // paise
  expressFee?: number | null; // paise, null if not available
  freeOver?: number;          // rupees threshold for free standard delivery
  source: "zone" | "fallback" | "none";
  message: string;
};

export async function checkPincodeServiceability(pincode: string): Promise<DeliveryEstimate> {
  if (!/^\d{6}$/.test(pincode)) {
    return { serviceable: false, pincode, source: "none", message: "Enter a valid 6-digit pincode" };
  }

  const [zone] = await db.select().from(deliveryZones).where(eq(deliveryZones.pincode, pincode));
  if (zone && zone.isServiceable) {
    return {
      serviceable: true,
      pincode: zone.pincode,
      city: zone.city,
      state: zone.state,
      deliveryDays: zone.deliveryDays,
      deliveryFee: zone.deliveryFee,
      expressFee: zone.expressFee,
      freeOver: FREE_DELIVERY_THRESHOLD,
      source: "zone",
      message: `Delivery to ${zone.city} in ${zone.deliveryDays} business day${zone.deliveryDays === 1 ? "" : "s"}.`,
    };
  }

  const prefix = pincode.substring(0, 2);
  const fb = STATE_PREFIX_FALLBACK.find((p) => p.prefix === prefix);
  if (fb) {
    return {
      serviceable: true,
      pincode,
      city: fb.city,
      state: fb.state,
      deliveryDays: fb.days,
      deliveryFee: fb.fee,
      expressFee: null,
      freeOver: FREE_DELIVERY_THRESHOLD,
      source: "fallback",
      message: `Delivery to ${fb.state} in ${fb.days} business days.`,
    };
  }

  // Any other Indian pincode (they start with 1-8): the courier reaches these too, so charge
  // the standard far-zone fee instead of refusing or delivering free by accident.
  if (/^[1-8]/.test(pincode)) {
    return {
      serviceable: true,
      pincode,
      deliveryDays: 7,
      deliveryFee: REST_OF_INDIA_FEE,
      expressFee: null,
      freeOver: FREE_DELIVERY_THRESHOLD,
      source: "fallback",
      message: "Delivery in 7 business days.",
    };
  }

  return {
    serviceable: false,
    pincode,
    source: "none",
    message: "Sorry, we don't deliver to this pincode yet. We're expanding soon!",
  };
}

export type DeliverySlot = {
  id: "standard" | "express";
  label: string;
  description: string;
  fee: number;          // paise
  estimatedDays: string;
  available: boolean;
};

export async function getDeliverySlots(pincode: string): Promise<{
  pincode: string;
  serviceable: boolean;
  city?: string;
  state?: string;
  slots: DeliverySlot[];
  freeOver: number;
}> {
  const estimate = await checkPincodeServiceability(pincode);
  if (!estimate.serviceable) {
    return { pincode, serviceable: false, slots: [], freeOver: FREE_DELIVERY_THRESHOLD };
  }

  const stdDays = estimate.deliveryDays ?? 5;
  const slots: DeliverySlot[] = [
    {
      id: "standard",
      label: "Standard Delivery",
      description: `Delivered in ${stdDays}-${stdDays + 2} business days`,
      fee: estimate.deliveryFee ?? 7900,
      estimatedDays: `${stdDays}-${stdDays + 2}`,
      available: true,
    },
  ];

  if (EXPRESS_ENABLED && estimate.expressFee != null) {
    slots.push({
      id: "express",
      label: "Express Delivery",
      description: "Delivered in 1-2 business days",
      fee: estimate.expressFee,
      estimatedDays: "1-2",
      available: true,
    });
  }

  return {
    pincode: estimate.pincode,
    serviceable: true,
    city: estimate.city,
    state: estimate.state,
    slots,
    freeOver: FREE_DELIVERY_THRESHOLD,
  };
}

export type { DeliveryZone, InsertDeliveryZone };

/**
 * Server-authoritative delivery fee (rupees) for a cart subtotal + chosen slot.
 * Mirrors the checkout display rules exactly:
 *   - the requested slot is used if offered for this pincode, else the first slot
 *   - standard delivery is free when subtotal >= freeOver
 *   - no slots (pincode not in any zone) → no delivery fee
 */
export function computeDeliveryFeeFromSlots(
  slotsResult: { slots: DeliverySlot[]; freeOver: number },
  requestedSlot: "standard" | "express",
  subtotal: number,
): { fee: number; slot: "standard" | "express" } {
  const { slots, freeOver } = slotsResult;
  if (!slots.length) return { fee: 0, slot: "standard" };
  const chosen = slots.find((s) => s.id === requestedSlot) ?? slots[0];
  if (chosen.id === "standard" && subtotal >= freeOver) return { fee: 0, slot: "standard" };
  return { fee: chosen.fee / 100, slot: chosen.id };
}

export async function computeDeliveryFee(
  pincode: string,
  requestedSlot: "standard" | "express",
  subtotal: number,
): Promise<{ fee: number; slot: "standard" | "express" }> {
  return computeDeliveryFeeFromSlots(await getDeliverySlots(pincode), requestedSlot, subtotal);
}
