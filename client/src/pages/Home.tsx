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

export default function Home() {
  const { data: products, isLoading } = useProducts();

  // Newest first, so whatever is added in the admin leads the homepage.
  const newest = [...(products ?? [])]
    .filter((p) => p.imageUrl)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || b.id - a.id);
  const [lead, second, third] = newest;
  const justIn = newest.slice(0, 8);
  // No sales ranking is stored yet, so show the next 8 styles after "Just In".
  const rest = newest.slice(8, 16);
  // Keep full rows of 4 on desktop so the grid never ends half-empty.
  const moreStyles = rest.length >= 4 ? rest.slice(0, rest.length - (rest.length % 4)) : rest;

  return (
    <div className="min-h-screen bg-background">
      {/* Hero */}
      <section className="relative pt-[76px] md:pt-[114px] bg-cream" data-testid="section-hero">
        <div className="grid md:grid-cols-12 md:min-h-[calc(100vh-114px-var(--besta-strip-h))] md:max-h-[860px]">
          {/* Copy (desktop) */}
          <div className="hidden md:flex md:col-span-5 flex-col justify-center px-10 lg:px-16 xl:px-24 py-16">
            <span className="text-xs uppercase tracking-[0.35em] font-semibold text-brand mb-6">New season · Just dropped</span>
            <h1 className="font-display font-bold tracking-tighter leading-[0.85] text-[5rem] lg:text-[6.25rem] xl:text-[7.25rem] mb-5" data-testid="text-hero-brand">
              BESTA
            </h1>
            <p className="font-editorial text-3xl lg:text-4xl font-semibold leading-[1.1] tracking-tight mb-6">
              Fashion that moves fast.
              <span className="block italic font-medium text-foreground/70">Prices that stay honest.</span>
            </p>
            <p className="text-base lg:text-lg text-muted-foreground max-w-md mb-10">
              Fresh styles land every week at prices that make sense. Here is what just arrived.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/category/Ladies" data-testid="button-hero-women" className="inline-flex items-center gap-2 bg-foreground text-background px-8 py-4 text-xs uppercase tracking-widest font-semibold hover:bg-brand transition-colors">
                Shop Women <ArrowRight className="w-4 h-4" />
              </Link>
              <Link href="/category/Mens" data-testid="button-hero-men" className="inline-flex items-center gap-2 border border-foreground px-8 py-4 text-xs uppercase tracking-widest font-semibold hover:bg-foreground hover:text-background transition-colors">
                Shop Men
              </Link>
            </div>
          </div>

          {/* Images: the three newest products */}
          <div className="md:col-span-7 relative grid grid-cols-5 gap-1 md:gap-2 md:py-2 md:pr-2">
            <Link href={lead ? productHref(lead) : "/category/Ladies"} className="relative col-span-5 md:col-span-3 aspect-[4/5] md:aspect-auto overflow-hidden group bg-secondary">
              {lead && (
                <img
                  src={lead.imageUrl}
                  alt={lead.name}
                  width={800} height={1067}
                  fetchPriority="high"
                  className="absolute inset-0 w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-700"
                />
              )}
              {lead && (
                <span className="hidden md:inline-flex absolute left-5 bottom-5 bg-background/95 px-5 py-3 text-xs font-semibold uppercase tracking-widest items-center gap-3 max-w-[85%]">
                  <span className="truncate">{lead.subcategory || lead.category}</span>
                  <span className="text-brand text-2xl font-bold tracking-tight normal-case">{rupees(lead.price)}</span>
                </span>
              )}
              {/* Mobile overlay copy */}
              <div className="md:hidden absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
              <div className="md:hidden absolute inset-x-0 bottom-0 p-6 text-white">
                <span className="text-[10px] uppercase tracking-[0.35em] font-semibold text-white/85 block mb-3">New season · Just dropped</span>
                {lead && (
                  <span className="inline-flex items-center gap-2 bg-white text-black px-3 py-1.5 mb-4 text-[11px] font-semibold uppercase tracking-widest">
                    {lead.subcategory || lead.category} <span className="text-brand text-lg font-bold tracking-tight">{rupees(lead.price)}</span>
                  </span>
                )}
                <h1 className="font-display font-bold tracking-tighter leading-[0.85] text-[3.75rem] mb-3">BESTA</h1>
                <p className="font-editorial text-[1.6rem] leading-[1.1] font-semibold mb-1">
                  Fashion that moves fast.
                  <span className="block italic font-medium text-white/80">Prices that stay honest.</span>
                </p>
              </div>
            </Link>
            <div className="hidden md:grid col-span-2 grid-rows-2 gap-2">
              {[second, third].map((p, i) => (
                <Link key={p?.id ?? i} href={p ? productHref(p) : "/category/Ladies"} className="relative overflow-hidden group bg-secondary">
                  {p && (
                    <>
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        className="absolute inset-0 w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-700"
                      />
                      <span className="absolute left-4 bottom-4 bg-background/95 px-4 py-2.5 text-xs font-semibold uppercase tracking-widest inline-flex items-center gap-2 max-w-[85%]">
                        <span className="truncate">{p.subcategory || p.category}</span>
                        <span className="text-brand text-xl font-bold tracking-tight">{rupees(p.price)}</span>
                      </span>
                    </>
                  )}
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Mobile buttons */}
        <div className="md:hidden grid grid-cols-2 gap-2 p-4 bg-background">
          <Link href="/category/Ladies" className="flex items-center justify-center gap-2 bg-foreground text-background py-3.5 text-xs uppercase tracking-widest font-semibold">
            Shop Women <ArrowRight className="w-4 h-4" />
          </Link>
          <Link href="/category/Mens" className="flex items-center justify-center border border-foreground py-3.5 text-xs uppercase tracking-widest font-semibold">
            Shop Men
          </Link>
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
