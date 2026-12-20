import { useRef, useState } from "react";
import { Camera, Upload, X, Loader2, Sparkles, ImageIcon } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ProductCard } from "@/components/product/ProductCard";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { Product } from "@shared/schema";

interface VisualSearchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface SearchResponse {
  analysis: {
    category: string;
    subcategory: string;
    color: string;
    pattern: string;
    style: string;
    gender: string;
    keywords: string[];
    confidence: "low" | "medium" | "high";
  };
  products: Product[];
}

const MAX_BYTES = 6 * 1024 * 1024;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

export function VisualSearchModal({ open, onOpenChange }: VisualSearchModalProps) {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [imageData, setImageData] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<SearchResponse | null>(null);

  const reset = () => {
    setImageData(null);
    setResult(null);
    setIsAnalyzing(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  };

  const handleClose = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_BYTES) {
      toast({ title: "Image too large", description: "Please choose an image under 6 MB.", variant: "destructive" });
      return;
    }
    try {
      const dataUrl = await readAsDataUrl(file);
      setImageData(dataUrl);
      setResult(null);
      await runSearch(dataUrl);
    } catch (err: any) {
      toast({ title: "Could not read image", description: err?.message ?? "", variant: "destructive" });
    }
  };

  const runSearch = async (dataUrl: string) => {
    setIsAnalyzing(true);
    try {
      const res = await apiRequest("POST", "/api/visual-search", { image: dataUrl });
      const data: SearchResponse = await res.json();
      setResult(data);
    } catch (err: any) {
      const msg = err?.message?.replace(/^\d+:\s*/, "") ?? "Search failed";
      toast({ title: "Visual search failed", description: msg, variant: "destructive" });
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className="max-w-3xl max-h-[90vh] overflow-y-auto rounded-none p-0"
        data-testid="dialog-visual-search"
      >
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-border">
          <DialogTitle className="font-display font-bold tracking-tighter uppercase text-2xl flex items-center gap-2">
            <Sparkles className="w-5 h-5" /> Visual Search
          </DialogTitle>
          <DialogDescription className="text-xs uppercase tracking-widest text-muted-foreground">
            Upload a photo. We'll find similar pieces in the BESTA catalog.
          </DialogDescription>
        </DialogHeader>

        <div className="px-6 py-6 space-y-6">
          {/* Upload area / preview */}
          {!imageData ? (
            <div className="border border-dashed border-foreground/30 bg-secondary/40 p-8 text-center">
              <ImageIcon className="w-10 h-10 mx-auto mb-4 text-muted-foreground" />
              <p className="text-sm text-muted-foreground mb-6">
                Snap a photo or upload one to find similar styles.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <Button
                  onClick={() => cameraInputRef.current?.click()}
                  data-testid="button-take-photo"
                  className="rounded-none h-12 px-5 text-xs uppercase tracking-widest font-semibold sm:hidden"
                >
                  <Camera className="w-4 h-4 mr-2" /> Take Photo
                </Button>
                <Button
                  onClick={() => fileInputRef.current?.click()}
                  data-testid="button-upload-image"
                  className="rounded-none h-12 px-5 text-xs uppercase tracking-widest font-semibold"
                >
                  <Upload className="w-4 h-4 mr-2" /> Upload Image
                </Button>
              </div>
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleFileChange}
                data-testid="input-camera"
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileChange}
                data-testid="input-upload"
              />
            </div>
          ) : (
            <div className="flex gap-4 items-start">
              <div className="relative w-32 h-40 bg-secondary shrink-0">
                <img src={imageData} alt="Uploaded" className="w-full h-full object-cover" data-testid="img-preview" />
                <button
                  onClick={reset}
                  data-testid="button-clear-image"
                  aria-label="Remove image"
                  className="absolute -top-2 -right-2 w-6 h-6 bg-foreground text-background flex items-center justify-center hover:opacity-80"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex-1 min-w-0">
                {isAnalyzing ? (
                  <div className="flex items-center gap-3 text-sm" data-testid="status-analyzing">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span className="uppercase tracking-widest text-xs font-semibold">Analyzing image…</span>
                  </div>
                ) : result ? (
                  <div className="space-y-2">
                    <div className="text-xs uppercase tracking-widest font-semibold">Detected</div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        result.analysis.category,
                        result.analysis.subcategory,
                        result.analysis.color,
                        result.analysis.pattern,
                        result.analysis.style,
                      ]
                        .filter(Boolean)
                        .map((tag, i) => (
                          <span
                            key={i}
                            className="text-[10px] uppercase tracking-widest border border-border px-2 py-1"
                            data-testid={`tag-${i}`}
                          >
                            {tag}
                          </span>
                        ))}
                    </div>
                    <p className="text-xs text-muted-foreground pt-1">
                      {result.products.length} match{result.products.length === 1 ? "" : "es"} · {result.analysis.confidence} confidence
                    </p>
                  </div>
                ) : null}
              </div>
            </div>
          )}

          {/* Results grid */}
          {result && result.products.length > 0 && (
            <div>
              <h3 className="text-xs uppercase tracking-widest font-semibold mb-4 pb-3 border-b border-border">
                Similar in BESTA
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-6" data-testid="grid-results">
                {result.products.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            </div>
          )}

          {result && result.products.length === 0 && (
            <div className="text-center py-8 text-sm text-muted-foreground" data-testid="text-no-results">
              No matches in the current catalog. Try a different photo or browse categories.
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
