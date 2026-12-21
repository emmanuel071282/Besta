import { Link } from "wouter";
import { usePageMeta } from "@/hooks/use-page-meta";

export default function NotFound({ title = "Page not found" }: { title?: string }) {
  usePageMeta({ title: `${title} — BESTA` });
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4 pt-28 pb-20">
      <h1 className="text-3xl md:text-4xl font-display font-bold tracking-tighter mb-3">{title}</h1>
      <p className="text-muted-foreground mb-8">It may have moved or sold out.</p>
      <Link href="/" className="inline-block bg-foreground text-background px-8 py-3.5 text-xs uppercase tracking-widest font-semibold">Continue shopping</Link>
    </div>
  );
}
