import { Link } from "wouter";
import { useProducts } from "@/hooks/use-products";
import { ProductCard, ProductCardSkeleton } from "@/components/product/ProductCard";
import { ArrowRight, Sparkles, IndianRupee, RotateCcw, ShieldCheck } from "lucide-react";
import type { Product } from "@shared/schema";

type Shortcut = {
  label: string;
  href: string;
  matches: (p: Product) => boolean;
  tint: string;
  initial: string;
};

// Each circle shows the newest product of its kind, so it stays current without code changes.
const SHORTCUTS: Shortcut[] = [
  { label: "Hoodies", href: "/category/Ladies?sub=Sweatshirts", matches: (p) => p.subcategory === "Sweatshirts", tint: "bg-[#e9e6e1]", initial: "H" },
  { label: "Cord Sets", href: "/category/Ladies?sub=Cord+Sets", matches: (p) => p.subcategory === "Cord Sets", tint: "bg-[#f7e3e1]", initial: "C" },
  { label: "Ladies", href: "/category/Ladies", matches: (p) => p.category === "Ladies", tint: "bg-[#f6ead9]", initial: "L" },
  { label: "Mens", href: "/category/Mens", matches: (p) => p.category === "Mens", tint: "bg-[#e7ecef]", initial: "M" },
  { label: "Kids", href: "/category/Kids", matches: (p) => p.category === "Kids", tint: "bg-[#f6ead9]", initial: "K" },
  { label: "Accessories", href: "/category/Accessories", matches: (p) => p.category === "Accessories", tint: "bg-[#ece7f3]", initial: "A" },
  { label: "Footwear", href: "/category/Footwear", matches: (p) => p.category === "Footwear", tint: "bg-[#e7ecef]", initial: "F" },
  { label: "Cosmetics", href: "/category/Cosmetics", matches: (p) => p.category === "Cosmetics", tint: "bg-[#f7e3e1]", initial: "C" },
];

const rupees = (price: string | number) => `₹${Number(price).toLocaleString("en-IN")}`;
const productHref = (p: Product) => `/product/${p.id}`;

const PROMISES = [
  { icon: Sparkles, title: "New drops every week", text: "Fresh styles land every week, so there's always something new." },
  { icon: IndianRupee, title: "Honest prices", text: "Trend-right fashion without the big-brand mark-up." },
  { icon: RotateCcw, title: "10-day returns, 30-day exchange", text: "Free doorstep pickup if something doesn't work out." },
  { icon: ShieldCheck, title: "Secure checkout", text: "Pay safely by UPI, card, net banking or wallet." },
];

function SectionHeader({ eyebrow, title, href, linkLabel = "View all" }: { eyebrow: string; title: string; href?: string; linkLabel?: string }) {
  return (
    <div className="flex items-end justify-between gap-4 mb-8 md:mb-10">
      <div>
        <span className="text-[10px] md:text-xs uppercase tracking-[0.3em] font-semibold text-brand block mb-2">{eyebrow}</span>
        <h2 className="font-editorial text-3xl md:text-5xl font-semibold tracking-tight leading-none">{title}</h2>
      </div>
      {href && (
        <Link href={href} className="text-xs uppercase tracking-widest font-semibold flex items-center gap-2 hover:gap-3 transition-all shrink-0 border-b border-foreground pb-1">
          {linkLabel} <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      )}
    </div>
  );
}

// The hero shows four different kinds of product rather than four of the same.
// For each slot it takes the newest matching product. Where several are equally
// new (a batch upload), it uses the pinned pick, else one whose colour isn't
// already shown, so the four photos look different from each other.
const isBlazer = (p: Product) => p.subcategory === "Jackets" && /blazer/i.test(p.name);
const HERO_SLOTS: { slot: string; matches: (p: Product) => boolean; pinnedId?: number }[] = [
  { slot: "Tops", matches: (p) => p.subcategory === "Tops", pinnedId: 1099 }, // navy collar blouse
  { slot: "Jackets", matches: (p) => p.subcategory === "Jackets" && !isBlazer(p), pinnedId: 1101 }, // burgundy faux fur
  { slot: "Blazers", matches: isBlazer, pinnedId: 1088 }, // white leaf blazer
  { slot: "Cord Sets", matches: (p) => p.subcategory === "Cord Sets", pinnedId: 1106 }, // mustard vest suit
];

const colourOf = (p: Product) => (p.name.split(" - ")[1] ?? "").trim().toLowerCase();

