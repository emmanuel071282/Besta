import { useState, useRef, useEffect } from "react";
import { cn } from "@/lib/utils";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import AdminLayout from "./AdminLayout";
import { Loader2, Plus, X, Printer, Barcode, Sparkles, ImageUp, Pencil, ImageIcon, FileUp, Download, AlertCircle, CheckCircle2, ChevronRight, ChevronDown, Trash2, PackagePlus } from "lucide-react";
import type { Product } from "@shared/schema";
import { SUBCATEGORIES, getAllSubcategories, getSizesForProduct } from "@shared/schema";
import JsBarcode from "jsbarcode";

const CATEGORIES = ["Mens", "Ladies", "Kids", "Accessories", "Footwear", "Cosmetics"];

function SizeBarcodeRow({ size, code, productName, price }: { size: string; code: string; productName: string; price: string | number }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (ref.current) {
      try {
        JsBarcode(ref.current, code, { format: "CODE128", width: 1.6, height: 50, displayValue: true, font: "monospace", fontSize: 11, textMargin: 3 });
      } catch {}
    }
  }, [code]);
  const print = () => {
    if (!ref.current) return;
    const w = window.open("", "_blank"); if (!w) return;
    w.document.write(`<html><head><title>${productName} - ${size}</title><style>body{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;margin:0;font-family:sans-serif}.n{font-size:12px;font-weight:bold;text-transform:uppercase;letter-spacing:2px;margin-bottom:4px}.s{font-size:11px;margin:2px 0;color:#444}.p{font-size:11px;color:#666;margin-top:2px}</style></head><body><div class="n">${productName}</div><div class="s">Size: ${size}</div>${ref.current.outerHTML}<div class="p">MRP: Rs. ${price}</div></body></html>`);
    w.document.close(); w.print();
  };
  return (
    <div className="flex items-center gap-3 border border-border p-2 bg-background">
      <div className="w-12 text-[10px] uppercase tracking-widest font-semibold text-center">{size}</div>
      <svg ref={ref} className="flex-1" />
      <button onClick={print} title="Print" className="border border-border p-1.5 hover:bg-secondary"><Printer className="w-3.5 h-3.5" /></button>
    </div>
  );
}

