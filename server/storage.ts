import { db } from "./db";
import {
  products, users, stores, inventory, orders, orderItems, supportRequests,
  stylistConversations,
  type Product, type InsertProduct,
  type User, type InsertUser,
  type Store, type InsertStore,
  type Inventory, type InsertInventory,
  type Order, type InsertOrder,
  type OrderItem, type InsertOrderItem,
  type SupportRequest, type InsertSupportRequest,
  type StylistConversation, type InsertStylistConversation,
  getSizesForProduct, subcategoriesOnPage,
} from "@shared/schema";
import { eq, and, desc, sql, gte, lte, inArray, or, ilike } from "drizzle-orm";

export type PeriodMetrics = {
  orders: number;
  sale: number;         // revenue in thousands (₹)
  pcs: number;          // total pieces (units) sold
  marginPercent: number; // margin % = (revenue - cost) / revenue * 100
  valuePerOrder: number;
  avgPcsPerOrder: number; // pcs / orders
  dispatched: number;   // orders that have left the warehouse
  delivered: number;
  pending: number;
};

export type TrendPoint = { label: string; sale: number; orders: number };

export type DashboardMetrics = {
  ld: PeriodMetrics;   // Last Day (yesterday)
  wtd: PeriodMetrics;  // Week To Date
  mtd: PeriodMetrics;  // Month To Date
  ytd: PeriodMetrics;  // Year To Date
};

export type CustomerDetail = {
  id: number;
  mobile: string;
  name: string;
  email: string;
  gender: string;
  ordersCount: number;
  shopValue: number;     // total spend in ₹
  returnOrders: number;  // orders returned / RTO
  address: string;
  pincode: string;
  city: string;
  state: string;
  country: string;
  lastOrderDate: string | null; // ISO date or null
  marketingOptIn: boolean;
};

export interface IStorage {
  searchProducts(query: string): Promise<Product[]>;
  getProducts(): Promise<Product[]>;
  getProductsByCategory(category: string): Promise<Product[]>;
  getProductsByCategoryAndSubcategory(category: string, subcategory: string): Promise<Product[]>;
  getProduct(id: number): Promise<Product | undefined>;
  createProduct(product: InsertProduct): Promise<Product>;
  updateProductBarcode(id: number, barcode: string): Promise<Product | undefined>;
  updateProduct(id: number, patch: Partial<InsertProduct>): Promise<Product | undefined>;
  deleteAllProducts(): Promise<void>;
  deleteProduct(id: number): Promise<{ success: boolean; blocked?: boolean; reason?: "stock" | "orders"; stock?: number }>;

  createUser(user: InsertUser): Promise<User>;
  getUserByMobile(mobile: string): Promise<User | undefined>;
  getUserById(id: number): Promise<User | undefined>;
  getCustomerDetails(): Promise<CustomerDetail[]>;

  getStores(): Promise<Store[]>;
  getStore(id: number): Promise<Store | undefined>;
  createStore(store: InsertStore): Promise<Store>;
  updateStore(id: number, data: Partial<InsertStore>): Promise<Store | undefined>;
  deleteStore(id: number): Promise<boolean>;

  getInventory(filters?: { productId?: number; storeId?: number }): Promise<(Inventory & { productName?: string; storeName?: string; imageUrl?: string; barcode?: string; category?: string; price?: string; costPrice?: string })[]>;
  getInventoryByProductAndStore(productId: number, storeId: number, size?: string): Promise<Inventory | undefined>;
  /** Units that can be sold now, counting active stores only. */
  getSellableStock(productId: number, size?: string): Promise<number>;
  upsertInventory(data: InsertInventory): Promise<Inventory>;
  updateInventoryQuantity(id: number, quantity: number): Promise<Inventory | undefined>;
  getStockByProduct(productId: number): Promise<number>;

  createOrder(order: InsertOrder): Promise<Order>;
  getOrders(filters?: { status?: string; startDate?: Date; endDate?: Date }): Promise<Order[]>;
  getOrder(id: number): Promise<Order | undefined>;
  getOrderByNumber(orderNumber: string): Promise<Order | undefined>;
  getOrderByPaymentRef(razorpayOrderId: string, razorpayPaymentId: string): Promise<Order | undefined>;
  getOrdersByUser(userId: number): Promise<Order[]>;
  updateOrderStatus(id: number, status: string): Promise<Order | undefined>;
  updateOrderPayment(id: number, data: {
    razorpayOrderId?: string;
    razorpayPaymentId?: string;
    paymentStatus?: string;
    invoiceNumber?: string;
    gstAmount?: string;
  }): Promise<Order | undefined>;

  updateOrderShipping(id: number, data: {
    fulfilledFromStoreId?: number;
    shiprocketOrderId?: string;
    shiprocketShipmentId?: string;
    awbNumber?: string;
    courierName?: string;
    trackingUrl?: string;
    logisticsCost?: string;
    status?: string;
  }): Promise<Order | undefined>;

  /** Find the nearest active store that has stock for ALL items in the cart */
  findNearestStoreWithStock(
    items: { productId: number; quantity: number; size?: string }[],
    customerPincode: string
  ): Promise<(Store & { distance?: number }) | null>;

  /** Get all stores that have stock for a given product */
  getStoresWithStock(productId: number, minQty?: number): Promise<(Store & { availableQty: number })[]>;

  createOrderItem(item: InsertOrderItem): Promise<OrderItem>;
  getOrderItems(orderId: number): Promise<(OrderItem & { productName?: string; productImage?: string })[]>;

