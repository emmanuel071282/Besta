import { Link } from "wouter";
import { useProducts } from "@/hooks/use-products";
import { ProductCard, ProductCardSkeleton } from "@/components/product/ProductCard";
import { ArrowRight, Sparkles, IndianRupee, RotateCcw, ShieldCheck } from "lucide-react";

type Shortcut = { label: string; href: string; image?: string; tint?: string; initial?: string };

const SHORTCUTS: Shortcut[] = [
  { label: "Cord Sets", href: "/category/Ladies?sub=Cord+Sets", image: "/products/cordset-01-red-embroidered.jpeg" },
  { label: "Hoodies", href: "/category/Ladies?sub=Sweatshirts", image: "/products/winter/relaxed-terry-hoodie-sage-green.jpg" },
  { label: "Jewellery", href: "/category/Accessories?sub=Jewellery", image: "/products/jewel-04-teardrop.jpg" },
  { label: "Ladies", href: "/category/Ladies", image: "/products/cordset-06-pink-floral.jpeg" },
  { label: "Mens", href: "/category/Mens", tint: "bg-[#e7ecef]", initial: "M" },
  { label: "Kids", href: "/category/Kids", tint: "bg-[#f6ead9]", initial: "K" },
  { label: "Footwear", href: "/category/Footwear", tint: "bg-[#ece7f3]", initial: "F" },
  { label: "Cosmetics", href: "/category/Cosmetics", tint: "bg-[#f7e3e1]", initial: "C" },
];

