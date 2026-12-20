import { useState, useMemo } from "react";
import { useProducts } from "@/hooks/use-products";
import { ProductCard, ProductCardSkeleton } from "@/components/product/ProductCard";
import { cn } from "@/lib/utils";

type TabId = "all" | "men" | "women";

const TABS: { id: TabId; label: string }[] = [
  { id: "all", label: "All" },
  { id: "women", label: "Women" },
  { id: "men", label: "Men" },
];

export function MostLovedTabs() {
  const { data: products, isLoading } = useProducts();
  const [active, setActive] = useState<TabId>("all");

  const filtered = useMemo(() => {
    if (!products) return [];
    const cat = active === "men" ? "Mens" : active === "women" ? "Ladies" : null;
    const pool = cat ? products.filter((p) => p.category === cat) : products;
    // Prefer products with a badge — those are the "most loved"
    const withBadge = pool.filter((p) => p.badge);
    const ordered = withBadge.length >= 4 ? withBadge : pool;
    return ordered.slice(0, 8);
  }, [products, active]);

  return (
    <section
      data-testid="section-most-loved"
      className="pb-24 container mx-auto px-4 md:px-6"
    >
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5 mb-10 md:mb-12 border-b border-border pb-6">
        <div>
          <span className="text-[10px] md:text-xs uppercase tracking-[0.3em] font-semibold text-muted-foreground block mb-2">
            Customer Favourites
          </span>
          <h2
            data-testid="text-most-loved-title"
            className="text-3xl md:text-4xl font-display font-bold tracking-tight"
          >
            Most Loved Styles
          </h2>
        </div>
        <div className="flex items-center gap-1 self-start md:self-end" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={active === t.id}
              data-testid={`tab-most-loved-${t.id}`}
              onClick={() => setActive(t.id)}
              className={cn(
                "px-4 py-2 text-xs uppercase tracking-widest font-semibold border transition-colors",
                active === t.id
                  ? "bg-foreground text-background border-foreground"
                  : "bg-transparent text-muted-foreground border-border hover:text-foreground"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-10 md:gap-x-6">
        {isLoading
          ? Array.from({ length: 8 }).map((_, i) => <ProductCardSkeleton key={i} />)
          : filtered.map((p) => <ProductCard key={p.id} product={p} />)}
      </div>
    </section>
  );
}