  getDashboardStats(): Promise<{ totalOrders: number; totalRevenue: number; totalProducts: number; activeStores: number }>;
  getDashboardMetrics(): Promise<DashboardMetrics>;
  getDashboardTrends(period: "weekly" | "monthly" | "quarterly"): Promise<TrendPoint[]>;
  getSalesReport(startDate: Date, endDate: Date): Promise<{ date: string; orders: number; revenue: number }[]>;
  getTopSellingProducts(limit: number): Promise<{ productId: number; name: string; totalQuantity: number; totalRevenue: number }[]>;
  getSalesByCategory(startDate: Date, endDate: Date): Promise<{ category: string; revenue: number; orders: number; profit: number }[]>;
  getGrossProfit(startDate: Date, endDate: Date): Promise<{ revenue: number; cost: number; profit: number }>;

  createSupportRequest(data: InsertSupportRequest): Promise<SupportRequest>;
  getSupportRequests(): Promise<SupportRequest[]>;
  updateSupportRequestStatus(id: number, status: string): Promise<SupportRequest | undefined>;

  // AI Stylist
  getStylistConversation(mobile: string, limit?: number): Promise<StylistConversation[]>;
  addStylistMessage(data: InsertStylistConversation): Promise<StylistConversation>;
  getStylistStats(): Promise<{ totalConversations: number; uniqueUsers: number; productRecommendations: number }>;
}

export class DatabaseStorage implements IStorage {
  private ensureSizes(product: Product): Product {
    if (!product.sizes || product.sizes.length === 0) {
      return { ...product, sizes: getSizesForProduct(product.category, product.subcategory) };
    }
    return product;
  }

  async searchProducts(query: string): Promise<Product[]> {
    const pattern = `%${query}%`;
    const rows = await db.select().from(products).where(
      or(ilike(products.name, pattern), ilike(products.description, pattern))
    ).limit(20);
    return rows.map(p => this.ensureSizes(p));
  }

  async getProducts(): Promise<Product[]> {
    const rows = await db.select().from(products);
    return rows.map(p => this.ensureSizes(p));
  }

  async getProductsByCategory(category: string): Promise<Product[]> {
    const rows = await db.select().from(products).where(eq(products.category, category));
    return rows.map(p => this.ensureSizes(p));
  }

  async getProductsByCategoryAndSubcategory(category: string, subcategory: string): Promise<Product[]> {
    const rows = await db.select().from(products).where(
      and(eq(products.category, category), inArray(products.subcategory, subcategoriesOnPage(category, subcategory)))
    );
    return rows.map(p => this.ensureSizes(p));
  }

  async getProduct(id: number): Promise<Product | undefined> {
    const [product] = await db.select().from(products).where(eq(products.id, id));
    return product ? this.ensureSizes(product) : undefined;
  }

  async createProduct(insertProduct: InsertProduct): Promise<Product> {
    const [product] = await db.insert(products).values(insertProduct).returning();
    return product;
  }

  async updateProductBarcode(id: number, barcode: string): Promise<Product | undefined> {
    const [updated] = await db.update(products).set({ barcode }).where(eq(products.id, id)).returning();
    return updated ? this.ensureSizes(updated) : undefined;
  }

  async updateProduct(id: number, patch: Partial<InsertProduct>): Promise<Product | undefined> {
    const [updated] = await db.update(products).set(patch).where(eq(products.id, id)).returning();
    return updated ? this.ensureSizes(updated) : undefined;
  }

  async deleteAllProducts(): Promise<void> {
    await db.delete(products);
  }

