/**
 * Adds the Auguri products, with barcodes and stock, to the database in
 * DATABASE_URL. Products whose name already exists are left untouched, so it is
 * safe to run again. All or nothing: a failure adds no products.
 *
 *   npx tsx script/add-auguri.ts          # show what would be added
 *   npx tsx script/add-auguri.ts --apply  # add them
 */
import { eq } from "drizzle-orm";
import { generateEAN13Barcode, generateSizeBarcodes, inventory, products, stores } from "@shared/schema";
import { AUGURI_PRODUCTS, AUGURI_SIZES, AUGURI_STOCK } from "../server/auguri-catalogue";
import { db, pool } from "../server/db";
import { pickDefaultStoreId } from "../server/default-store";

async function main() {
  const allStores = await db.select().from(stores);
  const store = allStores.find((s) => s.id === pickDefaultStoreId(allStores));
  if (!store?.isActive) throw new Error("No active store to hold the stock");

  const existing = new Set((await db.select({ name: products.name }).from(products)).map((p) => p.name));
  const missing = AUGURI_PRODUCTS.filter((p) => !existing.has(p.name));
  console.log(`${missing.length} to add, ${AUGURI_PRODUCTS.length - missing.length} already there. Stock goes to "${store.name}".`);
  for (const p of missing) console.log(`  ${p.name}: ₹${p.price}`);
  if (!process.argv.includes("--apply")) return console.log("Nothing changed. Run with --apply to add them.");

  await db.transaction(async (tx) => {
    // The site shows the newest (highest id) first, so add them last to first.
    for (const p of [...missing].reverse()) {
      const [{ id }] = await tx.insert(products).values(p).returning({ id: products.id });
      const barcode = generateEAN13Barcode(id);
      await tx.update(products).set({ barcode, sizeBarcodes: generateSizeBarcodes(barcode, AUGURI_SIZES) }).where(eq(products.id, id));
      await tx.insert(inventory).values(
        AUGURI_SIZES.map((size) => ({ productId: id, storeId: store.id, size, quantity: AUGURI_STOCK[size], reservedQty: 0 })),
      );
    }
  });
  console.log(`Added ${missing.length} products.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
