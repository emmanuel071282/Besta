import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import AdminLayout from "./AdminLayout";
import { Loader2, AlertTriangle, Plus, Search, ImageIcon, Download } from "lucide-react";
import type { Inventory, Store, Product } from "@shared/schema";
import { getSizesForProduct } from "@shared/schema";
import { cn } from "@/lib/utils";

type InventoryRow = Inventory & {
  productName?: string;
  storeName?: string;
  imageUrl?: string;
  barcode?: string;
  category?: string;
  price?: string;
  costPrice?: string;
};

function ageInDays(inwardAt?: string | Date | null): number | null {
  if (!inwardAt) return null;
  const d = new Date(inwardAt);
  if (isNaN(d.getTime())) return null;
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000));
}

function formatDate(inwardAt?: string | Date | null): string {
  if (!inwardAt) return "—";
  const d = new Date(inwardAt);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function csvCell(v: unknown): string {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function InventoryPage() {
  const [filterStore, setFilterStore] = useState<string>("");
  const [search, setSearch] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [addForm, setAddForm] = useState({ productId: "", storeId: "", size: "", quantity: "" });

  const { data: inventoryData, isLoading } = useQuery<InventoryRow[]>({
    queryKey: ["/api/admin/inventory", { storeId: filterStore }],
    queryFn: async () => {
      const params = filterStore ? `?storeId=${filterStore}` : "";
      const res = await fetch(`/api/admin/inventory${params}`, { credentials: "include" });
      return res.json();
    },
  });

  const { data: allStores } = useQuery<Store[]>({
    queryKey: ["/api/admin/stores"],
  });

  const { data: allProducts } = useQuery<Product[]>({
    queryKey: ["/api/admin/products"],
  });

  const updateQtyMutation = useMutation({
    mutationFn: async ({ id, quantity }: { id: number; quantity: number }) => {
      await apiRequest("PATCH", `/api/admin/inventory/${id}`, { quantity });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/inventory"] });
    },
  });

  const addInventoryMutation = useMutation({
    mutationFn: async (data: { productId: number; storeId: number; size: string; quantity: number }) => {
      await apiRequest("POST", "/api/admin/inventory", { ...data, reservedQty: 0 });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/inventory"] });
      setShowAddForm(false);
      setAddForm({ productId: "", storeId: "", size: "", quantity: "" });
    },
  });

  const addFormProduct = useMemo(
    () => allProducts?.find((p) => String(p.id) === addForm.productId),
    [allProducts, addForm.productId],
  );
  const addFormSizes = useMemo(() => {
    if (!addFormProduct) return [] as string[];
    return addFormProduct.sizes && addFormProduct.sizes.length > 0
      ? addFormProduct.sizes
      : getSizesForProduct(addFormProduct.category, addFormProduct.subcategory);
  }, [addFormProduct]);

  const productById = useMemo(() => {
    const m = new Map<number, Product>();
    (allProducts ?? []).forEach((p) => m.set(p.id, p));
    return m;
  }, [allProducts]);

  const rows = useMemo(() => {
    const list = (inventoryData ?? []).map((inv) => {
      const p = productById.get(inv.productId);
      return {
        ...inv,
        barcode: p?.barcode || "",
        category: p ? `${p.category}${p.subcategory ? " / " + p.subcategory : ""}` : "",
        price: p?.price || "",
        costPrice: p?.costPrice || "",
      };
    });
    const q = search.trim().toLowerCase();
    const filtered = q
      ? list.filter((r) =>
          (r.productName || "").toLowerCase().includes(q) ||
          (r.barcode || "").toLowerCase().includes(q) ||
          (r.storeName || "").toLowerCase().includes(q) ||
          (r.category || "").toLowerCase().includes(q),
        )
      : list;
    return filtered.sort((a, b) =>
      (a.storeName || "").localeCompare(b.storeName || "") ||
      (a.productName || "").localeCompare(b.productName || "") ||
      (a.size || "").localeCompare(b.size || ""),
    );
  }, [inventoryData, productById, search]);

  const lowStockItems = rows.filter((i) => i.quantity < 5);

  const handleExport = () => {
    const headers = [
      "Barcode", "Article", "Category", "Store", "Size",
      "Quantity", "Reserved", "Available", "Inward Date", "Age (days)",
      "Cost (₹)", "SP (₹)", "Stock Value (₹)",
    ];
    const lines = rows.map((r) => {
      const available = r.quantity - (r.reservedQty ?? 0);
      const cost = Number(r.costPrice || 0);
      const sp = Number(r.price || 0);
      const stockValue = r.quantity * cost;
      const age = ageInDays(r.inwardAt);
      return [
        r.barcode || "",
        r.productName || `#${r.productId}`,
        r.category || "",
        r.storeName || `#${r.storeId}`,
        r.size || "",
        r.quantity,
        r.reservedQty ?? 0,
        available,
        formatDate(r.inwardAt),
        age == null ? "" : age,
        cost,
        sp,
        stockValue,
      ].map(csvCell).join(",");
    });
    const csv = [headers.join(","), ...lines].join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const storeLabel = filterStore ? (allStores?.find((s) => String(s.id) === filterStore)?.name || "store").replace(/\s+/g, "-") : "all-stores";
    a.download = `besta-inventory-${storeLabel}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <AdminLayout>
      <div className="mb-8 flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight" data-testid="text-admin-inventory-title">Inventory</h1>
          <p className="text-muted-foreground text-sm mt-1">Stock by store + size. Click a row to expand size breakdown.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExport}
            disabled={rows.length === 0}
            data-testid="button-export-inventory"
            className="flex items-center gap-2 border border-border px-4 py-2 text-xs uppercase tracking-widest font-semibold hover:bg-secondary transition-colors disabled:opacity-50"
          >
            <Download className="w-4 h-4" /> Export
          </button>
          <button
            onClick={() => setShowAddForm(!showAddForm)}
            data-testid="button-add-inventory"
            className="flex items-center gap-2 bg-foreground text-background px-4 py-2 text-xs uppercase tracking-widest font-semibold hover:opacity-90 transition-opacity"
          >
            <Plus className="w-4 h-4" /> Add Stock
          </button>
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addInventoryMutation.mutate({
              productId: Number(addForm.productId),
              storeId: Number(addForm.storeId),
              size: addForm.size,
              quantity: Number(addForm.quantity),
            });
          }}
          className="bg-background border border-border p-6 mb-8 grid grid-cols-1 md:grid-cols-5 gap-4"
        >
          <div>
            <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Product</label>
            <select data-testid="select-add-product" value={addForm.productId}
              onChange={(e) => setAddForm({ ...addForm, productId: e.target.value, size: "" })}
              className="w-full border border-border bg-background px-3 py-2 text-sm focus:outline-none" required>
              <option value="">Select product</option>
              {allProducts?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Store</label>
            <select data-testid="select-add-store" value={addForm.storeId} onChange={(e) => setAddForm({ ...addForm, storeId: e.target.value })}
              className="w-full border border-border bg-background px-3 py-2 text-sm focus:outline-none" required>
              <option value="">Select store</option>
              {allStores?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Size</label>
            <select data-testid="select-add-size" value={addForm.size}
              onChange={(e) => setAddForm({ ...addForm, size: e.target.value })}
              className="w-full border border-border bg-background px-3 py-2 text-sm focus:outline-none"
              disabled={!addForm.productId} required>
              <option value="">{addForm.productId ? "Select size" : "Pick product first"}</option>
              {addFormSizes.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Quantity</label>
            <input data-testid="input-add-quantity" type="number" min="0" value={addForm.quantity}
              onChange={(e) => setAddForm({ ...addForm, quantity: e.target.value })}
              className="w-full border border-border bg-background px-3 py-2 text-sm focus:outline-none" required />
          </div>
          <div className="flex items-end gap-2">
            <button type="submit" disabled={addInventoryMutation.isPending} data-testid="button-save-inventory"
              className="bg-foreground text-background px-4 py-2 text-xs uppercase tracking-widest font-semibold hover:opacity-90 disabled:opacity-50 flex items-center gap-2">
              {addInventoryMutation.isPending && <Loader2 className="w-3 h-3 animate-spin" />}
              Add
            </button>
            <button type="button" onClick={() => setShowAddForm(false)} className="border border-border px-4 py-2 text-xs uppercase tracking-widest font-semibold hover:bg-secondary">
              Cancel
            </button>
          </div>
        </form>
      )}

      {lowStockItems.length > 0 && (
        <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 p-4 mb-6 flex items-start gap-3" data-testid="alert-low-stock">
          <AlertTriangle className="w-5 h-5 text-yellow-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-yellow-800 dark:text-yellow-200 text-sm">Low Stock Alert</p>
            <p className="text-yellow-700 dark:text-yellow-300 text-xs mt-1">
              {lowStockItems.length} size-level row(s) have fewer than 5 units in stock
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-4 mb-6 items-end">
        <div>
          <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Filter by Store</label>
          <select
            value={filterStore}
            onChange={(e) => setFilterStore(e.target.value)}
            data-testid="select-filter-store"
            className="border border-border bg-background px-3 py-2 text-sm focus:outline-none min-w-[200px]"
          >
            <option value="">All Stores</option>
            {allStores?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div className="flex-1 min-w-[240px]">
          <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Search</label>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Barcode, name, category, store…"
              className="w-full border border-border bg-background pl-9 pr-3 py-2 text-sm focus:outline-none"
              data-testid="input-search-inventory"
            />
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : (
        <div className="bg-background border border-border">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground">Store</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground">Barcode</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground">Image</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground">Name</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground">Category</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground text-right">SP (₹)</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground text-right">Cost (₹)</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground">Size</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground text-right">Stock</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground">Inward Date</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground text-right">Age</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground">Update</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr><td colSpan={12} className="px-6 py-8 text-center text-muted-foreground">No inventory records</td></tr>
                ) : (
                  rows.map((inv) => {
                    const isLow = inv.quantity < 5;
                    return (
                      <tr key={inv.id} className={cn("border-b border-border/50 hover:bg-secondary/30", isLow && "bg-yellow-50/40 dark:bg-yellow-900/10")} data-testid={`row-inventory-${inv.id}`}>
                        <td className="px-4 py-3 text-muted-foreground">{inv.storeName || `#${inv.storeId}`}</td>
                        <td className="px-4 py-3 font-mono text-xs">{inv.barcode || "—"}</td>
                        <td className="px-4 py-3">
                          {inv.imageUrl ? (
                            <img src={inv.imageUrl} alt={inv.productName || ""} className="w-10 h-10 object-cover border border-border" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} data-testid={`img-inventory-${inv.id}`} />
                          ) : (
                            <div className="w-10 h-10 bg-secondary border border-border flex items-center justify-center">
                              <ImageIcon className="w-4 h-4 text-muted-foreground" />
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-medium">{inv.productName || `#${inv.productId}`}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">{inv.category || "—"}</td>
                        <td className="px-4 py-3 text-right">{inv.price ? Number(inv.price).toLocaleString("en-IN") : "—"}</td>
                        <td className="px-4 py-3 text-right text-muted-foreground">{inv.costPrice ? Number(inv.costPrice).toLocaleString("en-IN") : "—"}</td>
                        <td className="px-4 py-3 font-semibold">{inv.size || "—"}</td>
                        <td className="px-4 py-3 text-right">
                          <span className={cn("font-semibold", isLow && "text-red-600")}>{inv.quantity}</span>
                          {isLow && <AlertTriangle className="w-3 h-3 text-red-500 inline ml-1" />}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap" data-testid={`text-inward-${inv.id}`}>
                          {formatDate(inv.inwardAt)}
                        </td>
                        <td className="px-4 py-3 text-right text-xs whitespace-nowrap" data-testid={`text-age-${inv.id}`}>
                          {(() => {
                            const age = ageInDays(inv.inwardAt);
                            if (age == null) return <span className="text-muted-foreground">—</span>;
                            const stale = age >= 90;
                            return <span className={cn(stale ? "text-red-600 font-semibold" : "text-muted-foreground")}>{age}d</span>;
                          })()}
                        </td>
                        <td className="px-4 py-3">
                          <InlineQtyEditor
                            currentQty={inv.quantity}
                            onSave={(qty) => updateQtyMutation.mutate({ id: inv.id, quantity: qty })}
                            isPending={updateQtyMutation.isPending}
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

function InlineQtyEditor({ currentQty, onSave, isPending }: { currentQty: number; onSave: (qty: number) => void; isPending: boolean }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(currentQty));

  if (!editing) {
    return (
      <button onClick={() => { setValue(String(currentQty)); setEditing(true); }} className="text-[10px] uppercase tracking-widest border border-border px-2 py-0.5 hover:bg-secondary transition-colors" data-testid="button-edit-qty">
        Edit
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1">
      <input
        type="number"
        min="0"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="w-14 border border-border bg-background px-2 py-0.5 text-xs focus:outline-none"
        autoFocus
      />
      <button
        onClick={() => { onSave(Number(value)); setEditing(false); }}
        disabled={isPending}
        className="text-xs bg-foreground text-background px-2 py-0.5 hover:opacity-90 disabled:opacity-50"
      >
        {isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : "Save"}
      </button>
      <button onClick={() => setEditing(false)} className="text-xs border border-border px-2 py-0.5 hover:bg-secondary">
        ✕
      </button>
    </div>
  );
}