  async deleteProduct(id: number): Promise<{ success: boolean; blocked?: boolean; reason?: "stock" | "orders"; stock?: number }> {
    // Refuse to delete an article that still holds physical stock anywhere in
    // the system. Stock must be brought to zero across all stores first.
    const [stockRow] = await db
      .select({ total: sql<number>`COALESCE(SUM(${inventory.quantity}), 0)` })
      .from(inventory)
      .where(eq(inventory.productId, id));
    const physicalStock = Number(stockRow?.total ?? 0);
    if (physicalStock > 0) return { success: false, blocked: true, reason: "stock", stock: physicalStock };

    // Refuse to delete products that appear in past orders — deleting their
    // order_items would corrupt sales reports / order history.
    const [hist] = await db.select({ id: orderItems.id }).from(orderItems).where(eq(orderItems.productId, id)).limit(1);
    if (hist) return { success: false, blocked: true, reason: "orders" };

    return await db.transaction(async (tx) => {
      await tx.delete(inventory).where(eq(inventory.productId, id));
      const deleted = await tx.delete(products).where(eq(products.id, id)).returning();
      return { success: deleted.length > 0 };
    });
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async getUserByMobile(mobile: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.mobile, mobile));
    return user;
  }

  async getUserById(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getCustomerDetails(): Promise<CustomerDetail[]> {
    const customers = await db
      .select()
      .from(users)
      .where(eq(users.role, "customer"))
      .orderBy(desc(users.id));
    if (customers.length === 0) return [];

    const customerIds = customers.map((c) => c.id);
    const allOrders = await db
      .select({
        userId: orders.userId,
        totalAmount: orders.totalAmount,
        status: orders.status,
        address: orders.shippingAddress,
        city: orders.shippingCity,
        state: orders.shippingState,
        pincode: orders.shippingPincode,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .where(inArray(orders.userId, customerIds))
      .orderBy(desc(orders.createdAt));

    type Agg = {
      ordersCount: number;
      shopValue: number;
      returnOrders: number;
      lastOrderDate: Date | null;
      address: string;
      city: string;
      state: string;
      pincode: string;
    };
    const byUser = new Map<number, Agg>();
    for (const o of allOrders) {
      let agg = byUser.get(o.userId);
      if (!agg) {
        agg = { ordersCount: 0, shopValue: 0, returnOrders: 0, lastOrderDate: null, address: "", city: "", state: "", pincode: "" };
        byUser.set(o.userId, agg);
      }
      agg.ordersCount += 1;
      agg.shopValue += Number(o.totalAmount) || 0;
      if (o.status === "returned" || o.status === "rto") agg.returnOrders += 1;
      const created = o.createdAt ? new Date(o.createdAt) : null;
      // Orders are sorted newest-first, so the first one seen is the latest.
      if (created && (!agg.lastOrderDate || created > agg.lastOrderDate)) {
        agg.lastOrderDate = created;
        agg.address = o.address || "";
        agg.city = o.city || "";
        agg.state = o.state || "";
        agg.pincode = o.pincode || "";
      }
    }

    return customers.map((c) => {
      const agg = byUser.get(c.id);
      return {
        id: c.id,
        mobile: c.mobile,
        name: c.name,
        email: c.email,
        gender: c.gender || "",
        ordersCount: agg?.ordersCount ?? 0,
        shopValue: Math.round(agg?.shopValue ?? 0),
        returnOrders: agg?.returnOrders ?? 0,
        address: agg?.address ?? "",
        pincode: agg?.pincode ?? "",
        city: agg?.city ?? "",
        state: agg?.state ?? "",
        country: "India",
        lastOrderDate: agg?.lastOrderDate ? agg.lastOrderDate.toISOString() : null,
        marketingOptIn: c.marketingOptIn,
      };
    });
  }

  async getStores(): Promise<Store[]> {
    return await db.select().from(stores).orderBy(stores.id);
  }

  async getStore(id: number): Promise<Store | undefined> {
    const [store] = await db.select().from(stores).where(eq(stores.id, id));
    return store;
  }

  async createStore(insertStore: InsertStore): Promise<Store> {
    const [store] = await db.insert(stores).values(insertStore).returning();
    return store;
  }

  async updateStore(id: number, data: Partial<InsertStore>): Promise<Store | undefined> {
    const [store] = await db.update(stores).set(data).where(eq(stores.id, id)).returning();
    return store;
  }

  async deleteStore(id: number): Promise<boolean> {
    // Remove stock records for this store, and detach it from historical order
    // items (order_items.store_id is nullable) so order history is preserved.
    // Run atomically so a failure never leaves a partial state.
    return await db.transaction(async (tx) => {
      await tx.delete(inventory).where(eq(inventory.storeId, id));
      await tx.update(orderItems).set({ storeId: null }).where(eq(orderItems.storeId, id));
      const deleted = await tx.delete(stores).where(eq(stores.id, id)).returning();
      return deleted.length > 0;
    });
  }

  async getInventory(filters?: { productId?: number; storeId?: number }): Promise<(Inventory & { productName?: string; storeName?: string; imageUrl?: string; barcode?: string; category?: string; price?: string; costPrice?: string })[]> {
    let query = db
      .select({
        id: inventory.id,
        productId: inventory.productId,
        storeId: inventory.storeId,
        size: inventory.size,
        quantity: inventory.quantity,
        reservedQty: inventory.reservedQty,
        inwardAt: inventory.inwardAt,
        productName: products.name,
        storeName: stores.name,
        imageUrl: products.imageUrl,
        barcode: products.barcode,
        category: products.category,
        price: products.price,
        costPrice: products.costPrice,
      })
      .from(inventory)
      .leftJoin(products, eq(inventory.productId, products.id))
      .leftJoin(stores, eq(inventory.storeId, stores.id));

    const conditions = [];
    if (filters?.productId) conditions.push(eq(inventory.productId, filters.productId));
    if (filters?.storeId) conditions.push(eq(inventory.storeId, filters.storeId));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const rows = await query;
    return rows.map(r => ({
      id: r.id,
      size: r.size ?? "",
      productId: r.productId,
      storeId: r.storeId,
      quantity: r.quantity,
      reservedQty: r.reservedQty,
      inwardAt: r.inwardAt,
      productName: r.productName ?? undefined,
      storeName: r.storeName ?? undefined,
      imageUrl: r.imageUrl ?? undefined,
      barcode: r.barcode ?? undefined,
      category: r.category ?? undefined,
      price: r.price ?? undefined,
      costPrice: r.costPrice ?? undefined,
    }));
  }

  /** With a size, prefers that size's row and falls back to an unsized row. */
  async getInventoryByProductAndStore(productId: number, storeId: number, size?: string): Promise<Inventory | undefined> {
    const rows = await db.select().from(inventory).where(
      and(eq(inventory.productId, productId), eq(inventory.storeId, storeId))
    );
    if (!size) return rows[0];
    return rows.find((r) => r.size === size) ?? rows.find((r) => r.size === "");
  }

  async getSellableStock(productId: number, size?: string): Promise<number> {
    const rows = await db
      .select({ storeId: inventory.storeId, size: inventory.size, free: sql<number>`${inventory.quantity} - ${inventory.reservedQty}` })
      .from(inventory)
      .innerJoin(stores, eq(inventory.storeId, stores.id))
      .where(and(eq(inventory.productId, productId), eq(stores.isActive, true)));
    const storeIds = Array.from(new Set(rows.map((r) => r.storeId)));
    let total = 0;
    for (const id of storeIds) {
      const own = rows.filter((r) => r.storeId === id);
      const row = size ? own.find((r) => r.size === size) ?? own.find((r) => r.size === "") : own[0];
      total += Math.max(0, Number(row?.free ?? 0));
    }
    return total;
  }

  async upsertInventory(data: InsertInventory): Promise<Inventory> {
    const size = data.size ?? "";
    const conditions = [eq(inventory.productId, data.productId), eq(inventory.storeId, data.storeId), eq(inventory.size, size)];
    const [existing] = await db.select().from(inventory).where(and(...conditions));
    if (existing) {
      // Bump the inward date whenever fresh stock arrives (quantity increases),
      // so inventory age reflects the most recent inward.
      const increased = (data.quantity ?? 0) > existing.quantity;
      const [updated] = await db.update(inventory)
        .set({ quantity: data.quantity, reservedQty: data.reservedQty ?? 0, ...(increased ? { inwardAt: new Date() } : {}) })
        .where(eq(inventory.id, existing.id))
        .returning();
      return updated;
    }
    const [created] = await db.insert(inventory).values({ ...data, size }).returning();
    return created;
  }

  async updateInventoryQuantity(id: number, quantity: number): Promise<Inventory | undefined> {
    const [existing] = await db.select().from(inventory).where(eq(inventory.id, id));
    const increased = existing ? quantity > existing.quantity : false;
    const [updated] = await db.update(inventory)
      .set({ quantity, ...(increased ? { inwardAt: new Date() } : {}) })
      .where(eq(inventory.id, id))
      .returning();
    return updated;
  }

  async getStockByProduct(productId: number): Promise<number> {
    const result = await db
      .select({ total: sql<number>`COALESCE(SUM(${inventory.quantity} - ${inventory.reservedQty}), 0)` })
      .from(inventory)
      .where(eq(inventory.productId, productId));
    return Number(result[0]?.total ?? 0);
  }

  async createOrder(insertOrder: InsertOrder): Promise<Order> {
    const [order] = await db.insert(orders).values(insertOrder).returning();
    return order;
  }

  async getOrders(filters?: { status?: string; startDate?: Date; endDate?: Date }): Promise<Order[]> {
    const conditions = [];
    if (filters?.status) conditions.push(eq(orders.status, filters.status));
    if (filters?.startDate) conditions.push(gte(orders.createdAt, filters.startDate));
    if (filters?.endDate) conditions.push(lte(orders.createdAt, filters.endDate));

    let query = db.select().from(orders).orderBy(desc(orders.createdAt));
    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }
    return await query;
  }

  async getOrder(id: number): Promise<Order | undefined> {
    const [order] = await db.select().from(orders).where(eq(orders.id, id));
    return order;
  }

  async getOrderByNumber(orderNumber: string): Promise<Order | undefined> {
    const [order] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber));
    return order;
  }

  async getOrderByPaymentRef(razorpayOrderId: string, razorpayPaymentId: string): Promise<Order | undefined> {
    const [order] = await db
      .select()
      .from(orders)
      .where(or(eq(orders.razorpayOrderId, razorpayOrderId), eq(orders.razorpayPaymentId, razorpayPaymentId)));
    return order;
  }

  async getOrdersByUser(userId: number): Promise<Order[]> {
    return await db.select().from(orders).where(eq(orders.userId, userId)).orderBy(desc(orders.createdAt));
  }

  async updateOrderStatus(id: number, status: string): Promise<Order | undefined> {
    const [order] = await db.update(orders).set({ status }).where(eq(orders.id, id)).returning();
    return order;
  }

  async updateOrderPayment(id: number, data: {
    razorpayOrderId?: string;
    razorpayPaymentId?: string;
    paymentStatus?: string;
    invoiceNumber?: string;
    gstAmount?: string;
  }): Promise<Order | undefined> {
    const [order] = await db.update(orders).set(data).where(eq(orders.id, id)).returning();
    return order;
  }

  async updateOrderShipping(id: number, data: {
    fulfilledFromStoreId?: number;
    shiprocketOrderId?: string;
    shiprocketShipmentId?: string;
    awbNumber?: string;
    courierName?: string;
    trackingUrl?: string;
    logisticsCost?: string;
    status?: string;
  }): Promise<Order | undefined> {
    const [order] = await db.update(orders).set(data).where(eq(orders.id, id)).returning();
    return order;
  }

  /**
   * Find the nearest active store that has stock for ALL items in the order.
   *
   * Strategy:
   * 1. Get all active stores
   * 2. For each store, check if it has enough inventory for every item
   * 3. Among qualifying stores, pick the one nearest to the customer pincode
   *
   * Distance is approximated using the pincode's first 2 digits (postal zone).
   * If lat/lng are set on the store, uses Haversine distance to the customer's
   * approximate location (pincode centroid). Otherwise falls back to pincode
   * zone proximity.
   */
  async findNearestStoreWithStock(
    items: { productId: number; quantity: number; size?: string }[],
    customerPincode: string
  ): Promise<(Store & { distance?: number }) | null> {
    const activeStores = await db.select().from(stores).where(eq(stores.isActive, true));
    if (activeStores.length === 0) return null;

    // Check which stores can fulfill ALL items
    const qualifyingStores: (Store & { distance?: number })[] = [];

    for (const store of activeStores) {
      let canFulfill = true;
      for (const item of items) {
        const inv = await this.getInventoryByProductAndStore(item.productId, store.id, item.size);
        if (!inv || (inv.quantity - inv.reservedQty) < item.quantity) {
          canFulfill = false;
          break;
        }
      }
      if (canFulfill) {
        const distance = this.calculatePincodeDistance(store.pincode, customerPincode, store.latitude, store.longitude);
        qualifyingStores.push({ ...store, distance });
      }
    }

    if (qualifyingStores.length === 0) {
      // Fallback: find ANY store that can fulfill (split shipment if needed later)
      // For now, find the store that has the most items
      let bestStore: Store | null = null;
      let bestCount = 0;
      for (const store of activeStores) {
        let count = 0;
        for (const item of items) {
          const inv = await this.getInventoryByProductAndStore(item.productId, store.id, item.size);
          if (inv && (inv.quantity - inv.reservedQty) >= item.quantity) count++;
        }
        if (count > bestCount) { bestCount = count; bestStore = store; }
      }
      return bestStore ? { ...bestStore, distance: undefined } : null;
    }

    // Sort by distance (nearest first)
    qualifyingStores.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
    return qualifyingStores[0];
  }

  /**
   * Approximate distance between two Indian pincodes.
   * Uses lat/lng if available, otherwise falls back to postal zone matching.
   */
  private calculatePincodeDistance(
    storePincode: string,
    customerPincode: string,
    storeLat?: string | null,
    storeLng?: string | null
  ): number {
    // If store has lat/lng, use approximate customer location from pincode
    if (storeLat && storeLng) {
      const customerCoords = this.approximateCoordinates(customerPincode);
      if (customerCoords) {
        return this.haversine(
          Number(storeLat), Number(storeLng),
          customerCoords.lat, customerCoords.lng
        );
      }
    }

    // Fallback: zone-based proximity
    // Same city (first 3 digits match) = 0 km
    // Same state/zone (first 2 digits match) = 100 km
    // Same region (first 1 digit match) = 500 km
    // Different region = 1500 km
    if (storePincode.substring(0, 3) === customerPincode.substring(0, 3)) return 0;
    if (storePincode.substring(0, 2) === customerPincode.substring(0, 2)) return 100;
    if (storePincode[0] === customerPincode[0]) return 500;
    return 1500;
  }

  /** Haversine distance in km */
  private haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  /**
   * Approximate lat/lng from Indian pincode first 2 digits (postal zone).
   * These are rough centroids — enough for nearest-store ranking.
   */
  private approximateCoordinates(pincode: string): { lat: number; lng: number } | null {
    const zone = pincode.substring(0, 2);
    const zoneCoords: Record<string, { lat: number; lng: number }> = {
      // Delhi NCR
      "11": { lat: 28.61, lng: 77.23 },
      // UP
      "20": { lat: 26.85, lng: 80.95 }, "21": { lat: 26.85, lng: 81.00 },
      "22": { lat: 26.45, lng: 80.35 }, "23": { lat: 27.18, lng: 79.00 },
      "24": { lat: 28.63, lng: 77.37 }, "25": { lat: 29.97, lng: 78.07 },
      "26": { lat: 28.98, lng: 79.41 }, "27": { lat: 26.45, lng: 83.38 },
      "28": { lat: 27.20, lng: 79.00 },
      // Rajasthan
      "30": { lat: 26.92, lng: 75.79 }, "31": { lat: 27.63, lng: 75.15 },
      "32": { lat: 28.02, lng: 73.31 }, "33": { lat: 26.30, lng: 73.02 },
      "34": { lat: 24.58, lng: 73.68 },
      // Gujarat
      "36": { lat: 23.02, lng: 72.57 }, "37": { lat: 22.31, lng: 70.80 },
      "38": { lat: 21.17, lng: 72.83 }, "39": { lat: 21.77, lng: 72.15 },
      // Maharashtra
      "40": { lat: 19.08, lng: 72.88 }, "41": { lat: 18.52, lng: 73.86 },
      "42": { lat: 19.88, lng: 75.32 }, "43": { lat: 20.93, lng: 77.75 },
      "44": { lat: 21.15, lng: 79.09 },
      // Telangana / AP
      "50": { lat: 17.39, lng: 78.49 }, "51": { lat: 17.00, lng: 78.00 },
      "52": { lat: 15.83, lng: 78.05 }, "53": { lat: 17.73, lng: 83.30 },
      // Karnataka
      "56": { lat: 12.97, lng: 77.59 }, "57": { lat: 15.36, lng: 75.12 },
      "58": { lat: 15.85, lng: 74.50 },
      // Tamil Nadu
      "60": { lat: 13.08, lng: 80.27 }, "61": { lat: 11.66, lng: 78.16 },
      "62": { lat: 10.79, lng: 78.70 }, "63": { lat: 11.02, lng: 76.97 },
      "64": { lat: 9.92, lng: 78.12 },
      // Kerala
      "67": { lat: 11.25, lng: 75.77 }, "68": { lat: 9.93, lng: 76.26 },
      "69": { lat: 8.52, lng: 76.94 },
      // West Bengal
      "70": { lat: 22.57, lng: 88.36 }, "71": { lat: 22.65, lng: 88.40 },
      "72": { lat: 23.24, lng: 87.86 }, "73": { lat: 23.53, lng: 87.33 },
      // MP / CG
      "45": { lat: 22.72, lng: 75.86 }, "46": { lat: 23.26, lng: 77.41 },
      "47": { lat: 24.53, lng: 80.33 }, "48": { lat: 21.25, lng: 81.63 },
      "49": { lat: 21.27, lng: 81.60 },
      // Punjab / Haryana
      "12": { lat: 28.46, lng: 77.03 }, "13": { lat: 30.73, lng: 76.78 },
      "14": { lat: 31.63, lng: 74.87 }, "15": { lat: 31.10, lng: 77.17 },
      "16": { lat: 30.73, lng: 76.78 },
      // Bihar / Jharkhand
      "80": { lat: 25.61, lng: 85.14 }, "81": { lat: 25.60, lng: 85.12 },
      "82": { lat: 24.80, lng: 84.99 }, "83": { lat: 23.35, lng: 85.33 },
      // Odisha
      "75": { lat: 20.30, lng: 85.83 }, "76": { lat: 20.27, lng: 85.84 },
      "77": { lat: 21.47, lng: 83.97 },
      // Assam / NE
      "78": { lat: 26.14, lng: 91.74 }, "79": { lat: 23.73, lng: 92.72 },
    };
    return zoneCoords[zone] || null;
  }

  async getStoresWithStock(productId: number, minQty: number = 1): Promise<(Store & { availableQty: number })[]> {
    const rows = await db
      .select({
        id: stores.id,
        name: stores.name,
        city: stores.city,
        state: stores.state,
        pincode: stores.pincode,
        address: stores.address,
        phone: stores.phone,
        isActive: stores.isActive,
        latitude: stores.latitude,
        longitude: stores.longitude,
        availableQty: sql<number>`${inventory.quantity} - ${inventory.reservedQty}`,
      })
      .from(inventory)
      .innerJoin(stores, eq(inventory.storeId, stores.id))
      .where(
        and(
          eq(inventory.productId, productId),
          eq(stores.isActive, true),
          sql`${inventory.quantity} - ${inventory.reservedQty} >= ${minQty}`
        )
      )
      .orderBy(desc(sql`${inventory.quantity} - ${inventory.reservedQty}`));

    return rows.map(r => ({
      ...r,
      availableQty: Number(r.availableQty),
    }));
  }

  async createOrderItem(item: InsertOrderItem): Promise<OrderItem> {
    const [created] = await db.insert(orderItems).values(item).returning();
    return created;
  }

  async getOrderItems(orderId: number): Promise<(OrderItem & { productName?: string; productImage?: string })[]> {
    const rows = await db
      .select({
        id: orderItems.id,
        orderId: orderItems.orderId,
        productId: orderItems.productId,
        storeId: orderItems.storeId,
        quantity: orderItems.quantity,
        price: orderItems.price,
        costPrice: products.costPrice,
        size: orderItems.size,
        productName: products.name,
        productImage: products.imageUrl,
      })
      .from(orderItems)
      .leftJoin(products, eq(orderItems.productId, products.id))
      .where(eq(orderItems.orderId, orderId));

    return rows.map(r => ({
      id: r.id,
      orderId: r.orderId,
      productId: r.productId,
      storeId: r.storeId,
      quantity: r.quantity,
      price: r.price,
      costPrice: r.costPrice ?? "0",
      size: r.size,
      productName: r.productName ?? undefined,
      productImage: r.productImage ?? undefined,
    }));
  }

  async getDashboardStats(): Promise<{ totalOrders: number; totalRevenue: number; totalProducts: number; activeStores: number }> {
    const [orderStats] = await db
      .select({
        totalOrders: sql<number>`COUNT(*)`,
        totalRevenue: sql<number>`COALESCE(SUM(${orders.totalAmount}), 0)`,
      })
      .from(orders);

    const [productStats] = await db
      .select({ totalProducts: sql<number>`COUNT(*)` })
      .from(products);

    const [storeStats] = await db
      .select({ activeStores: sql<number>`COUNT(*)` })
      .from(stores)
      .where(eq(stores.isActive, true));

    return {
      totalOrders: Number(orderStats?.totalOrders ?? 0),
      totalRevenue: Number(orderStats?.totalRevenue ?? 0),
      totalProducts: Number(productStats?.totalProducts ?? 0),
      activeStores: Number(storeStats?.activeStores ?? 0),
    };
  }

  async getDashboardMetrics(): Promise<DashboardMetrics> {
    const now = new Date();

    // Yesterday (last day)
    const ldStart = new Date(now); ldStart.setDate(ldStart.getDate() - 1); ldStart.setHours(0, 0, 0, 0);
    const ldEnd = new Date(now); ldEnd.setDate(ldEnd.getDate() - 1); ldEnd.setHours(23, 59, 59, 999);

    // Week to date (Monday of current week)
    const wtdStart = new Date(now);
    const dayOfWeek = wtdStart.getDay();
    const diff = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // Monday = 0 offset
    wtdStart.setDate(wtdStart.getDate() - diff);
    wtdStart.setHours(0, 0, 0, 0);

    // Month to date (1st of current month)
    const mtdStart = new Date(now.getFullYear(), now.getMonth(), 1);

    // Year to date (Jan 1st of current year)
    const ytdStart = new Date(now.getFullYear(), 0, 1);

    const fetchPeriod = async (start: Date, end: Date): Promise<PeriodMetrics> => {
      const [stats] = await db
        .select({
          totalOrders: sql<number>`COUNT(*)`,
          totalRevenue: sql<number>`COALESCE(SUM(${orders.totalAmount}::numeric), 0)`,
          totalLogistics: sql<number>`COALESCE(SUM(${orders.logisticsCost}::numeric), 0)`,
          dispatched: sql<number>`COUNT(*) FILTER (WHERE ${orders.status} IN ('shipped', 'in_transit', 'out_for_delivery', 'delivered', 'rto'))`,
          delivered: sql<number>`COUNT(*) FILTER (WHERE ${orders.status} = 'delivered')`,
          pending: sql<number>`COUNT(*) FILTER (WHERE ${orders.status} NOT IN ('delivered', 'cancelled', 'returned', 'rto'))`,
        })
        .from(orders)
        .where(and(gte(orders.createdAt, start), lte(orders.createdAt, end)));

      // Calculate total cost + pieces from order_items
      const [costStats] = await db
        .select({
          totalCost: sql<number>`COALESCE(SUM(${orderItems.costPrice}::numeric * ${orderItems.quantity}), 0)`,
          totalItemRevenue: sql<number>`COALESCE(SUM(${orderItems.price}::numeric * ${orderItems.quantity}), 0)`,
          totalPcs: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)`,
        })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .where(and(gte(orders.createdAt, start), lte(orders.createdAt, end)));

      const totalOrders = Number(stats?.totalOrders ?? 0);
      const totalRevenue = Number(stats?.totalRevenue ?? 0);
      const totalLogistics = Number(stats?.totalLogistics ?? 0);
      const totalCost = Number(costStats?.totalCost ?? 0);
      const totalItemRevenue = Number(costStats?.totalItemRevenue ?? 0);
      const totalPcs = Number(costStats?.totalPcs ?? 0);
      // Margin % = (Revenue - Cost Price - Logistics) / Revenue * 100
      const marginPercent = totalItemRevenue > 0
        ? Math.round(((totalItemRevenue - totalCost - totalLogistics) / totalItemRevenue) * 100)
        : 0;

      return {
        orders: totalOrders,
        sale: Math.round(totalRevenue / 1000),  // convert to thousands
        pcs: totalPcs,
        marginPercent,
        valuePerOrder: totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0,
        avgPcsPerOrder: totalOrders > 0 ? Math.round((totalPcs / totalOrders) * 10) / 10 : 0,
        dispatched: Number(stats?.dispatched ?? 0),
        delivered: Number(stats?.delivered ?? 0),
        pending: Number(stats?.pending ?? 0),
      };
    };

    const [ld, wtd, mtd, ytd] = await Promise.all([
      fetchPeriod(ldStart, ldEnd),
      fetchPeriod(wtdStart, now),
      fetchPeriod(mtdStart, now),
      fetchPeriod(ytdStart, now),
    ]);

    return { ld, wtd, mtd, ytd };
  }

  async getDashboardTrends(period: "weekly" | "monthly" | "quarterly"): Promise<TrendPoint[]> {
    const now = new Date();

    // Determine fetch range
    let rangeStart: Date;
    if (period === "weekly") {
      rangeStart = new Date(now.getFullYear(), 0, 1); // Jan 1 of current calendar year
    } else {
      // Financial year (April–March): starts in April; before April we're in the prior FY
      const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
      rangeStart = new Date(fyStartYear, 3, 1); // April 1
    }

    const rows = await db
      .select({ createdAt: orders.createdAt, amount: orders.totalAmount })
      .from(orders)
      .where(and(gte(orders.createdAt, rangeStart), lte(orders.createdAt, now)));

    if (period === "weekly") {
      const start = rangeStart;
      // A Jan-1-based year spans at most 53 seven-day buckets (the last is partial),
      // so allocate 53 and never clamp real data into the final full week.
      const buckets: TrendPoint[] = Array.from({ length: 53 }, (_, i) => ({ label: `W${i + 1}`, sale: 0, orders: 0 }));
      for (const r of rows) {
        const d = new Date(r.createdAt);
        const wk = Math.min(52, Math.max(0, Math.floor((d.getTime() - start.getTime()) / (7 * 86400000))));
        buckets[wk].sale += Number(r.amount) || 0;
        buckets[wk].orders += 1;
      }
      const currentWeek = Math.min(52, Math.max(0, Math.floor((now.getTime() - start.getTime()) / (7 * 86400000))));
      return buckets.slice(0, currentWeek + 1).map((b) => ({ ...b, sale: Math.round(b.sale) }));
    }

    // Monthly / quarterly use FY month indexing (April = 0 … March = 11)
    const monthLabels = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];
    const fyMonthIndex = (d: Date) => {
      let idx = d.getMonth() - 3;
      if (idx < 0) idx += 12;
      return idx;
    };

    if (period === "monthly") {
      const buckets: TrendPoint[] = monthLabels.map((label) => ({ label, sale: 0, orders: 0 }));
      for (const r of rows) {
        const idx = fyMonthIndex(new Date(r.createdAt));
        buckets[idx].sale += Number(r.amount) || 0;
        buckets[idx].orders += 1;
      }
      const curIdx = fyMonthIndex(now);
      return buckets.slice(0, curIdx + 1).map((b) => ({ ...b, sale: Math.round(b.sale) }));
    }

    // quarterly: Q1 Apr–Jun, Q2 Jul–Sep, Q3 Oct–Dec, Q4 Jan–Mar
    const qBuckets: TrendPoint[] = [
      { label: "Q1", sale: 0, orders: 0 },
      { label: "Q2", sale: 0, orders: 0 },
      { label: "Q3", sale: 0, orders: 0 },
      { label: "Q4", sale: 0, orders: 0 },
    ];
    for (const r of rows) {
      const q = Math.floor(fyMonthIndex(new Date(r.createdAt)) / 3);
      qBuckets[q].sale += Number(r.amount) || 0;
      qBuckets[q].orders += 1;
    }
    const curQ = Math.floor(fyMonthIndex(now) / 3);
    return qBuckets.slice(0, curQ + 1).map((b) => ({ ...b, sale: Math.round(b.sale) }));
  }

  async getSalesReport(startDate: Date, endDate: Date): Promise<{ date: string; orders: number; revenue: number }[]> {
    const rows = await db
      .select({
        date: sql<string>`DATE(${orders.createdAt})::text`,
        orders: sql<number>`COUNT(*)`,
        revenue: sql<number>`COALESCE(SUM(${orders.totalAmount}), 0)`,
      })
      .from(orders)
      .where(and(gte(orders.createdAt, startDate), lte(orders.createdAt, endDate)))
      .groupBy(sql`DATE(${orders.createdAt})`)
      .orderBy(sql`DATE(${orders.createdAt})`);

    return rows.map(r => ({
      date: r.date,
      orders: Number(r.orders),
      revenue: Number(r.revenue),
    }));
  }

  async getTopSellingProducts(limit: number): Promise<{ productId: number; name: string; totalQuantity: number; totalRevenue: number }[]> {
    const rows = await db
      .select({
        productId: orderItems.productId,
        name: products.name,
        totalQuantity: sql<number>`SUM(${orderItems.quantity})`,
        totalRevenue: sql<number>`SUM(${orderItems.quantity} * ${orderItems.price})`,
      })
      .from(orderItems)
      .leftJoin(products, eq(orderItems.productId, products.id))
      .groupBy(orderItems.productId, products.name)
      .orderBy(sql`SUM(${orderItems.quantity}) DESC`)
      .limit(limit);

    return rows.map(r => ({
      productId: r.productId,
      name: r.name ?? "Unknown",
      totalQuantity: Number(r.totalQuantity),
      totalRevenue: Number(r.totalRevenue),
    }));
  }

  async getSalesByCategory(startDate: Date, endDate: Date): Promise<{ category: string; revenue: number; orders: number; profit: number }[]> {
    const rows = await db
      .select({
        category: products.category,
        revenue: sql<number>`SUM(${orderItems.quantity} * ${orderItems.price})`,
        orders: sql<number>`COUNT(DISTINCT ${orderItems.orderId})`,
        profit: sql<number>`SUM(${orderItems.quantity} * (${orderItems.price} - ${orderItems.costPrice}))`,
      })
      .from(orderItems)
      .innerJoin(products, eq(orderItems.productId, products.id))
      .innerJoin(orders, and(eq(orderItems.orderId, orders.id), gte(orders.createdAt, startDate), lte(orders.createdAt, endDate)))
      .groupBy(products.category)
      .orderBy(sql`SUM(${orderItems.quantity} * ${orderItems.price}) DESC`);

    return rows.map(r => ({
      category: r.category,
      revenue: Number(r.revenue),
      orders: Number(r.orders),
      profit: Number(r.profit),
    }));
  }

  async getGrossProfit(startDate: Date, endDate: Date): Promise<{ revenue: number; cost: number; profit: number }> {
    const [row] = await db
      .select({
        revenue: sql<number>`COALESCE(SUM(${orderItems.quantity} * ${orderItems.price}), 0)`,
        cost: sql<number>`COALESCE(SUM(${orderItems.quantity} * ${orderItems.costPrice}), 0)`,
      })
      .from(orderItems)
      .innerJoin(orders, and(eq(orderItems.orderId, orders.id), gte(orders.createdAt, startDate), lte(orders.createdAt, endDate)));

    const revenue = Number(row?.revenue ?? 0);
    const cost = Number(row?.cost ?? 0);
    return { revenue, cost, profit: revenue - cost };
  }

  async createSupportRequest(data: InsertSupportRequest): Promise<SupportRequest> {
    const [req] = await db.insert(supportRequests).values(data).returning();
    return req;
  }

  async getSupportRequests(): Promise<SupportRequest[]> {
    return db.select().from(supportRequests).orderBy(desc(supportRequests.createdAt));
  }

  async updateSupportRequestStatus(id: number, status: string): Promise<SupportRequest | undefined> {
    const [updated] = await db.update(supportRequests).set({ status }).where(eq(supportRequests.id, id)).returning();
    return updated;
  }

  // ---------------------------------------------------------------------------
  // AI Stylist
  // ---------------------------------------------------------------------------
  async getStylistConversation(mobile: string, limit = 20): Promise<StylistConversation[]> {
    if (!mobile) {
      // Return all recent messages across all users (for admin)
      return db
        .select()
        .from(stylistConversations)
        .orderBy(desc(stylistConversations.createdAt))
        .limit(limit);
    }
    return db
      .select()
      .from(stylistConversations)
      .where(eq(stylistConversations.mobile, mobile))
      .orderBy(desc(stylistConversations.createdAt))
      .limit(limit)
      .then((rows) => rows.reverse()); // chronological order
  }

  async addStylistMessage(data: InsertStylistConversation): Promise<StylistConversation> {
    const [msg] = await db.insert(stylistConversations).values(data).returning();
    return msg;
  }

  async getStylistStats(): Promise<{ totalConversations: number; uniqueUsers: number; productRecommendations: number }> {
    const [stats] = await db
      .select({
        totalConversations: sql<number>`COUNT(*)`,
        uniqueUsers: sql<number>`COUNT(DISTINCT ${stylistConversations.mobile})`,
        productRecommendations: sql<number>`COUNT(*) FILTER (WHERE ${stylistConversations.productIds} IS NOT NULL AND ${stylistConversations.productIds} != '')`,
      })
      .from(stylistConversations);
    return {
      totalConversations: Number(stats?.totalConversations ?? 0),
      uniqueUsers: Number(stats?.uniqueUsers ?? 0),
      productRecommendations: Number(stats?.productRecommendations ?? 0),
    };
  }
}

export const storage = new DatabaseStorage();