function BarcodeModal({ product, onClose }: { product: Product; onClose: () => void }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const storedSizeBarcodes = ((product as any).sizeBarcodes ?? {}) as Record<string, string>;
  const productSizes: string[] = Array.isArray(product.sizes) ? (product.sizes as string[]) : [];
  // Fallback for legacy products with sizes but no stored sizeBarcodes
  const sizeEntries: [string, string][] = productSizes.length > 0 && product.barcode
    ? productSizes.map((s) => {
        const sanitized = s.toUpperCase().replace(/[^A-Z0-9]/g, "") || "OS";
        return [s, storedSizeBarcodes[s] || `${product.barcode}-${sanitized}`];
      })
    : Object.entries(storedSizeBarcodes);

  useEffect(() => {
    if (product.barcode && svgRef.current) {
      JsBarcode(svgRef.current, product.barcode, {
        format: "EAN13",
        width: 2,
        height: 80,
        displayValue: true,
        font: "monospace",
        fontSize: 14,
        textMargin: 6,
      });
    }
  }, [product.barcode]);

  const handlePrint = () => {
    if (!svgRef.current) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    printWindow.document.write(`
      <html>
        <head><title>Barcode - ${product.name}</title>
        <style>
          body { display:flex; flex-direction:column; justify-content:center; align-items:center; min-height:100vh; margin:0; font-family:sans-serif; }
          .name { font-size:14px; font-weight:bold; margin-bottom:8px; text-transform:uppercase; letter-spacing:2px; }
          .price { font-size:12px; color:#666; margin-top:4px; }
        </style></head>
        <body>
          <div class="name">${product.name}</div>
          ${svgRef.current.outerHTML}
          <div class="price">MRP: Rs. ${product.price}</div>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.print();
  };

  const handlePrintAllSizes = () => {
    const w = window.open("", "_blank"); if (!w) return;
    const rows = sizeEntries.map(([size, code]) => {
      const svgId = `bc-${size.replace(/\W/g, "")}`;
      return `<div class="row"><div class="lbl">${product.name} <span class="sz">— ${size}</span></div><svg id="${svgId}" data-code="${code}"></svg><div class="p">MRP: Rs. ${product.price}</div></div>`;
    }).join("");
    w.document.write(`<html><head><title>${product.name} - All Sizes</title><script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js"></script><style>body{font-family:sans-serif;margin:12px}.row{display:flex;flex-direction:column;align-items:center;justify-content:center;page-break-inside:avoid;padding:8px;border:1px dashed #ddd;margin-bottom:8px}.lbl{font-size:11px;font-weight:bold;text-transform:uppercase;letter-spacing:1.5px;margin-bottom:4px}.sz{color:#555}.p{font-size:10px;color:#666;margin-top:2px}@media print{.row{border:none}}</style></head><body>${rows}<script>document.querySelectorAll('svg[data-code]').forEach(function(s){try{JsBarcode(s,s.dataset.code,{format:'CODE128',width:1.6,height:50,fontSize:11,textMargin:3});}catch(e){}});setTimeout(function(){window.print();},250);</script></body></html>`);
    w.document.close();
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 overflow-y-auto py-8" onClick={onClose}>
      <div className="bg-background border border-border p-8 max-w-lg w-full mx-4 my-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-sm font-bold uppercase tracking-widest">Barcode</h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="text-center space-y-4">
          <p className="text-xs font-semibold uppercase tracking-wider">{product.name}</p>
          <div className="flex justify-center">
            <svg ref={svgRef} />
          </div>
          <p className="text-xs text-muted-foreground">MRP: Rs. {product.price}</p>
        </div>

        <div className="flex gap-2 mt-6">
          <button
            onClick={handlePrint}
            className="flex-1 bg-foreground text-background py-2.5 text-xs uppercase tracking-widest font-semibold hover:opacity-90 flex items-center justify-center gap-2"
          >
            <Printer className="w-4 h-4" /> Print Article Barcode
          </button>
          <button
            onClick={onClose}
            className="border border-border px-4 py-2.5 text-xs uppercase tracking-widest font-semibold hover:bg-secondary"
          >
            Close
          </button>
        </div>

        {sizeEntries.length > 0 && (
          <div className="mt-8 pt-6 border-t border-border">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-bold uppercase tracking-widest">Per-Size Barcodes ({sizeEntries.length})</h4>
              <button onClick={handlePrintAllSizes} className="text-[10px] uppercase tracking-widest font-semibold border border-border px-3 py-1.5 hover:bg-secondary flex items-center gap-1.5">
                <Printer className="w-3 h-3" /> Print All
              </button>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {sizeEntries.map(([size, code]) => (
                <SizeBarcodeRow key={size} size={size} code={code} productName={product.name} price={product.price} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function EditProductModal({ product, onClose }: { product: Product; onClose: () => void }) {
  const [form, setForm] = useState({
    name: product.name,
    description: product.description || "",
    price: product.price,
    costPrice: product.costPrice || "",
    vendor: product.vendor || "",
    imageUrl: product.imageUrl || "",
    category: product.category,
    subcategory: product.subcategory,
  });

  const existingImages: string[] = (() => {
    const arr = (product as any).images as string[] | undefined;
    if (Array.isArray(arr) && arr.length > 0) return arr;
    return product.imageUrl ? [product.imageUrl] : [];
  })();
  const initialUploads: (string | null)[] = [0, 1, 2].map((i) => existingImages[i] ?? null);
  const [uploads, setUploads] = useState<(string | null)[]>(initialUploads);
  const [aiImages, setAiImages] = useState<string[]>([]);
  const [selectedImages, setSelectedImages] = useState<string[]>(existingImages.slice(0, 6));
  const [isGeneratingImages, setIsGeneratingImages] = useState(false);
  const [aiImageError, setAiImageError] = useState("");
  const [submitError, setSubmitError] = useState("");

  const toggleSelect = (url: string) => {
    setSelectedImages((prev) => prev.includes(url) ? prev.filter((u) => u !== url) : [...prev, url]);
  };
  const handleUploadSlot = (slotIdx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      setUploads((prev) => {
        const old = prev[slotIdx];
        if (old) setSelectedImages((s) => s.filter((u) => u !== old));
        const next = [...prev]; next[slotIdx] = url; return next;
      });
      setSelectedImages((prev) => prev.includes(url) ? prev : [...prev, url]);
    };
    reader.readAsDataURL(file);
  };
  const clearUploadSlot = (slotIdx: number) => {
    setUploads((prev) => {
      const old = prev[slotIdx];
      if (old) setSelectedImages((s) => s.filter((u) => u !== old));
      const next = [...prev]; next[slotIdx] = null; return next;
    });
  };
  const handleGenerateImages = async () => {
    if (!form.name) { setAiImageError("Article name required"); return; }
    setIsGeneratingImages(true); setAiImages([]); setAiImageError("");
    try {
      const reference = uploads.find((u): u is string => !!u);
      const res = await apiRequest("POST", "/api/admin/generate-product-images", {
        name: form.name, category: form.category, subcategory: form.subcategory, description: form.description,
        referenceImage: reference || undefined,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Generation failed");
      setAiImages(data.images || []);
    } catch (err: any) {
      setAiImageError(err.message || "Failed to generate");
    } finally {
      setIsGeneratingImages(false);
    }
  };

  const subcategoryList = form.category && SUBCATEGORIES[form.category]
    ? getAllSubcategories(SUBCATEGORIES[form.category])
    : [];

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (selectedImages.length === 0) throw new Error("Select at least one image (tap an upload or AI tile to tick it).");
      const payload = { ...form, images: selectedImages, imageUrl: selectedImages[0] };
      const res = await apiRequest("PATCH", `/api/admin/products/${product.id}`, payload);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `Server error ${res.status}`);
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      onClose();
    },
    onError: (err: any) => setSubmitError(err.message || "Failed to update product."),
  });

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-background border border-border w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-6 border-b border-border">
          <h3 className="text-sm font-bold uppercase tracking-widest">Edit Article</h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Article Name</label>
            <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-foreground" required />
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Description</label>
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-foreground min-h-[72px]" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Selling Price (Rs.)</label>
              <input type="text" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value.replace(/[^0-9.]/g, "") })}
                className="w-full border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-foreground" required />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Cost Price (Rs.)</label>
              <input type="text" value={form.costPrice} onChange={(e) => setForm({ ...form, costPrice: e.target.value.replace(/[^0-9.]/g, "") })}
                className="w-full border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-foreground" />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Vendor (admin only)</label>
              <input type="text" value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })}
                className="w-full border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-foreground" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Category</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value, subcategory: "" })}
                className="w-full border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-foreground">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Subcategory</label>
              <select value={form.subcategory} onChange={(e) => setForm({ ...form, subcategory: e.target.value })}
                className="w-full border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-foreground" disabled={!form.category}>
                <option value="">Select subcategory</option>
                {subcategoryList.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-[10px] uppercase tracking-widest font-semibold">
                Images — {selectedImages.length} selected
              </label>
              <button type="button" onClick={handleGenerateImages} disabled={isGeneratingImages}
                className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest font-semibold border border-border px-3 py-1 hover:bg-secondary disabled:opacity-50 transition-colors">
                {isGeneratingImages ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                {isGeneratingImages ? "Generating..." : uploads.some(Boolean) ? "AI Variants from Upload" : "Generate with AI"}
              </button>
            </div>
            <p className="text-[10px] text-muted-foreground mb-3">
              Up to 3 uploads + 3 AI variants. Tap any tile to tick it — number = save order, first ticked is the main image.
            </p>

            <p className="text-[10px] uppercase tracking-widest font-semibold text-muted-foreground mb-2">Your Uploads</p>
            <div className="grid grid-cols-3 gap-2 mb-4">
              {[0, 1, 2].map((idx) => {
                const url = uploads[idx];
                const isSelected = url ? selectedImages.includes(url) : false;
                const orderNum = url && isSelected ? selectedImages.indexOf(url) + 1 : 0;
                if (!url) {
                  return (
                    <label key={idx} className="relative aspect-square border-2 border-dashed border-border hover:border-foreground/50 flex flex-col items-center justify-center cursor-pointer transition-colors">
                      <ImageUp className="w-5 h-5 text-muted-foreground mb-1" />
                      <span className="text-[9px] uppercase tracking-widest font-semibold text-muted-foreground">Upload {idx + 1}</span>
                      <input type="file" accept="image/*" className="hidden"
                        onChange={(e) => handleUploadSlot(idx, e)} />
                    </label>
                  );
                }
                return (
                  <div key={idx} className="relative aspect-square group">
                    <button type="button" onClick={() => toggleSelect(url)}
                      className={`absolute inset-0 overflow-hidden border-2 transition-all ${isSelected ? "border-foreground" : "border-border hover:border-foreground/50"}`}>
                      <img src={url} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                      {isSelected && (
                        <span className="absolute top-1 right-1 w-6 h-6 rounded-full bg-foreground text-background text-[10px] font-bold flex items-center justify-center">
                          {orderNum}
                        </span>
                      )}
                      <span className="absolute bottom-1 left-1 text-[9px] uppercase tracking-wider bg-background/80 px-1.5 py-0.5 font-semibold">
                        Upload {idx + 1}
                      </span>
                    </button>
                    <button type="button" onClick={() => clearUploadSlot(idx)}
                      className="absolute top-1 left-1 w-5 h-5 rounded-full bg-background/90 text-foreground opacity-0 group-hover:opacity-100 hover:bg-foreground hover:text-background flex items-center justify-center transition-opacity">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>

            <p className="text-[10px] uppercase tracking-widest font-semibold text-muted-foreground mb-2">AI Variants</p>
            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2].map((i) => {
                const url = aiImages[i];
                const label = ["Product", "Close Look", "On Model"][i];
                if (!url) {
                  return (
                    <div key={i} className="relative aspect-square border-2 border-dashed border-border flex flex-col items-center justify-center text-muted-foreground">
                      <Sparkles className="w-5 h-5 mb-1" />
                      <span className="text-[9px] uppercase tracking-widest font-semibold">{label}</span>
                    </div>
                  );
                }
                const isSelected = selectedImages.includes(url);
                const orderNum = isSelected ? selectedImages.indexOf(url) + 1 : 0;
                return (
                  <button key={i} type="button" onClick={() => toggleSelect(url)}
                    className={`relative aspect-square overflow-hidden border-2 transition-all ${isSelected ? "border-foreground" : "border-border hover:border-foreground/50"}`}>
                    <img src={url} alt={label} className="w-full h-full object-cover" />
                    {isSelected && (
                      <span className="absolute top-1 right-1 w-6 h-6 rounded-full bg-foreground text-background text-[10px] font-bold flex items-center justify-center">
                        {orderNum}
                      </span>
                    )}
                    <span className="absolute bottom-1 left-1 text-[9px] uppercase tracking-wider bg-background/80 px-1.5 py-0.5 font-semibold">
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>
            {aiImageError && <p className="text-xs text-red-500 mt-2">{aiImageError}</p>}
          </div>
        </div>
        {submitError && <p className="px-6 -mt-2 text-xs text-red-500">{submitError}</p>}
        <div className="flex gap-2 p-6 border-t border-border">
          <button onClick={() => updateMutation.mutate()} disabled={updateMutation.isPending || !form.name || !form.price}
            className="flex-1 bg-foreground text-background py-2.5 text-xs uppercase tracking-widest font-semibold hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2">
            {updateMutation.isPending && <Loader2 className="w-3 h-3 animate-spin" />}
            Save Changes
          </button>
          <button onClick={onClose} className="border border-border px-4 py-2.5 text-xs uppercase tracking-widest font-semibold hover:bg-secondary">Cancel</button>
        </div>
      </div>
    </div>
  );
}

const CSV_TEMPLATE = `name,description,price,costPrice,imageUrl,category,subcategory
Cotton Linen Shirt,A breathable everyday shirt,899,450,https://images.unsplash.com/photo-1523381210434-271e8be1f52b?w=800,Mens,Shirts
Floral Midi Dress,Feminine floral print midi dress,1299,600,https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?w=800,Ladies,Dresses
`;

function CsvImportModal({ onClose }: { onClose: () => void }) {
  const [csvText, setCsvText] = useState("");
  const [result, setResult] = useState<{ imported: number; errors: { row: number; reason: string }[] } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const importMutation = useMutation({
    mutationFn: async (csv: string) => {
      const res = await apiRequest("POST", "/api/admin/products/bulk-csv", { csv });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Import failed");
      return data;
    },
    onSuccess: (data) => {
      setResult(data);
      queryClient.invalidateQueries({ queryKey: ["/api/admin/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
    },
    onError: (err: Error) => {
      setResult({ imported: 0, errors: [{ row: 0, reason: err.message }] });
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCsvText(reader.result as string);
    reader.readAsText(file);
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([CSV_TEMPLATE], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "besta_products_template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-background border border-border w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-6 border-b border-border">
          <h3 className="text-sm font-bold uppercase tracking-widest">Bulk CSV Import</h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-6 space-y-5">
          {/* Instructions */}
          <div className="text-xs text-muted-foreground space-y-1 bg-secondary/50 px-4 py-3 border border-border">
            <p className="font-semibold text-foreground uppercase tracking-widest text-[10px] mb-2">Required columns</p>
            <p><span className="font-mono bg-background px-1">name</span>, <span className="font-mono bg-background px-1">price</span>, <span className="font-mono bg-background px-1">category</span>, <span className="font-mono bg-background px-1">subcategory</span></p>
            <p className="mt-1">Optional: <span className="font-mono bg-background px-1">description</span>, <span className="font-mono bg-background px-1">costPrice</span>, <span className="font-mono bg-background px-1">imageUrl</span></p>
            <p className="mt-1">Valid categories: Mens, Ladies, Kids, Accessories, Footwear, Cosmetics</p>
            <p>Sizes are auto-assigned based on category + subcategory. Barcodes are auto-generated.</p>
          </div>

          {/* Upload area */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[10px] uppercase tracking-widest font-semibold">CSV File or Paste</label>
              <div className="flex gap-2">
                <button type="button" onClick={handleDownloadTemplate}
                  className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest font-semibold border border-border px-3 py-1 hover:bg-secondary transition-colors">
                  <Download className="w-3 h-3" /> Template
                </button>
                <label className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest font-semibold border border-border px-3 py-1 hover:bg-secondary transition-colors cursor-pointer">
                  <FileUp className="w-3 h-3" /> Upload CSV
                  <input ref={fileInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleFileChange} />
                </label>
              </div>
            </div>
            <textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={`name,description,price,costPrice,imageUrl,category,subcategory\nCotton T-Shirt,Comfortable tee,599,299,,Mens,T-Shirts`}
              rows={8}
              className="w-full border border-border bg-background px-3 py-2 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-foreground resize-none"
            />
          </div>

          {/* Result */}
          {result && (
            <div className="space-y-3">
              <div className={`flex items-center gap-2 px-4 py-3 border text-sm font-medium ${result.imported > 0 ? "border-green-400 bg-green-50 dark:bg-green-950/20 text-green-800 dark:text-green-400" : "border-border bg-secondary text-muted-foreground"}`}>
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {result.imported} product{result.imported !== 1 ? "s" : ""} imported successfully
              </div>
              {result.errors.length > 0 && (
                <div className="border border-amber-400 bg-amber-50 dark:bg-amber-950/20 px-4 py-3 space-y-1">
                  <p className="text-[10px] uppercase tracking-widest font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                    <AlertCircle className="w-3 h-3" /> {result.errors.length} row{result.errors.length !== 1 ? "s" : ""} skipped
                  </p>
                  {result.errors.map((e, i) => (
                    <p key={i} className="text-xs text-amber-700 dark:text-amber-500">
                      {e.row > 0 ? `Row ${e.row}: ` : ""}{e.reason}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex gap-2 p-6 border-t border-border">
          {!result ? (
            <>
              <button
                onClick={() => csvText.trim() && importMutation.mutate(csvText)}
                disabled={importMutation.isPending || !csvText.trim()}
                className="flex-1 bg-foreground text-background py-2.5 text-xs uppercase tracking-widest font-semibold hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {importMutation.isPending && <Loader2 className="w-3 h-3 animate-spin" />}
                Import Products
              </button>
              <button onClick={onClose} className="border border-border px-4 py-2.5 text-xs uppercase tracking-widest font-semibold hover:bg-secondary">Cancel</button>
            </>
          ) : (
            <button onClick={onClose} className="flex-1 bg-foreground text-background py-2.5 text-xs uppercase tracking-widest font-semibold hover:opacity-90">
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ArticlesPage() {
  const [showAddForm, setShowAddForm] = useState(false);
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [showDemoConfirm, setShowDemoConfirm] = useState(false);
  const [demoResult, setDemoResult] = useState<{ created: number; skipped: number; total: number } | null>(null);
  const [demoError, setDemoError] = useState("");
  const [barcodeProduct, setBarcodeProduct] = useState<Product | null>(null);
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [form, setForm] = useState({
    name: "",
    description: "",
    price: "",
    costPrice: "",
    vendor: "",
    imageUrl: "",
    category: "",
    subcategory: "",
  });
  const [autoSizes, setAutoSizes] = useState<string[]>([]);
  const [sizeQty, setSizeQty] = useState<Record<string, number>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploads, setUploads] = useState<(string | null)[]>([null, null, null]);
  const [aiImages, setAiImages] = useState<string[]>([]);
  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [isGeneratingImages, setIsGeneratingImages] = useState(false);
  const [aiImageError, setAiImageError] = useState("");
  const [submitError, setSubmitError] = useState("");

  const toggleSelect = (url: string) => {
    setSelectedImages((prev) => prev.includes(url) ? prev.filter((u) => u !== url) : [...prev, url]);
  };
  const handleUploadSlot = (slotIdx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      setUploads((prev) => { const next = [...prev]; next[slotIdx] = url; return next; });
      setSelectedImages((prev) => prev.includes(url) ? prev : [...prev, url]);
    };
    reader.readAsDataURL(file);
  };
  const clearUploadSlot = (slotIdx: number) => {
    setUploads((prev) => {
      const old = prev[slotIdx];
      if (old) setSelectedImages((s) => s.filter((u) => u !== old));
      const next = [...prev]; next[slotIdx] = null; return next;
    });
  };

  const { data: products, isLoading } = useQuery<Product[]>({
    queryKey: ["/api/admin/products"],
  });

  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  const filteredProducts = (() => {
    const q = search.trim().toLowerCase();
    return (products ?? []).filter((p) => {
      if (filterCategory && p.category !== filterCategory) return false;
      if (!q) return true;
      return (
        (p.name || "").toLowerCase().includes(q) ||
        (p.barcode || "").toLowerCase().includes(q) ||
        (p.category || "").toLowerCase().includes(q) ||
        (p.subcategory || "").toLowerCase().includes(q)
      );
    });
  })();
  const visibleIds = filteredProducts.map((p) => p.id);

  const invalidateProductCaches = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/admin/products"] });
    queryClient.invalidateQueries({ queryKey: ["/api/admin/inventory"] });
    queryClient.invalidateQueries({
      predicate: (q) => typeof q.queryKey[0] === "string" && (q.queryKey[0] as string).startsWith("/api/products"),
    });
  };

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/admin/products/${id}`);
    },
    onSuccess: (_data, id) => {
      setSelectedIds((prev) => { const next = new Set(prev); next.delete(id); return next; });
      invalidateProductCaches();
    },
    onError: (err: any) => {
      alert(err?.message || "Failed to delete article.");
    },
  });

  const handleDelete = (p: Product) => {
    if (window.confirm(`Delete "${p.name}"? This permanently removes the article, its inventory and barcodes. This cannot be undone.`)) {
      deleteMutation.mutate(p.id);
    }
  };

  const bulkDeleteMutation = useMutation({
    mutationFn: async (ids: number[]) => {
      const blocked: { id: number; reason?: string }[] = [];
      const errors: { id: number; message: string }[] = [];
      let deleted = 0;
      for (const id of ids) {
        const res = await fetch(`/api/admin/products/${id}`, { method: "DELETE", credentials: "include" });
        if (res.ok || res.status === 404) {
          deleted += res.ok ? 1 : 0;
          setSelectedIds((prev) => { const next = new Set(prev); next.delete(id); return next; });
        } else if (res.status === 409) {
          const body = await res.json().catch(() => ({}));
          blocked.push({ id, reason: body.reason });
        } else {
          const body = await res.json().catch(() => ({}));
          errors.push({ id, message: body.message || `Error ${res.status}` });
        }
      }
      return { deleted, blocked, errors };
    },
    onSuccess: ({ deleted, blocked, errors }) => {
      invalidateProductCaches();
      const byProduct = (id: number) => products?.find((p) => p.id === id)?.name || `#${id}`;
      const parts: string[] = [`Deleted ${deleted} article${deleted === 1 ? "" : "s"}.`];
      const stockBlocked = blocked.filter((b) => b.reason === "stock");
      const orderBlocked = blocked.filter((b) => b.reason !== "stock");
      if (stockBlocked.length > 0) {
        parts.push(
          `\n${stockBlocked.length} skipped because they still have physical stock (bring stock to zero first):\n` +
          stockBlocked.map((b) => `• ${byProduct(b.id)}`).join("\n")
        );
      }
      if (orderBlocked.length > 0) {
        parts.push(
          `\n${orderBlocked.length} skipped because they appear in past orders:\n` +
          orderBlocked.map((b) => `• ${byProduct(b.id)}`).join("\n")
        );
      }
      if (errors.length > 0) {
        parts.push(
          `\n${errors.length} failed for other reasons:\n` +
          errors.map((e) => `• ${byProduct(e.id)} — ${e.message}`).join("\n")
        );
      }
      if (blocked.length > 0 || errors.length > 0) alert(parts.join("\n"));
    },
    onError: (err: any) => {
      invalidateProductCaches();
      alert(err?.message || "Bulk delete failed.");
    },
  });

  const handleBulkDelete = () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    if (window.confirm(`Delete ${ids.length} selected article${ids.length === 1 ? "" : "s"}? This permanently removes them, their inventory and barcodes. Articles with physical stock or that appear in past orders will be skipped. This cannot be undone.`)) {
      bulkDeleteMutation.mutate(ids);
    }
  };

  const createMutation = useMutation({
    mutationFn: async (data: typeof form & { sizes: string[]; sizeQty: Record<string, number> }) => {
      const payload = {
        ...data,
        price: data.price || "0",
        costPrice: data.costPrice || "0",
      };
      const res = await apiRequest("POST", "/api/admin/products", payload);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `Server error ${res.status}`);
      }
      return res.json();
    },
    onSuccess: (newProduct: Product) => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      setBarcodeProduct(newProduct);
      setShowAddForm(false);
      setSubmitError("");
      setForm({ name: "", description: "", price: "", costPrice: "", vendor: "", imageUrl: "", category: "", subcategory: "" });
      setAutoSizes([]);
      setSizeQty({});
      setUploads([null, null, null]);
      setAiImages([]);
      setSelectedImages([]);
      setAiImageError("");
    },
    onError: (err: any) => {
      setSubmitError(err.message || "Failed to create article. Please try again.");
    },
  });

  const seedDemoMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/admin/seed-demo-catalogue", {});
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `Server error ${res.status}`);
      }
      return res.json() as Promise<{ created: number; skipped: number; total: number }>;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/inventory"] });
      setShowDemoConfirm(false);
      setDemoError("");
      setDemoResult(result);
    },
    onError: (err: any) => {
      setDemoError(err.message || "Failed to restore demo catalogue. Please try again.");
    },
  });


  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setForm((prev) => ({ ...prev, imageUrl: reader.result as string }));
    reader.readAsDataURL(file);
  };
  const handleGenerateImages = async () => {
    if (!form.name) { setAiImageError("Enter an article name first"); return; }
    setIsGeneratingImages(true); setAiImages([]); setAiImageError("");
    try {
      const reference = uploads.find((u): u is string => !!u);
      const res = await apiRequest("POST", "/api/admin/generate-product-images", {
        name: form.name, category: form.category, subcategory: form.subcategory, description: form.description,
        referenceImage: reference || undefined,
      });
      const data = await res.json();
      console.log("[AI Image Gen] status:", res.status, "response:", data);
      if (!res.ok) throw new Error(data.message || "Generation failed");
      setAiImages(data.images || []);
      console.log("[AI Image Gen] images set:", data.images?.length ?? 0, data.images);
    } catch (err: any) {
      setAiImageError(err.message || "Failed to generate images");
    } finally { setIsGeneratingImages(false); }
  };

  const handleCategoryChange = (category: string) => {
    setForm((prev) => ({ ...prev, category, subcategory: "" }));
    setAutoSizes([]);
  };

  const handleSubcategoryChange = (subcategory: string) => {
    setForm((prev) => ({ ...prev, subcategory }));
    const sizes = getSizesForProduct(form.category, subcategory);
    setAutoSizes(sizes);
    setSizeQty(Object.fromEntries(sizes.map(s => [s, 0])));
  };

  const subcategoryList = form.category && SUBCATEGORIES[form.category]
    ? getAllSubcategories(SUBCATEGORIES[form.category])
    : [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");
    if (selectedImages.length === 0) {
      setSubmitError("Select at least one image (tap an upload or AI tile to tick it).");
      return;
    }
    const payload: any = { ...form, sizes: autoSizes, sizeQty, images: selectedImages, imageUrl: selectedImages[0] };
    createMutation.mutate(payload);
  };

  return (
    <AdminLayout>
      <div className="mb-8 flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Articles</h1>
          <p className="text-muted-foreground text-sm mt-1">Product catalogue with EAN-13 barcodes</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { setDemoError(""); setShowDemoConfirm(true); }}
            data-testid="button-restore-demo"
            className="flex items-center gap-2 border border-border px-4 py-2 text-xs uppercase tracking-widest font-semibold hover:bg-secondary transition-colors"
          >
            <PackagePlus className="w-4 h-4" /> Demo Catalogue
          </button>
          <button
            onClick={() => setShowCsvImport(true)}
            className="flex items-center gap-2 border border-border px-4 py-2 text-xs uppercase tracking-widest font-semibold hover:bg-secondary transition-colors"
          >
            <FileUp className="w-4 h-4" /> CSV Import
          </button>
          <button
            onClick={() => setShowAddForm(!showAddForm)}
            className="flex items-center gap-2 bg-foreground text-background px-4 py-2 text-xs uppercase tracking-widest font-semibold hover:opacity-90 transition-opacity"
          >
            <Plus className="w-4 h-4" /> Add Article
          </button>
        </div>
      </div>

      {showAddForm && (
        <form onSubmit={handleSubmit} className="bg-background border border-border p-6 mb-8 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Article Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-foreground"
                placeholder="e.g. Cotton Linen Shirt"
                required
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Description</label>
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-foreground min-h-[80px]"
                placeholder="Product description..."
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Selling Price (Rs.)</label>
              <input
                type="text"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value.replace(/[^0-9.]/g, "") })}
                className="w-full border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-foreground"
                placeholder="999"
                required
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Cost Price (Rs.)</label>
              <input
                type="text"
                value={form.costPrice}
                onChange={(e) => setForm({ ...form, costPrice: e.target.value.replace(/[^0-9.]/g, "") })}
                className="w-full border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-foreground"
                placeholder="500"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Vendor (admin only)</label>
              <input type="text" value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })}
                className="w-full border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-foreground" />
            </div>

            <div className="md:col-span-2">
              <div className="flex items-center justify-between mb-2">
                <label className="block text-[10px] uppercase tracking-widest font-semibold">
                  Images — {selectedImages.length} selected
                </label>
                <button type="button" onClick={handleGenerateImages} disabled={isGeneratingImages}
                  className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest font-semibold border border-border px-3 py-1 hover:bg-secondary disabled:opacity-50 transition-colors">
                  {isGeneratingImages ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                  {isGeneratingImages ? "Generating..." : uploads.some(Boolean) ? "AI Variants from Upload" : "Generate with AI"}
                </button>
              </div>
              <p className="text-[10px] text-muted-foreground mb-3">
                Upload up to 3 photos and/or generate 3 AI variants. Tap any tile to tick it — selected tiles are saved to the product (the first selected becomes the main image).
              </p>

              <p className="text-[10px] uppercase tracking-widest font-semibold text-muted-foreground mb-2">Your Uploads</p>
              <div className="grid grid-cols-3 gap-2 mb-4">
                {[0, 1, 2].map((idx) => {
                  const url = uploads[idx];
                  const isSelected = url ? selectedImages.includes(url) : false;
                  const orderNum = url && isSelected ? selectedImages.indexOf(url) + 1 : 0;
                  if (!url) {
                    return (
                      <label key={idx} className="relative aspect-square border-2 border-dashed border-border hover:border-foreground/50 flex flex-col items-center justify-center cursor-pointer transition-colors">
                        <ImageUp className="w-5 h-5 text-muted-foreground mb-1" />
                        <span className="text-[9px] uppercase tracking-widest font-semibold text-muted-foreground">Upload {idx + 1}</span>
                        <input type="file" accept="image/*" className="hidden"
                          onChange={(e) => handleUploadSlot(idx, e)} />
                      </label>
                    );
                  }
                  return (
                    <div key={idx} className="relative aspect-square group">
                      <button type="button" onClick={() => toggleSelect(url)}
                        className={`absolute inset-0 overflow-hidden border-2 transition-all ${isSelected ? "border-foreground" : "border-border hover:border-foreground/50"}`}>
                        <img src={url} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                        {isSelected && (
                          <span className="absolute top-1 right-1 w-6 h-6 rounded-full bg-foreground text-background text-[10px] font-bold flex items-center justify-center">
                            {orderNum}
                          </span>
                        )}
                        <span className="absolute bottom-1 left-1 text-[9px] uppercase tracking-wider bg-background/80 px-1.5 py-0.5 font-semibold">
                          Upload {idx + 1}
                        </span>
                      </button>
                      <button type="button" onClick={() => clearUploadSlot(idx)}
                        className="absolute top-1 left-1 w-5 h-5 rounded-full bg-background/90 text-foreground opacity-0 group-hover:opacity-100 hover:bg-foreground hover:text-background flex items-center justify-center transition-opacity">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <p className="text-[10px] uppercase tracking-widest font-semibold text-muted-foreground mb-2">AI Variants</p>
              <div className="grid grid-cols-3 gap-2">
                {[0, 1, 2].map((i) => {
                  const url = aiImages[i];
                  const label = ["Product", "Close Look", "On Model"][i];
                  if (!url) {
                    return (
                      <div key={i} className="relative aspect-square border-2 border-dashed border-border flex flex-col items-center justify-center text-muted-foreground">
                        <Sparkles className="w-5 h-5 mb-1" />
                        <span className="text-[9px] uppercase tracking-widest font-semibold">{label}</span>
                      </div>
                    );
                  }
                  const isSelected = selectedImages.includes(url);
                  const orderNum = isSelected ? selectedImages.indexOf(url) + 1 : 0;
                  return (
                    <button key={i} type="button" onClick={() => toggleSelect(url)}
                      className={`relative aspect-square overflow-hidden border-2 transition-all ${isSelected ? "border-foreground" : "border-border hover:border-foreground/50"}`}>
                      <img src={url} alt={label} className="w-full h-full object-cover" />
                      {isSelected && (
                        <span className="absolute top-1 right-1 w-6 h-6 rounded-full bg-foreground text-background text-[10px] font-bold flex items-center justify-center">
                          {orderNum}
                        </span>
                      )}
                      <span className="absolute bottom-1 left-1 text-[9px] uppercase tracking-wider bg-background/80 px-1.5 py-0.5 font-semibold">
                        {label}
                      </span>
                    </button>
                  );
                })}
              </div>
              {aiImageError && <p className="text-xs text-red-500 mt-2">{aiImageError}</p>}
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Category</label>
              <select
                value={form.category}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-foreground"
                required
              >
                <option value="">Select category</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Subcategory</label>
              <select
                value={form.subcategory}
                onChange={(e) => handleSubcategoryChange(e.target.value)}
                className="w-full border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-foreground"
                required
                disabled={!form.category}
              >
                <option value="">Select subcategory</option>
                {subcategoryList.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          {autoSizes.length > 0 && (
            <div>
              <label className="block text-[10px] uppercase tracking-widest font-semibold mb-2">Opening Stock Qty per Size</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {autoSizes.map((size) => (
                  <div key={size}>
                    <label className="block text-[10px] text-muted-foreground font-semibold mb-1">{size}</label>
                    <input
                      type="number"
                      min="0"
                      value={sizeQty[size] ?? 0}
                      onChange={(e) => setSizeQty(prev => ({ ...prev, [size]: Math.max(0, parseInt(e.target.value) || 0) }))}
                      className="w-full border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-foreground"
                    />
                  </div>
                ))}
              </div>
              <p className="text-[10px] text-muted-foreground mt-2">
                Total: {Object.values(sizeQty).reduce((a, b) => a + b, 0)} units
              </p>
            </div>
          )}

          {submitError && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 text-sm rounded">
              <strong>Error:</strong> {submitError}
            </div>
          )}

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="bg-foreground text-background px-6 py-2.5 text-xs uppercase tracking-widest font-semibold hover:opacity-90 disabled:opacity-50 flex items-center gap-2"
            >
              {createMutation.isPending && <Loader2 className="w-3 h-3 animate-spin" />}
              Add Article
            </button>
            <button
              type="button"
              onClick={() => { setShowAddForm(false); setAutoSizes([]); setAiImages([]); setAiImageError(""); }}
              className="border border-border px-6 py-2.5 text-xs uppercase tracking-widest font-semibold hover:bg-secondary"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      ) : (
        <div className="bg-background border border-border">
          <div className="flex flex-col sm:flex-row gap-2 p-3 border-b border-border bg-secondary/30">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, barcode, category…"
              data-testid="input-search-articles"
              className="flex-1 px-3 py-2 text-sm border border-border bg-background focus:outline-none focus:ring-1 focus:ring-foreground"
            />
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              data-testid="select-filter-category"
              className="px-3 py-2 text-sm border border-border bg-background focus:outline-none focus:ring-1 focus:ring-foreground"
            >
              <option value="">All categories</option>
              {Array.from(new Set((products ?? []).map((p) => p.category).filter(Boolean))).sort().map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <div className="text-xs text-muted-foreground self-center px-2">
              {(products ?? []).length} total
            </div>
          </div>
          {selectedIds.size > 0 && (
            <div className="flex items-center justify-between gap-3 p-3 border-b border-border bg-red-50">
              <span className="text-xs font-semibold uppercase tracking-widest text-red-700" data-testid="text-selected-count">
                {selectedIds.size} selected
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSelectedIds(new Set())}
                  className="text-xs border border-border bg-background px-3 py-1.5 hover:bg-secondary transition-colors"
                  data-testid="button-clear-selection"
                >
                  Clear
                </button>
                <button
                  onClick={handleBulkDelete}
                  disabled={bulkDeleteMutation.isPending}
                  className="flex items-center gap-1.5 text-xs border border-red-600 bg-red-600 text-white px-3 py-1.5 hover:bg-red-700 transition-colors disabled:opacity-50"
                  data-testid="button-bulk-delete"
                >
                  <Trash2 className="w-3.5 h-3.5" /> {bulkDeleteMutation.isPending ? "Deleting…" : `Delete ${selectedIds.size} selected`}
                </button>
              </div>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="px-4 py-3 w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all articles"
                      data-testid="checkbox-select-all"
                      className="h-4 w-4 cursor-pointer accent-foreground"
                      checked={visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id))}
                      ref={(el) => { if (el) el.indeterminate = visibleIds.some((id) => selectedIds.has(id)) && !visibleIds.every((id) => selectedIds.has(id)); }}
                      onChange={(e) => {
                        setSelectedIds((prev) => {
                          const next = new Set(prev);
                          if (e.target.checked) visibleIds.forEach((id) => next.add(id));
                          else visibleIds.forEach((id) => next.delete(id));
                          return next;
                        });
                      }}
                    />
                  </th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground">ID</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground">Barcode</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground">Image</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground">Name</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground">Category</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground text-right">SP (₹)</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground text-right">Cost (₹)</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground text-right">Margin</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground">Size</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground">Created</th>
                  <th className="px-4 py-3 text-[10px] uppercase tracking-widest font-semibold text-muted-foreground">Action</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const filtered = filteredProducts;
                  if (filtered.length === 0) {
                    return (
                      <tr>
                        <td colSpan={12} className="px-4 py-8 text-center text-muted-foreground">
                          {products && products.length > 0 ? "No articles match your search." : "No articles yet. Click \"Add Article\" to create one."}
                        </td>
                      </tr>
                    );
                  }
                  return filtered.flatMap((p) => {
                    const sp = Number(p.price || 0);
                    const cost = Number(p.costPrice || 0);
                    const marginAmt = sp - cost;
                    const marginPct = sp > 0 && cost > 0 ? Math.round((marginAmt / sp) * 100) : 0;
                    const sizes = Array.isArray(p.sizes) && p.sizes.length > 0 ? (p.sizes as string[]) : [""];
                    const sizeBarcodes = ((p as any).sizeBarcodes ?? {}) as Record<string, string>;
                    return sizes.map((s, idx) => {
                      const sizeCode = s
                        ? (sizeBarcodes[s] || (p.barcode ? `${p.barcode}-${s.toUpperCase().replace(/[^A-Z0-9]/g, "") || "OS"}` : ""))
                        : (p.barcode || "");
                      return (
                        <tr key={`${p.id}-${s || "default"}`} className={cn("border-b border-border/50 hover:bg-secondary/30", selectedIds.has(p.id) && "bg-secondary/40")} data-testid={`row-article-${p.id}-${idx}`}>
                          <td className="px-4 py-3">
                            {idx === 0 && (
                              <input
                                type="checkbox"
                                aria-label={`Select ${p.name}`}
                                data-testid={`checkbox-select-${p.id}`}
                                className="h-4 w-4 cursor-pointer accent-foreground"
                                checked={selectedIds.has(p.id)}
                                onChange={(e) => {
                                  setSelectedIds((prev) => {
                                    const next = new Set(prev);
                                    if (e.target.checked) next.add(p.id); else next.delete(p.id);
                                    return next;
                                  });
                                }}
                              />
                            )}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">#{p.id}</td>
                          <td className="px-4 py-3 font-mono text-xs">{sizeCode || "—"}</td>
                          <td className="px-4 py-3">
                            {p.imageUrl ? (
                              <img src={p.imageUrl} alt={p.name} className="w-10 h-10 object-cover border border-border" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                            ) : (
                              <div className="w-10 h-10 bg-secondary border border-border flex items-center justify-center">
                                <ImageIcon className="w-4 h-4 text-muted-foreground" />
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 font-medium">{p.name}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{p.category} / {p.subcategory}</td>
                          <td className="px-4 py-3 text-right">₹{sp.toLocaleString("en-IN")}</td>
                          <td className="px-4 py-3 text-right text-muted-foreground">₹{cost.toLocaleString("en-IN")}</td>
                          <td className="px-4 py-3 text-right">
                            {cost > 0 ? (
                              <span className={cn("text-xs font-semibold", marginPct >= 40 ? "text-green-600" : marginPct >= 20 ? "text-amber-500" : "text-red-500")}>
                                ₹{marginAmt.toLocaleString("en-IN")} <span className="text-muted-foreground font-normal">({marginPct}%)</span>
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-semibold text-xs">{s || "—"}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap" data-testid={`text-created-${p.id}`}>
                            {idx === 0 ? ((p as any).createdAt ? new Date((p as any).createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—") : ""}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <button onClick={() => setEditProduct(p)}
                                className="flex items-center gap-1.5 text-xs border border-border px-3 py-1.5 hover:bg-secondary transition-colors"
                                data-testid={`button-edit-${p.id}`}>
                                <Pencil className="w-3.5 h-3.5" /> Edit
                              </button>
                              {p.barcode && (
                                <button onClick={() => setBarcodeProduct(p)}
                                  className="flex items-center gap-1.5 text-xs border border-border px-3 py-1.5 hover:bg-secondary transition-colors"
                                  data-testid={`button-barcode-${p.id}`}>
                                  <Barcode className="w-3.5 h-3.5" /> Barcode
                                </button>
                              )}
                              <button onClick={() => handleDelete(p)}
                                disabled={deleteMutation.isPending}
                                className="flex items-center gap-1.5 text-xs border border-red-600 text-red-600 px-3 py-1.5 hover:bg-red-600 hover:text-white transition-colors disabled:opacity-50"
                                data-testid={`button-delete-${p.id}`}>
                                <Trash2 className="w-3.5 h-3.5" /> Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    });
                  });
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {barcodeProduct && (
        <BarcodeModal product={barcodeProduct} onClose={() => setBarcodeProduct(null)} />
      )}
      {editProduct && (
        <EditProductModal product={editProduct} onClose={() => setEditProduct(null)} />
      )}
      {showCsvImport && (
        <CsvImportModal onClose={() => setShowCsvImport(false)} />
      )}
      {showDemoConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => !seedDemoMutation.isPending && setShowDemoConfirm(false)}>
          <div className="bg-background border border-border w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between mb-4">
              <h3 className="text-sm font-bold uppercase tracking-widest">Restore Demo Catalogue</h3>
              <button onClick={() => !seedDemoMutation.isPending && setShowDemoConfirm(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-muted-foreground mb-2">
              This adds a curated set of demo products (with valid EAN-13 and per-size barcodes) to your catalogue.
            </p>
            <p className="text-sm text-muted-foreground mb-4">
              It is safe and additive — your existing articles are never deleted or overwritten. Any demo product that already exists (matched by name) is skipped.
            </p>
            {demoError && (
              <div className="flex items-center gap-2 text-xs text-destructive mb-4">
                <AlertCircle className="w-3 h-3" /> {demoError}
              </div>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setShowDemoConfirm(false)}
                disabled={seedDemoMutation.isPending}
                className="px-4 py-2 text-xs uppercase tracking-widest font-semibold border border-border hover:bg-secondary transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={() => seedDemoMutation.mutate()}
                disabled={seedDemoMutation.isPending}
                data-testid="button-confirm-restore-demo"
                className="flex items-center gap-2 px-4 py-2 text-xs uppercase tracking-widest font-semibold bg-foreground text-background hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {seedDemoMutation.isPending ? <><Loader2 className="w-4 h-4 animate-spin" /> Restoring…</> : <>Restore</>}
              </button>
            </div>
          </div>
        </div>
      )}
      {demoResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setDemoResult(null)}>
          <div className="bg-background border border-border w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 mb-4">
              <CheckCircle2 className="w-5 h-5 text-green-600" />
              <h3 className="text-sm font-bold uppercase tracking-widest">Demo Catalogue Restored</h3>
            </div>
            <p className="text-sm text-muted-foreground mb-1" data-testid="text-demo-created">
              {demoResult.created} product{demoResult.created === 1 ? "" : "s"} added.
            </p>
            <p className="text-sm text-muted-foreground mb-4" data-testid="text-demo-skipped">
              {demoResult.skipped} already existed and {demoResult.skipped === 1 ? "was" : "were"} skipped.
            </p>
            <div className="flex items-center justify-end">
              <button
                onClick={() => setDemoResult(null)}
                className="px-4 py-2 text-xs uppercase tracking-widest font-semibold bg-foreground text-background hover:opacity-90 transition-opacity"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
