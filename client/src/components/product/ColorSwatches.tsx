import type { ProductColor } from "@shared/schema";
import { cn } from "@/lib/utils";

interface Props {
  colors: ProductColor[];
  activeIdx: number;
  onSelect: (idx: number) => void;
  size?: "sm" | "md";
  showLabel?: boolean;
  testIdPrefix?: string;
}

const isLight = (hex: string) => {
  const h = hex.replace("#", "");
  if (h.length !== 6) return false;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 200;
};

export function ColorSwatches({ colors, activeIdx, onSelect, size = "sm", showLabel = false, testIdPrefix = "swatch" }: Props) {
  if (!colors?.length) return null;
  const dim = size === "md" ? "w-6 h-6" : "w-4 h-4";
  return (
    <div className="flex items-center gap-2 flex-wrap">
      {colors.map((c, i) => {
        const active = i === activeIdx;
        return (
          <button
            key={`${c.color}-${i}`}
            type="button"
            onClick={(e) => { e.stopPropagation(); onSelect(i); }}
            onMouseEnter={() => onSelect(i)}
            aria-label={`Color: ${c.color}`}
            aria-pressed={active}
            data-testid={`${testIdPrefix}-${c.color.toLowerCase().replace(/\s+/g, "-")}`}
            className={cn(
              "rounded-full transition-all ring-offset-2 ring-offset-background border",
              dim,
              active ? "ring-2 ring-foreground" : "ring-0",
              isLight(c.hex) ? "border-border" : "border-transparent",
            )}
            style={{ backgroundColor: c.hex }}
          />
        );
      })}
      {showLabel && colors[activeIdx] && (
        <span data-testid={`${testIdPrefix}-label`} className="text-xs text-muted-foreground ml-1">{colors[activeIdx].color}</span>
      )}
    </div>
  );
}