const PROMISES = [
  { icon: Sparkles, title: "New drops every week", text: "Fresh styles land every week, so there's always something new." },
  { icon: IndianRupee, title: "Honest prices", text: "Trend-right fashion without the big-brand mark-up." },
  { icon: RotateCcw, title: "15-day easy returns", text: "Free doorstep pickup if something doesn't work out." },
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

  const justIn = products?.slice(0, 8) ?? [];
  // No sales ranking is stored yet, so show the next 8 styles after "Just In".
  const rest = products?.slice(8, 16) ?? [];
  // Keep full rows of 4 on desktop so the grid never ends half-empty.
  const bestSellers = rest.length >= 4 ? rest.slice(0, rest.length - (rest.length % 4)) : rest;

  return (
    <div className="min-h-screen bg-background">
      {/* Hero */}
      <section className="relative pt-[76px] md:pt-[88px] bg-cream" data-testid="section-hero">
        <div className="grid md:grid-cols-12 md:min-h-[calc(100vh-88px-var(--besta-strip-h))] md:max-h-[860px]">
          {/* Copy (desktop) */}
          <div className="hidden md:flex md:col-span-5 flex-col justify-center px-10 lg:px-16 xl:px-24 py-16">
            <span className="text-xs uppercase tracking-[0.35em] font-semibold text-brand mb-6">New season · Just dropped</span>
            <h1 className="font-editorial text-5xl lg:text-6xl xl:text-7xl font-semibold leading-[1.02] tracking-tight mb-6">
              Fashion that moves fast.
              <span className="block italic font-medium text-foreground/70">Prices that stay honest.</span>
            </h1>
            <p className="text-base lg:text-lg text-muted-foreground max-w-md mb-10">
              Festive cord sets, statement jewellery and cosy winter hoodies, with new styles every week.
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

          {/* Images */}
          <div className="md:col-span-7 relative grid grid-cols-5 gap-1 md:gap-2 md:py-2 md:pr-2">
            <Link href="/category/Ladies?sub=Cord+Sets" className="relative col-span-5 md:col-span-3 aspect-[4/5] md:aspect-auto overflow-hidden group">
              <img
                src="/products/cordset-07-mustard-anarkali.jpeg"
                alt="Mustard embroidered anarkali cord set"
                width={800} height={1067}
                fetchPriority="high"
                className="absolute inset-0 w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-700"
              />
              <span className="hidden md:inline-flex absolute left-5 bottom-5 bg-background/95 px-5 py-3 text-xs font-semibold uppercase tracking-widest items-center gap-3">
                Cord sets from <span className="text-brand text-2xl font-bold tracking-tight normal-case">₹899</span>
              </span>
              {/* Mobile overlay copy */}
              <div className="md:hidden absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
              <div className="md:hidden absolute inset-x-0 bottom-0 p-6 text-white">
                <span className="text-[10px] uppercase tracking-[0.35em] font-semibold text-white/85 block mb-3">New season · Just dropped</span>
                <span className="inline-flex items-center gap-2 bg-white text-black px-3 py-1.5 mb-4 text-[11px] font-semibold uppercase tracking-widest">
                  Cord sets from <span className="text-brand text-lg font-bold tracking-tight">₹899</span>
                </span>
                <h1 className="font-editorial text-[2.6rem] leading-[1.02] font-semibold mb-3">
                  Fashion that moves fast.
                  <span className="block italic font-medium text-white/80">Prices that stay honest.</span>
                </h1>
              </div>
            </Link>
            <div className="hidden md:grid col-span-2 grid-rows-2 gap-2">
              <Link href="/category/Accessories?sub=Jewellery" className="relative overflow-hidden group">
                <img
                  src="/products/jewel-02-square-stud-model.jpg"
                  alt="Gold square stud earrings"
                  className="absolute inset-0 w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
                />
                <span className="absolute left-4 bottom-4 bg-background/95 px-4 py-2.5 text-xs font-semibold uppercase tracking-widest inline-flex items-center gap-2">
                  Jewellery <span className="text-brand text-xl font-bold tracking-tight">₹299</span>
                </span>
              </Link>
              <Link href="/category/Ladies?sub=Sweatshirts" className="relative overflow-hidden group bg-[#e9e6e1]">
                <img
                  src="/products/winter/cropped-zip-fleece-hoodie-wine.jpg"
                  alt="Wine cropped zip-up fleece hoodie"
                  className="absolute inset-0 w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-700"
                />
                <span className="absolute left-4 bottom-4 bg-background/95 px-4 py-2.5 text-xs font-semibold uppercase tracking-widest inline-flex items-center gap-2">
                  Hoodies <span className="text-brand text-xl font-bold tracking-tight">₹599</span>
                </span>
              </Link>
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
          {SHORTCUTS.map((s) => (
            <Link key={s.label} href={s.href} className="group flex flex-col items-center gap-3 shrink-0 w-[76px] md:w-[104px]">
              <span className={`relative w-[76px] h-[76px] md:w-[104px] md:h-[104px] rounded-full overflow-hidden ring-1 ring-border group-hover:ring-2 group-hover:ring-brand transition-all ${s.tint ?? "bg-secondary"}`}>
                {s.image ? (
                  <img src={s.image} alt="" className="w-full h-full object-cover object-top group-hover:scale-110 transition-transform duration-500" loading="lazy" />
                ) : (
                  <span className="absolute inset-0 flex items-center justify-center font-editorial text-3xl md:text-4xl italic text-foreground/70">{s.initial}</span>
                )}
              </span>
              <span className="text-[11px] md:text-xs uppercase tracking-widest font-semibold text-center">{s.label}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* New launches */}
      <section className="py-16 md:py-24 container mx-auto px-4 md:px-6" data-testid="section-new-launches">
        <SectionHeader eyebrow="Just dropped" title="New Launches" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
          {[
            {
              href: "/category/Ladies?sub=Cord+Sets",
              img: "/products/cordset-08-rust-anarkali.jpeg",
              pos: "object-top",
              tag: "New drop · Ladies",
              title: "Indian Cord Sets",
              text: "Festive embroidered kurta sets, starting at ₹899.",
              testId: "link-launch-cord-sets",
            },
            {
              href: "/category/Accessories?sub=Jewellery",
              img: "/products/jewel-05-teardrop-model.jpg",
              pos: "object-center",
              tag: "New drop · Accessories",
              title: "Gold Statement Jewellery",
              text: "Hammered studs, hoops and teardrops, only ₹299.",
              testId: "link-launch-jewellery",
            },
          ].map((t) => (
            <Link key={t.title} href={t.href} data-testid={t.testId} className="group relative block aspect-[4/5] overflow-hidden bg-secondary">
              <img src={t.img} alt={t.title} loading="lazy" className={`absolute inset-0 w-full h-full object-cover ${t.pos} group-hover:scale-105 transition-transform duration-700`} />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
              <div className="absolute bottom-0 inset-x-0 p-6 md:p-10 text-white">
                <span className="text-[10px] md:text-xs uppercase tracking-[0.3em] font-semibold text-white/85 block mb-3">{t.tag}</span>
                <h3 className="font-editorial text-3xl md:text-5xl font-semibold leading-[1.02] mb-3">{t.title}</h3>
                <p className="text-white/90 text-sm md:text-base mb-5 md:mb-6 max-w-md">{t.text}</p>
                <span className="inline-flex items-center gap-2 bg-white text-black px-6 py-3 text-xs uppercase tracking-widest font-semibold group-hover:bg-brand group-hover:text-white transition-colors">
                  Shop now <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Just in */}
      <section className="pb-16 md:pb-24 container mx-auto px-4 md:px-6" data-testid="section-just-in">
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

      {/* Best sellers */}
      {(isLoading || bestSellers.length > 0) && (
        <section className="pb-16 md:pb-24 container mx-auto px-4 md:px-6" data-testid="section-best-sellers">
          <SectionHeader eyebrow="Customer favourites" title="Best Sellers" href="/category/Ladies" />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-3 gap-y-10 md:gap-x-6">
            {isLoading
              ? Array.from({ length: 4 }).map((_, i) => <ProductCardSkeleton key={i} />)
              : bestSellers.map((product) => <ProductCard key={product.id} product={product} />)}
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
