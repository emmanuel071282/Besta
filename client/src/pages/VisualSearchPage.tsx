import { useState } from "react";
import { Camera, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VisualSearchModal } from "@/components/VisualSearchModal";
import { usePageMeta } from "@/hooks/use-page-meta";

export default function VisualSearchPage() {
  const [open, setOpen] = useState(false);

  usePageMeta({
    title: "Visual Search — BESTA",
    description: "Upload a photo to discover similar styles in the BESTA catalog. AI-powered visual search.",
  });

  return (
    <div className="min-h-screen bg-background pt-28 pb-20">
      <div className="container mx-auto px-4 md:px-6 max-w-4xl">
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-2 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground mb-4">
            <Sparkles className="w-3.5 h-3.5" /> AI-Powered
          </div>
          <h1 className="font-display font-bold tracking-tighter uppercase text-4xl md:text-6xl mb-6">
            Visual Search
          </h1>
          <p className="text-muted-foreground max-w-xl mx-auto leading-relaxed">
            Spotted a style you love? Upload or snap a photo and we'll surface the closest matches from our catalog instantly.
          </p>
        </div>

        <div className="border border-foreground/20 bg-secondary/40 p-12 md:p-20 text-center">
          <div className="w-16 h-16 rounded-full bg-foreground text-background flex items-center justify-center mx-auto mb-6">
            <Camera className="w-8 h-8" />
          </div>
          <h2 className="font-display font-bold tracking-tighter uppercase text-2xl mb-3">
            Drop or capture a photo
          </h2>
          <p className="text-sm text-muted-foreground mb-8 max-w-md mx-auto">
            Works best with clear, well-lit photos of a single garment. JPG / PNG, up to 6 MB.
          </p>
          <Button
            onClick={() => setOpen(true)}
            data-testid="button-open-visual-search"
            className="rounded-none h-12 px-8 py-3.5 text-xs uppercase tracking-widest font-semibold"
          >
            <Camera className="w-4 h-4 mr-2" /> Start Visual Search
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-16 text-center">
          {[
            { n: "01", h: "Upload", b: "Choose a photo from your device or use your camera." },
            { n: "02", h: "Analyze", b: "Our AI reads the colour, pattern, style, and silhouette." },
            { n: "03", h: "Discover", b: "We surface the closest pieces from the BESTA catalog." },
          ].map((s) => (
            <div key={s.n} className="border-t border-border pt-6">
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">{s.n}</div>
              <h3 className="font-display font-bold tracking-tighter uppercase text-lg mb-2">{s.h}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{s.b}</p>
            </div>
          ))}
        </div>
      </div>

      <VisualSearchModal open={open} onOpenChange={setOpen} />
    </div>
  );
}
