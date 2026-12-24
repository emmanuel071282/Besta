import { productPhotoSrcSet } from "@/lib/product-photo";
import { useRoute } from "wouter";
import { useProduct, useProductsByCategory } from "@/hooks/use-products";
import { useCart } from "@/hooks/use-cart";
import { useWishlist } from "@/hooks/use-wishlist";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductCard } from "@/components/product/ProductCard";
import { ColorSwatches } from "@/components/product/ColorSwatches";
import { 
  Accordion, 
  AccordionContent, 
  AccordionItem, 
  AccordionTrigger 
} from "@/components/ui/accordion";
import { useEffect, useState } from "react";
import { Check, Heart, Ruler } from "lucide-react";
import { cn } from "@/lib/utils";
import { getSizesForProduct } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { PincodeChecker } from "@/components/PincodeChecker";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest } from "@/lib/queryClient";
import NotFound from "@/pages/not-found";
import { Link } from "wouter";

type SizeRec = {
  recommendedSize: string | null;
  confidence: "low" | "medium" | "high";
  reason: string;
  hasProfile: boolean;
};

export default function ProductPage() {
  const [, params] = useRoute("/product/:id");
  const id = params?.id ? parseInt(params.id, 10) : 0;
  
  const { data: product, isLoading, error } = useProduct(id);
  const { data: relatedProducts } = useProductsByCategory(product?.category || "");
  const { addItem } = useCart();
  const { toggleItem, isInWishlist } = useWishlist();
  const { toast } = useToast();
  
  const [isAdded, setIsAdded] = useState(false);
  const [selectedSize, setSelectedSize] = useState<string>("");
  const [activeColorIdx, setActiveColorIdx] = useState(0);
  const [activeImageIdx, setActiveImageIdx] = useState(0);

  const gallery = (() => {
    if (!product) return [] as string[];
    const colorImg = product.colors?.[activeColorIdx]?.imageUrl;
    const extras = ((product.images ?? []) as string[]).concat((product.productImages ?? []) as string[]);
    const seen = new Set<string>();
    return [colorImg, ...extras, product.imageUrl]
      .filter((u): u is string => !!u)
      .filter((u) => (seen.has(u) ? false : (seen.add(u), true)));
  })();

  useEffect(() => { setActiveImageIdx(0); }, [product?.id, activeColorIdx]);

  const { user } = useAuth();
  const { data: sizeRec } = useQuery<SizeRec>({
    queryKey: ["size-recommendation", user?.id, id],
    queryFn: async () => (await apiRequest("GET", `/api/products/${id}/size-recommendation`)).json(),
    enabled: !!user && !!id,
  });

  usePageMeta({
    title: product ? `${product.name} — BESTA` : "BESTA - Fashion Shopping",
    description: product?.description ?? undefined,
    ogImage: product?.imageUrl ?? undefined,
  });

  const availableSizes = product
    ? (product.sizes && product.sizes.length > 0
        ? product.sizes
        : getSizesForProduct(product.category, product.subcategory))
    : [];

  const isFreeSize = availableSizes.length === 1 && availableSizes[0] === "Free Size";

  const handleAddToCart = () => {
    if (!product) return;
    if (!isFreeSize && !selectedSize) {
      toast({ title: "Please select a size", variant: "destructive" });
      return;
    }
    addItem(product, 1, isFreeSize ? "Free Size" : selectedSize);
    setIsAdded(true);
    setTimeout(() => setIsAdded(false), 2000);
  };

  const isFavorited = product ? isInWishlist(product.id) : false;

  if (error) {
    return (
      <div className="min-h-screen bg-background pt-28 pb-20 flex items-center justify-center">
        <p className="text-destructive text-lg">Product not found.</p>
      </div>
    );
  }

  if (!isLoading && !product) return <NotFound title="Product not found" />;

  const filteredRelated = relatedProducts
    ?.filter(p => p.id !== product?.id)
    .slice(0, 4) || [];

  return (
    <div className="min-h-screen bg-background pt-28 pb-20">
      {product && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Product",
            name: product.name,
            description: product.description,
            image: new URL(product.imageUrl, window.location.origin).href,
            brand: { "@type": "Brand", name: "BESTA" },
            offers: { "@type": "Offer", priceCurrency: "INR", price: String(product.price), url: `${window.location.origin}/product/${product.id}` },
          }).replace(/</g, "\\u003c") }}
        />
      )}
      <div className="container mx-auto px-4 md:px-6">
        
        <div className="flex flex-col lg:flex-row gap-12 lg:gap-20 mb-24">
          
          <div className="w-full lg:w-3/5 flex flex-col gap-3">
            <div className="bg-secondary relative w-full aspect-[3/4] lg:max-w-[calc(85vh*0.75)] lg:mx-auto overflow-hidden">
              {isLoading ? (
                <Skeleton className="w-full h-full rounded-none" />
              ) : (
                <img
                  key={gallery[activeImageIdx]}
                  src={gallery[activeImageIdx] || product?.imageUrl}
                  srcSet={productPhotoSrcSet(gallery[activeImageIdx] || product?.imageUrl)}
                  sizes="(min-width: 1024px) min(64vh, 55vw), 100vw"
                  alt={product?.name}
                  width={800}
                  height={1067}
                  className="w-full h-full object-cover transition-opacity duration-300 animate-in fade-in"
                  data-testid="img-product-main"
                />
              )}
            </div>
            {!isLoading && gallery.length > 1 && (
              <div className="flex gap-2 overflow-x-auto" data-testid="gallery-thumbnails">
                {gallery.map((src, i) => (
                  <button
                    key={src}
                    onClick={() => setActiveImageIdx(i)}
                    data-testid={`thumb-${i}`}
                    aria-pressed={activeImageIdx === i}
                    className={cn(
                      "shrink-0 w-16 h-20 md:w-20 md:h-24 bg-secondary border-2 overflow-hidden transition-colors",
                      activeImageIdx === i ? "border-foreground" : "border-transparent hover:border-border",
                    )}
                  >
                    <img src={src} alt={`view ${i + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="w-full lg:w-2/5 flex flex-col justify-center">
            {isLoading ? (
              <div className="space-y-6">
                <Skeleton className="h-10 w-3/4" />
                <Skeleton className="h-6 w-1/4" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-14 w-full mt-8" />
              </div>
            ) : product ? (
              <>
                <div className="mb-2">
                  <span className="text-xs uppercase tracking-widest font-semibold text-muted-foreground">
                    {product.category}
                  </span>
                </div>
                
                <h1 className="text-3xl md:text-4xl font-display font-medium tracking-tight mb-4" data-testid="text-product-name">
                  {product.name}
                </h1>
                
                <p className="text-3xl font-bold tracking-tight" data-testid="text-product-price">
                  ₹{Number(product.price).toLocaleString('en-IN')}
                </p>
                <p className="text-xs text-muted-foreground mt-1 mb-8">Inclusive of all taxes</p>

                <p className="text-muted-foreground leading-relaxed mb-8">
                  {product.description}
                </p>

                {product.colors && product.colors.length > 0 && (
                  <div className="mb-8" data-testid="color-selector">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs uppercase tracking-widest font-semibold">Select Colour</span>
                      <span className="text-xs text-muted-foreground" data-testid="text-selected-color">
                        Selected: {product.colors[activeColorIdx]?.color}
                      </span>
                    </div>
                    <ColorSwatches
                      colors={product.colors}
                      activeIdx={activeColorIdx}
                      onSelect={setActiveColorIdx}
                      size="md"
                      testIdPrefix="detail-swatch"
                    />
                  </div>
                )}

                {!isFreeSize && availableSizes.length > 0 && (
                  <div className="mb-8">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs uppercase tracking-widest font-semibold">Select Size</span>
                      {selectedSize && (
                        <span className="text-xs text-muted-foreground">Selected: {selectedSize}</span>
                      )}
                    </div>

                    {sizeRec?.recommendedSize ? (
                      <div
                        className="mb-3 flex items-start gap-2 border border-foreground/20 bg-secondary px-3 py-2.5 text-xs"
                        data-testid="badge-size-recommendation"
                      >
                        <Ruler className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                        <div>
                          <div className="font-semibold uppercase tracking-widest">Suggested size: {sizeRec.recommendedSize}</div>
                          <div className="text-muted-foreground mt-0.5 leading-relaxed">
                            {sizeRec.reason}{" "}
                            <Link href="/account/size-profile" className="underline">Edit size profile</Link>
                          </div>
                        </div>
                      </div>
                    ) : !user || (sizeRec && !sizeRec.hasProfile) ? (
                      <div className="mb-3 text-xs text-muted-foreground">
                        <Link href={user ? "/account/size-profile" : "/login"} className="underline hover:no-underline" data-testid="link-size-profile">
                          {user ? "Set up your size profile" : "Sign in and set up your size profile"}
                        </Link>{" "}
                        to see your suggested size.
                      </div>
                    ) : null}

                    <div className="flex flex-wrap gap-2" data-testid="size-selector">
                      {availableSizes.map((size) => {
                        const isRec = sizeRec?.recommendedSize === size;
                        return (
                          <button
                            key={size}
                            onClick={() => setSelectedSize(size)}
                            data-testid={`button-size-${size.replace(/\s+/g, "-").toLowerCase()}`}
                            aria-pressed={selectedSize === size}
                            className={cn(
                              "relative min-w-[48px] px-3 py-2.5 text-sm font-medium border transition-colors text-center",
                              selectedSize === size
                                ? "border-foreground bg-foreground text-background"
                                : isRec
                                  ? "border-foreground hover:bg-foreground hover:text-background"
                                  : "border-border hover:border-foreground"
                            )}
                          >
                            {size}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <PincodeChecker productPrice={Number(product.price)} />

                <div className="flex gap-4 mb-12">
                  <Button 
                    onClick={handleAddToCart}
                    data-testid="button-add-to-bag"
                    className="flex-1 h-14 rounded-none text-sm uppercase tracking-widest font-bold relative overflow-hidden transition-all duration-300"
                    variant={isAdded ? "secondary" : "default"}
                  >
                    {isAdded ? (
                      <span className="flex items-center gap-2 text-green-800">
                        <Check className="w-5 h-5" /> Added to Bag
                      </span>
                    ) : (
                      "Add to Bag"
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    className="h-14 w-14 rounded-none border-border hover:bg-secondary transition-colors"
                    onClick={() => product && toggleItem(product)}
                    data-testid="button-toggle-wishlist"
                    aria-label={isFavorited ? "Remove from wishlist" : "Add to wishlist"}
                    aria-pressed={isFavorited}
                  >
                    <Heart className={cn("w-5 h-5 transition-colors", isFavorited ? "fill-red-500 stroke-red-500" : "stroke-foreground")} />
                  </Button>
                </div>

                <Accordion type="single" collapsible className="w-full border-t border-border">
                  <AccordionItem value="details" className="border-border">
                    <AccordionTrigger className="text-sm font-medium hover:no-underline uppercase tracking-wide">
                      Details & Fit
                    </AccordionTrigger>
                    <AccordionContent className="text-muted-foreground leading-relaxed">
                      {product.description}
                    </AccordionContent>
                  </AccordionItem>
                  <AccordionItem value="materials" className="border-border">
                    <AccordionTrigger className="text-sm font-medium hover:no-underline uppercase tracking-wide">
                      Materials & Care
                    </AccordionTrigger>
                    <AccordionContent className="text-muted-foreground leading-relaxed">
                      Please follow the care label on the garment.
                    </AccordionContent>
                  </AccordionItem>
                  <AccordionItem value="shipping" className="border-border">
                    <AccordionTrigger className="text-sm font-medium hover:no-underline uppercase tracking-wide">
                      Shipping & Returns
                    </AccordionTrigger>
                    <AccordionContent className="text-muted-foreground leading-relaxed">
                      Free standard shipping on orders over ₹1500. Return within 10 days or exchange within 30 days of delivery, with free pickup.
                      Items must be unworn with tags attached.{" "}
                      See the <Link href="/shipping-policy" className="underline">Shipping Policy</Link> and <Link href="/exchange-policy" className="underline">Returns &amp; Exchange Policy</Link>.
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              </>
            ) : null}
          </div>
        </div>

        {!isLoading && filteredRelated.length > 0 && (
          <div className="border-t border-border pt-16 mt-16">
            <h3 className="text-2xl font-display font-medium tracking-tight mb-8">
              You May Also Like
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-8 md:gap-x-6">
              {filteredRelated.map((relatedProduct) => (
                <ProductCard key={relatedProduct.id} product={relatedProduct} />
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