function pickHeroProducts(newestFirst: Product[]): { slot: string; product: Product }[] {
  const picks: { slot: string; product: Product }[] = [];
  const used = new Set<number>();
  const colours = new Set<string>();
  for (const s of HERO_SLOTS) {
    const candidates = newestFirst.filter((p) => s.matches(p) && !used.has(p.id));
    if (!candidates.length) continue;
    const newestTime = new Date(candidates[0].createdAt).getTime();
    const batch = candidates.filter((p) => new Date(p.createdAt).getTime() === newestTime);
    const product =
      batch.find((p) => p.id === s.pinnedId) ??
      batch.find((p) => !colours.has(colourOf(p))) ??
      batch[0];
    picks.push({ slot: s.slot, product });
    used.add(product.id);
    colours.add(colourOf(product));
  }
  // Fill any empty slot with other new products so the row always has four.
  for (const p of newestFirst) {
    if (picks.length >= 4) break;
    if (used.has(p.id)) continue;
    picks.push({ slot: p.subcategory || p.category, product: p });
    used.add(p.id);
  }
  return picks;
}

export default function Home() {
  const { data: products, isLoading } = useProducts();

  // Newest first, so whatever is added in the admin leads the homepage.
  const newest = [...(products ?? [])]
    .filter((p) => p.imageUrl)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || b.id - a.id);
  const heroPicks = pickHeroProducts(newest);
  const justIn = newest.slice(0, 8);
  // No sales ranking is stored yet, so show the next 8 styles after "Just In".
  const rest = newest.slice(8, 16);
  // Keep full rows of 4 on desktop so the grid never ends half-empty.
  const moreStyles = rest.length >= 4 ? rest.slice(0, rest.length - (rest.length % 4)) : rest;

  return (
    <div className="min-h-screen bg-background">
      {/* Hero: brand row, then four different kinds of product */}
      <section className="relative pt-[76px] md:pt-[114px] bg-cream" data-testid="section-hero">
        <div className="container mx-auto px-4 md:px-6 pt-6 md:pt-10 pb-6 md:pb-8 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5 lg:gap-10">
          <div>
            <span className="text-[10px] md:text-xs uppercase tracking-[0.35em] font-semibold text-brand block mb-3 md:mb-4">New season · Just dropped</span>
            <h1 className="font-display font-bold tracking-tighter leading-[0.85] text-[3.75rem] md:text-[5rem] lg:text-[5.5rem]" data-testid="text-hero-brand">
              BESTA
            </h1>
          </div>
          <p className="font-editorial text-[1.6rem] md:text-3xl lg:text-[2.1rem] font-semibold leading-[1.1] tracking-tight lg:pb-1">
            Fashion that moves fast.
            <span className="block italic font-medium text-foreground/70">Prices that stay honest.</span>
          </p>
          <div className="flex gap-2 md:gap-3 lg:pb-2">
            <Link href="/category/Ladies" data-testid="button-hero-women" className="flex-1 lg:flex-none inline-flex items-center justify-center gap-2 bg-foreground text-background px-6 md:px-8 py-3.5 md:py-4 text-xs uppercase tracking-widest font-semibold hover:bg-brand transition-colors">
              Shop Women <ArrowRight className="w-4 h-4" />
            </Link>
            <Link href="/category/Mens" data-testid="button-hero-men" className="flex-1 lg:flex-none inline-flex items-center justify-center border border-foreground px-6 md:px-8 py-3.5 md:py-4 text-xs uppercase tracking-widest font-semibold hover:bg-foreground hover:text-background transition-colors">
              Shop Men
            </Link>
          </div>
        </div>

        <div className="container mx-auto px-4 md:px-6 pb-8 md:pb-12">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 md:gap-3">
            {isLoading
              ? Array.from({ length: 4 }).map((_, i) => <div key={i} className="aspect-[3/4] bg-secondary animate-pulse" />)
              : heroPicks.map(({ slot, product }, i) => (
                  <Link
                    key={product.id}
                    href={productHref(product)}
                    data-testid={`hero-pick-${slot.toLowerCase().replace(/\s+/g, "-")}`}
                    className="group relative aspect-[3/4] overflow-hidden bg-secondary"
                  >
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      width={600} height={800}
                      fetchPriority={i < 2 ? "high" : undefined}
                      className="absolute inset-0 w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-700"
                    />
                    <span className="absolute left-2 bottom-2 md:left-4 md:bottom-4 bg-background/95 px-2.5 md:px-4 py-1.5 md:py-2.5 inline-flex items-center gap-2 text-[10px] md:text-xs font-semibold uppercase tracking-widest">
                      {slot}
                      <span className="text-brand text-base md:text-xl font-bold tracking-tight">{rupees(product.price)}</span>
                    </span>
                  </Link>
                ))}
          </div>
        </div>
      </section>
      {/* Category shortcuts */}
      <section className="container mx-auto px-4 md:px-6 pt-10 md:pt-16" data-testid="section-shortcuts">
        <div className="flex md:justify-center gap-4 md:gap-8 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 pb-2">
          {SHORTCUTS.map((s) => {
            const image = newest.find(s.matches)?.imageUrl;
            return (
            <Link key={s.label} href={s.href} className="group flex flex-col items-center gap-3 shrink-0 w-[76px] md:w-[104px]">
              <span className={`relative w-[76px] h-[76px] md:w-[104px] md:h-[104px] rounded-full overflow-hidden ring-1 ring-border group-hover:ring-2 group-hover:ring-brand transition-all ${s.tint}`}>
                {image ? (
                  <img src={image} alt="" className="w-full h-full object-cover object-top group-hover:scale-110 transition-transform duration-500" loading="lazy" />
                ) : (
                  <span className="absolute inset-0 flex items-center justify-center font-editorial text-3xl md:text-4xl italic text-foreground/70">{s.initial}</span>
                )}
              </span>
              <span className="text-[11px] md:text-xs uppercase tracking-widest font-semibold text-center">{s.label}</span>
            </Link>
            );
          })}
        </div>
      </section>

      {/* Just in */}
      <section className="py-16 md:py-24 container mx-auto px-4 md:px-6" data-testid="section-just-in">
        <SectionHeader eyebrow="Fresh this week" title="Just In" href="/category/Ladies" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-x-3 gap-y-10 md:gap-x-6">
          {isLoading
            ? Array.from({ length: 8 }).map((_, i) => <ProductCardSkeleton key={i} />)
            : justIn.map((product) => <ProductCard key={product.id} product={product} />)}
        </div>
      </section>

      {/* Winter edit banner */}
      <section className="pb-16 md:pb-24 container mx-auto px-4 md:px-6" data-testid="section-winter-edit">
        <Link href="/category/Ladies?sub=Sweatshirts" className="group grid md:grid-cols-2 bg-brand-soft overflow-hidden">
          <div className="flex flex-col justify-center p-8 md:p-14 lg:p-20 order-2 md:order-1">
            <span className="text-[10px] md:text-xs uppercase tracking-[0.3em] font-semibold text-brand mb-4">The Winter Edit</span>
            <h2 className="font-editorial text-4xl md:text-6xl font-semibold leading-[1.02] mb-4">
              Soft hoodies,<span className="block italic font-medium">warm colours.</span>
            </h2>
            <p className="text-muted-foreground md:text-lg mb-8 max-w-sm">Terry and fleece hoodies in relaxed, oversized and cropped fits. All at ₹599.</p>
            <span className="inline-flex items-center gap-2 bg-foreground text-background px-7 py-3.5 text-xs uppercase tracking-widest font-semibold w-fit group-hover:bg-brand transition-colors">
              Shop hoodies <ArrowRight className="w-4 h-4" />
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1 order-1 md:order-2 bg-[#ece8e2]">
            {[
              "/products/winter/oversized-terry-hoodie-sage-green.jpg",
              "/products/winter/cropped-zip-fleece-hoodie-olive.jpg",
              "/products/winter/regular-fleece-hoodie-light-purple.jpg",
            ].map((src) => (
              <div key={src} className="relative aspect-[3/5] md:aspect-auto md:min-h-[460px] overflow-hidden">
                <img src={src} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-700" />
              </div>
            ))}
          </div>
        </Link>
      </section>

      {/* More styles (not ranked by sales, so not called best sellers) */}
      {(isLoading || moreStyles.length > 0) && (
        <section className="pb-16 md:pb-24 container mx-auto px-4 md:px-6" data-testid="section-more-styles">
          <SectionHeader eyebrow="From the collection" title="More to Love" href="/category/Ladies" />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-3 gap-y-10 md:gap-x-6">
            {isLoading
              ? Array.from({ length: 4 }).map((_, i) => <ProductCardSkeleton key={i} />)
              : moreStyles.map((product) => <ProductCard key={product.id} product={product} />)}
          </div>
        </section>
      )}

      {/* Brand promises */}
      <section className="border-y border-border bg-cream" data-testid="section-promises">
        <div className="container mx-auto px-4 md:px-6 py-12 md:py-16 grid grid-cols-2 lg:grid-cols-4 gap-8 md:gap-10">
          {PROMISES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex flex-col items-start gap-3">
              <span className="w-11 h-11 rounded-full bg-brand/10 text-brand flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </span>
              <h3 className="font-semibold text-sm uppercase tracking-widest">{title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{text}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
