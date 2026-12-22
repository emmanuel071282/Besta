import { useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Link, useLocation } from "wouter";
import { ChevronLeft } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { usePageMeta } from "@/hooks/use-page-meta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { UserSizeProfile } from "@shared/schema";

type FormValues = {
  gender: string;
  heightCm: string;
  weightKg: string;
  chestCm: string;
  waistCm: string;
  hipCm: string;
  shoeSize: string;
  preferredFit: string;
};

const EMPTY: FormValues = {
  gender: "",
  heightCm: "",
  weightKg: "",
  chestCm: "",
  waistCm: "",
  hipCm: "",
  shoeSize: "",
  preferredFit: "",
};

export default function SizeProfilePage() {
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const { user, isLoading: isAuthLoading } = useAuth();

  useEffect(() => {
    if (!isAuthLoading && !user) {
      navigate("/login");
    }
  }, [isAuthLoading, user, navigate]);

  usePageMeta({
    title: "Size Profile — BESTA",
    description: "Save your measurements to get smart size recommendations across BESTA.",
  });

  // Keyed by customer, so a shared phone never shows someone else's measurements.
  const profileKey = ["/api/user/size-profile", user?.id];
  const { data: profile, isLoading, isError, refetch } = useQuery<UserSizeProfile | null>({
    queryKey: profileKey,
    queryFn: async () => (await apiRequest("GET", "/api/user/size-profile")).json(),
    enabled: !!user,
  });

  const form = useForm<FormValues>({ defaultValues: EMPTY });

  useEffect(() => {
    if (profile) {
      form.reset({
        gender: profile.gender ?? "",
        heightCm: profile.heightCm ?? "",
        weightKg: profile.weightKg ?? "",
        chestCm: profile.chestCm ?? "",
        waistCm: profile.waistCm ?? "",
        hipCm: profile.hipCm ?? "",
        shoeSize: profile.shoeSize ?? "",
        preferredFit: profile.preferredFit ?? "",
      });
    }
  }, [profile]);

  const saveMutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const payload: Record<string, unknown> = {
        gender: values.gender || null,
        heightCm: values.heightCm || null,
        weightKg: values.weightKg || null,
        chestCm: values.chestCm || null,
        waistCm: values.waistCm || null,
        hipCm: values.hipCm || null,
        shoeSize: values.shoeSize || null,
        preferredFit: values.preferredFit || null,
      };
      const res = await apiRequest("POST", "/api/user/size-profile", payload);
      return res.json();
    },
    onSuccess: (saved: UserSizeProfile) => {
      queryClient.setQueryData(profileKey, saved);
      queryClient.removeQueries({ queryKey: ["size-recommendation"] });
      toast({ title: "Size profile saved", description: "We'll use this to suggest your size on product pages." });
      navigate("/account");
    },
    onError: (err: any) => {
      let message = "Could not save your size profile. Please try again.";
      if (err?.message?.startsWith("401")) {
        message = "Please sign in to save your size profile.";
      } else if (err?.message?.startsWith("400: ")) {
        try { message = JSON.parse(err.message.slice(5)).message ?? message; } catch { /* keep the general message */ }
      }
      toast({ title: "Save failed", description: message, variant: "destructive" });
    },
  });

  const onSubmit = form.handleSubmit((values) => saveMutation.mutate(values));

  return (
    <div className="min-h-screen bg-background pt-28 pb-20">
      <div className="container mx-auto px-4 md:px-6 max-w-2xl">
        <Link
          href="/account"
          className="inline-flex items-center gap-1 text-xs uppercase tracking-widest font-semibold mb-6 hover:underline"
          data-testid="link-back-account"
        >
          <ChevronLeft className="w-4 h-4" /> Back to account
        </Link>

        <h1 className="font-display font-bold tracking-tighter uppercase text-3xl md:text-4xl mb-2">
          Size Profile
        </h1>
        <p className="text-sm text-muted-foreground mb-10 leading-relaxed">
          Save your measurements once. We'll use them with your past orders to suggest your size on product pages.
        </p>

        {isLoading || !user ? (
          <div className="h-64 bg-secondary animate-pulse" />
        ) : isError ? (
          <div className="text-sm" data-testid="size-profile-error">
            We couldn't load your size profile.{" "}
            <button type="button" className="underline" onClick={() => refetch()}>Try again</button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-8" data-testid="form-size-profile">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-widest font-semibold">Gender</Label>
                <Select
                  value={form.watch("gender")}
                  onValueChange={(v) => form.setValue("gender", v)}
                >
                  <SelectTrigger data-testid="select-gender" className="rounded-none">
                    <SelectValue placeholder="Select" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="male">Male</SelectItem>
                    <SelectItem value="female">Female</SelectItem>
                    <SelectItem value="kids">Kids</SelectItem>
                    <SelectItem value="unisex">Prefer not to say</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-widest font-semibold">Preferred Fit</Label>
                <Select
                  value={form.watch("preferredFit")}
                  onValueChange={(v) => form.setValue("preferredFit", v)}
                >
                  <SelectTrigger data-testid="select-fit" className="rounded-none">
                    <SelectValue placeholder="Select" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="slim">Slim</SelectItem>
                    <SelectItem value="regular">Regular</SelectItem>
                    <SelectItem value="relaxed">Relaxed</SelectItem>
                    <SelectItem value="oversized">Oversized</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="heightCm" className="text-xs uppercase tracking-widest font-semibold">Height (cm)</Label>
                <Input id="heightCm" type="number" inputMode="decimal" step="0.1" placeholder="e.g. 172"
                  data-testid="input-height" className="rounded-none" {...form.register("heightCm")} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="weightKg" className="text-xs uppercase tracking-widest font-semibold">Weight (kg)</Label>
                <Input id="weightKg" type="number" inputMode="decimal" step="0.1" placeholder="e.g. 68"
                  data-testid="input-weight" className="rounded-none" {...form.register("weightKg")} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="chestCm" className="text-xs uppercase tracking-widest font-semibold">Chest (cm)</Label>
                <Input id="chestCm" type="number" inputMode="decimal" step="0.1" placeholder="e.g. 96"
                  data-testid="input-chest" className="rounded-none" {...form.register("chestCm")} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="waistCm" className="text-xs uppercase tracking-widest font-semibold">Waist (cm)</Label>
                <Input id="waistCm" type="number" inputMode="decimal" step="0.1" placeholder="e.g. 80"
                  data-testid="input-waist" className="rounded-none" {...form.register("waistCm")} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="hipCm" className="text-xs uppercase tracking-widest font-semibold">Hip (cm)</Label>
                <Input id="hipCm" type="number" inputMode="decimal" step="0.1" placeholder="e.g. 94"
                  data-testid="input-hip" className="rounded-none" {...form.register("hipCm")} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="shoeSize" className="text-xs uppercase tracking-widest font-semibold">Shoe Size</Label>
                <Input id="shoeSize" placeholder="e.g. UK 8"
                  data-testid="input-shoe-size" className="rounded-none" {...form.register("shoeSize")} />
              </div>
            </div>

            <div className="flex gap-3 pt-4 border-t border-border">
              <Button
                type="submit"
                disabled={saveMutation.isPending}
                data-testid="button-save-profile"
                className="flex-1 h-12 rounded-none py-3.5 text-xs uppercase tracking-widest font-semibold"
              >
                {saveMutation.isPending ? "Saving…" : "Save Profile"}
              </Button>
              <Link href="/account">
                <Button
                  type="button"
                  variant="outline"
                  data-testid="button-cancel"
                  className="h-12 rounded-none py-3.5 text-xs uppercase tracking-widest font-semibold"
                >
                  Cancel
                </Button>
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
