import { useQuery } from "@tanstack/react-query";
import { MapPin, Phone, Clock, Loader2 } from "lucide-react";
import { usePageMeta } from "@/hooks/use-page-meta";
import type { Store } from "@shared/schema";

export default function StoreLocatorPage() {
  usePageMeta({
    title: "Store Locator — BESTA",
    description: "Find a BESTA retail outlet near you across India.",
  });

  const { data: stores, isLoading } = useQuery<Store[]>({ queryKey: ["/api/stores"] });

  const active = (stores ?? []).filter((s) => s.isActive);

  return (
    <div className="min-h-screen bg-background pt-28 pb-20">
      <div className="container mx-auto px-4 md:px-6 max-w-5xl">
        <div className="mb-12 text-center">
          <p className="text-xs uppercase tracking-widest font-semibold text-muted-foreground mb-3">Visit Us</p>
          <h1 className="font-display font-bold tracking-tighter uppercase text-4xl md:text-5xl mb-4">
            Store Locator
          </h1>
          <p className="text-muted-foreground max-w-xl mx-auto">
            BESTA retail outlets across India. Drop in to feel the fabric, try on a fit, and pick up your favourites instantly.
          </p>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : active.length === 0 ? (
          <p className="text-center text-muted-foreground py-20">No stores available right now.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-border border border-border">
            {active.map((store) => (
              <div
                key={store.id}
                className="bg-background p-6 md:p-8"
                data-testid={`card-store-${store.id}`}
              >
                <div className="mb-4">
                  <p className="text-xs uppercase tracking-widest font-semibold text-muted-foreground">
                    {store.city}, {store.state}
                  </p>
                  <h3 className="font-display text-xl font-bold tracking-tight mt-1" data-testid={`text-store-name-${store.id}`}>
                    {store.name}
                  </h3>
                </div>
                <div className="space-y-3 text-sm">
                  <div className="flex items-start gap-3">
                    <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-muted-foreground" />
                    <div className="leading-relaxed">
                      <p data-testid={`text-store-address-${store.id}`}>{store.address}</p>
                      <p className="text-muted-foreground">PIN {store.pincode}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Phone className="w-4 h-4 shrink-0 text-muted-foreground" />
                    <a
                      href={`tel:${store.phone}`}
                      className="hover:underline"
                      data-testid={`link-store-phone-${store.id}`}
                    >
                      {store.phone}
                    </a>
                  </div>
                  <div className="flex items-center gap-3 text-muted-foreground">
                    <Clock className="w-4 h-4 shrink-0" />
                    <span>Mon–Sun · 10:00 AM – 9:30 PM</span>
                  </div>
                </div>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${store.name} ${store.address} ${store.city}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-6 inline-block border border-foreground px-6 py-3 text-xs uppercase tracking-widest font-semibold hover:bg-foreground hover:text-background transition-colors"
                  data-testid={`link-store-directions-${store.id}`}
                >
                  Get Directions
                </a>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
