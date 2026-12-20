import { Store, Users, Star } from "lucide-react";

const METRICS = [
  { icon: Store, value: "50+", label: "Stores across India" },
  { icon: Users, value: "10K+", label: "Happy Customers" },
  { icon: Star, value: "4.8", label: "Google Rating" },
];

export function TrustMetricsBanner() {
  return (
    <section
      data-testid="trust-metrics-banner"
      className="bg-secondary border-y border-border"
    >
      <div className="container mx-auto px-4 md:px-6 py-6 md:py-8">
        <div className="grid grid-cols-3 gap-3 md:gap-8">
          {METRICS.map(({ icon: Icon, value, label }) => (
            <div
              key={label}
              data-testid={`metric-${label.toLowerCase().replace(/\s+/g, "-")}`}
              className="flex flex-col md:flex-row items-center md:justify-center gap-2 md:gap-3 text-center md:text-left"
            >
              <Icon className="w-5 h-5 md:w-6 md:h-6 text-foreground shrink-0" />
              <div>
                <div className="font-display font-bold text-base md:text-xl tracking-tight leading-none">{value}</div>
                <div className="text-[10px] md:text-xs uppercase tracking-widest text-muted-foreground mt-1">{label}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
