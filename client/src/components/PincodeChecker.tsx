import { useEffect, useState } from "react";
import { Loader2, MapPin, Truck, Check, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

type DeliveryEstimate = {
  serviceable: boolean;
  pincode: string;
  city?: string;
  state?: string;
  deliveryDays?: number;
  deliveryFee?: number;
  expressFee?: number | null;
  freeOver?: number;
  message: string;
};

const STORAGE_KEY = "besta-last-pincode";

function formatDate(daysFromNow: number) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

export function PincodeChecker({ productPrice }: { productPrice: number }) {
  const [pincode, setPincode] = useState("");
  const [estimate, setEstimate] = useState<DeliveryEstimate | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    if (saved && /^\d{6}$/.test(saved)) {
      setPincode(saved);
      void check(saved);
    }
  }, []);

  async function check(value: string) {
    if (!/^\d{6}$/.test(value)) {
      setError("Enter a valid 6-digit pincode");
      setEstimate(null);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/delivery/check/${value}`);
      const data: DeliveryEstimate = await res.json();
      setEstimate(data);
      if (data.serviceable) localStorage.setItem(STORAGE_KEY, value);
    } catch {
      setError("Could not check delivery. Try again.");
    } finally {
      setLoading(false);
    }
  }

  const freeOver = estimate?.freeOver ?? 1500;
  const qualifiesForFree = productPrice >= freeOver;
  const feeRupees = (estimate?.deliveryFee ?? 0) / 100;
  const showFree = qualifiesForFree || feeRupees === 0;

  return (
    <div className="border border-border p-4 mb-8" data-testid="pincode-checker">
      <div className="flex items-center gap-2 mb-3">
        <MapPin className="w-4 h-4" />
        <span className="text-xs uppercase tracking-widest font-semibold">Check Delivery</span>
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          check(pincode);
        }}
      >
        <Input
          type="text"
          inputMode="numeric"
          pattern="\d{6}"
          maxLength={6}
          placeholder="Enter pincode"
          value={pincode}
          onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="h-11 rounded-none flex-1"
          data-testid="input-pincode"
        />
        <Button
          type="submit"
          disabled={loading || pincode.length !== 6}
          className="h-11 rounded-none text-xs uppercase tracking-widest font-semibold px-6"
          data-testid="button-check-pincode"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Check"}
        </Button>
      </form>

      {error && (
        <p className="mt-3 text-xs text-destructive" data-testid="text-pincode-error">{error}</p>
      )}

      {estimate && !error && (
        <div className="mt-4 space-y-2 text-sm" data-testid="delivery-estimate">
          {estimate.serviceable ? (
            <>
              <div className="flex items-start gap-2">
                <Check className="w-4 h-4 mt-0.5 text-green-700 shrink-0" />
                <div>
                  <p className="font-semibold" data-testid="text-delivery-eta">
                    Expected by {formatDate(estimate.deliveryDays ?? 5)}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {estimate.city}{estimate.state ? `, ${estimate.state}` : ""} · Standard delivery
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Truck className="w-4 h-4 mt-0.5 shrink-0" />
                <p className="text-xs" data-testid="text-delivery-fee">
                  {showFree ? (
                    <span className="font-semibold uppercase tracking-widest">Free delivery</span>
                  ) : (
                    <>
                      Delivery fee: <span className="font-semibold">₹{feeRupees.toLocaleString("en-IN")}</span>
                      <span className="text-muted-foreground"> · Free above ₹{freeOver.toLocaleString("en-IN")}</span>
                    </>
                  )}
                </p>
              </div>
            </>
          ) : (
            <div className="flex items-start gap-2">
              <X className="w-4 h-4 mt-0.5 text-destructive shrink-0" />
              <p className="text-xs">{estimate.message}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
