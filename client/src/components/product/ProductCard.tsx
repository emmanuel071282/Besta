import { useState } from "react";
import { useLocation } from "wouter";
import type { Product } from "@shared/schema";
import { useCart } from "@/hooks/use-cart";
import { useWishlist } from "@/hooks/use-wishlist";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { ShoppingBag, Heart, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ColorSwatches } from "./ColorSwatches";

interface ProductCardProps {
  product: Product;
}

const BADGE_STYLES: Record<string, string> = {
  "New In": "bg-background text-foreground",
  "Bestseller": "bg-brand text-brand-foreground",
  "Selling Fast": "bg-foreground text-background",
};

export function ProductCard({ product }: ProductCardProps) {
  const [, navigate] = useLocation();
  const { addItem } = useCart();
  const { toggleItem, isInWishlist } = useWishlist();
  const { toast } = useToast();
  const [sizePickerOpen, setSizePickerOpen] = useState(false);
  const [selectedSize, setSelectedSize] = useState<string>("");
  const colors = product.colors ?? [];
  const [activeColor, setActiveColor] = useState(0);
  const displayImage = colors[activeColor]?.imageUrl || product.imageUrl;

  const active = isInWishlist(product.id);
  const sizes = (product.sizes ?? []).filter(Boolean);
  const needsSize = sizes.length > 0 && !(sizes.length === 1 && sizes[0] === "Free Size");

  const handleCardClick = () => navigate(`/product/${product.id}`);

  const openQuickShop = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!needsSize) {
      addItem(product, 1, sizes[0] ?? "");
      toast({ title: "Added to bag", description: product.name });
      return;
    }
    setSizePickerOpen(true);
  };

  const confirmAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!selectedSize) return;
    addItem(product, 1, selectedSize);
    toast({ title: "Added to bag", description: `${product.name} · ${selectedSize}` });
    setSizePickerOpen(false);
    setSelectedSize("");
  };

  const badgeClass = product.badge ? BADGE_STYLES[product.badge] ?? "bg-foreground text-background" : "";

  return (
    <div
      data-testid={`card-product-${product.id}`}
      className="group block w-full cursor-pointer outline-none"
      onClick={handleCardClick}
      role="link"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter") handleCardClick(); }}
    >
      <div className="relative aspect-[3/4] overflow-hidden bg-secondary mb-3">
        <img
          src={displayImage}
          alt={product.name}
          width={400} height={533}
          className="object-cover w-full h-full img-hover-zoom"
          loading="lazy"
          decoding="async"
        />

        {product.badge && (
          <span
            data-testid={`badge-product-${product.id}`}
            className={cn(
              "absolute top-3 left-3 z-10 px-2.5 py-1 text-[9px] md:text-[10px] uppercase tracking-widest font-bold shadow-sm",
              badgeClass
            )}
          >
            {product.badge}
          </span>
        )}

        <button
          data-testid={`button-wishlist-${product.id}`}
          onClick={(e) => { e.stopPropagation(); toggleItem(product); }}
          aria-label={active ? "Remove from wishlist" : "Add to wishlist"}
          aria-pressed={active}
          className="absolute top-2.5 right-2.5 p-2 bg-white/90 backdrop-blur-sm rounded-full md:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity z-10 hover:bg-white shadow-sm"
        >
          <Heart className={cn("w-4 h-4 transition-colors", active ? "fill-red-500 stroke-red-500" : "stroke-foreground")} />
        </button>

        {/* Quick-shop CTA */}
        {!sizePickerOpen && (
          <div className="absolute inset-x-0 bottom-0 p-3 opacity-0 translate-y-4 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-all duration-300">
            <Button
              data-testid={`button-quickshop-${product.id}`}
              onClick={openQuickShop}
              className="w-full bg-white hover:bg-white text-black border border-transparent shadow-lg backdrop-blur-sm rounded-none font-semibold text-xs uppercase tracking-widest h-10"
            >
              <ShoppingBag className="w-4 h-4 mr-2" />
              Add to Bag
            </Button>
          </div>
        )}

        {/* Size picker overlay */}
        {sizePickerOpen && (
          <div
            data-testid={`size-picker-${product.id}`}
            className="absolute inset-x-0 bottom-0 bg-white text-black p-4 shadow-lg z-20"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-[10px] uppercase tracking-widest font-bold">Select Size</span>
              <button
                onClick={(e) => { e.stopPropagation(); setSizePickerOpen(false); setSelectedSize(""); }}
                aria-label="Close size picker"
                data-testid={`button-close-size-picker-${product.id}`}
                className="p-1 -mr-1 hover:opacity-70"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {sizes.map((s) => (
                <button
                  key={s}
                  data-testid={`button-size-${product.id}-${s.toLowerCase().replace(/\s+/g, "-")}`}
                  onClick={(e) => { e.stopPropagation(); setSelectedSize(s); }}
                  className={cn(
                    "px-2.5 py-1 text-[11px] uppercase tracking-wider font-semibold border transition-colors",
                    selectedSize === s
                      ? "bg-black text-white border-black"
                      : "bg-white text-black border-gray-300 hover:border-black"
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
            <Button
              onClick={confirmAdd}
              disabled={!selectedSize}
              data-testid={`button-confirm-add-${product.id}`}
              className="w-full bg-black hover:bg-black/90 text-white rounded-none font-semibold text-xs uppercase tracking-widest h-9 disabled:opacity-40"
            >
              Add to Bag
            </Button>
          </div>
        )}
      </div>

      <div className="space-y-1">
        <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground font-semibold">
          {product.subcategory || product.category}
        </p>
        <h3 className="font-medium text-sm text-foreground leading-snug line-clamp-1 group-hover:underline underline-offset-4">{product.name}</h3>
        <span data-testid={`text-price-${product.id}`} className="block font-bold text-base md:text-lg tracking-tight pt-0.5">₹{Number(product.price).toLocaleString('en-IN')}</span>
        {colors.length > 0 && (
          <div className="pt-1.5" onClick={(e) => e.stopPropagation()}>
            <ColorSwatches
              colors={colors}
              activeIdx={activeColor}
              onSelect={setActiveColor}
              testIdPrefix={`card-swatch-${product.id}`}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="w-full animate-pulse">
      <div className="aspect-[3/4] bg-secondary mb-4" />
      <div className="space-y-2">
        <div className="h-4 bg-secondary w-3/4" />
        <div className="h-3 bg-secondary w-1/4" />
      </div>
    </div>
  );
}
