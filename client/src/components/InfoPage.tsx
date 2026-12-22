import type { ReactNode } from "react";
import { usePageMeta } from "@/hooks/use-page-meta";

export type InfoSection = { title: string; body: ReactNode[] };

/** Plain text page used for Contact, Terms and Shipping. */
export function InfoPage({ title, description, updated, sections }: { title: string; description: string; updated?: string; sections: InfoSection[] }) {
  usePageMeta({ title: `${title} — BESTA`, description });
  return (
    <div className="min-h-screen bg-background pt-28 pb-20">
      <div className="container mx-auto px-4 md:px-6 max-w-3xl">
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight mb-2">{title}</h1>
        {updated && <p className="text-sm text-muted-foreground">Last updated: {updated}</p>}
        <div className="space-y-10 mt-10">
          {sections.map((section) => (
            <section key={section.title}>
              <h2 className="text-sm font-bold uppercase tracking-widest mb-3">{section.title}</h2>
              <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">
                {section.body.map((p, i) => <p key={i}>{p}</p>)}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
