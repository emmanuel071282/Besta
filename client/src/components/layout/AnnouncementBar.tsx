import { Link } from "wouter";

const MESSAGES = [
  { text: "New drops every week", href: "/category/Ladies" },
  { text: "10-day returns, 30-day exchange", href: "/exchange-policy" },
  { text: "Free doorstep return pickup", href: "/exchange-policy" },
  { text: "Shop online or at a BESTA store near you", href: "/store-locator" },
];

/**
 * Thin strip pinned above the navbar. Its height is the CSS variable
 * --besta-strip-h, which the navbar and the storefront layout use to offset themselves.
 */
export function AnnouncementBar() {
  const items = [...MESSAGES, ...MESSAGES];
  return (
    <div
      data-testid="announcement-bar"
      className="fixed top-0 inset-x-0 z-[51] bg-foreground text-background overflow-hidden"
      style={{ height: "var(--besta-strip-h)" }}
    >
      <div className="flex h-full items-center whitespace-nowrap animate-marquee w-max">
        {items.map((m, i) => (
          <Link
            key={i}
            href={m.href}
            className="px-8 text-[11px] uppercase tracking-[0.2em] font-medium hover:text-background/70 transition-colors flex items-center gap-8"
            aria-hidden={i >= MESSAGES.length ? true : undefined}
            tabIndex={i >= MESSAGES.length ? -1 : undefined}
          >
            {m.text}
            <span className="text-brand">✦</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
