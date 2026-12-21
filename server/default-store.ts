import type { Store } from "@shared/schema";

/**
 * The store that receives stock when no store is chosen (new products, seeds).
 * Only active stores can sell (checkout and stock lookups skip inactive ones),
 * so stock must land in an active store: the active store with the lowest id.
 * Falls back to the lowest-id store when none is active.
 */
export function pickDefaultStoreId(stores: Pick<Store, "id" | "isActive">[]): number | undefined {
  const byId = [...stores].sort((a, b) => a.id - b.id);
  return (byId.find((s) => s.isActive) ?? byId[0])?.id;
}
