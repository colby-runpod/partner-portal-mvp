import Link from "next/link";
import { PageHeader } from "@/components/ui";
import type { SearchHit } from "@/lib/types";

const kindLabel: Record<SearchHit["kind"], string> = {
  partner: "Partner",
  deal: "Deal",
  application: "Application",
  resource: "Resource",
  note: "Note",
};

export function SearchResults({ query, hits }: { query: string; hits: SearchHit[] }) {
  const term = query.trim();
  return (
    <>
      <PageHeader
        kicker="Search"
        title={term ? `Results for “${term}”` : "Search"}
        lede="Partners only see their own deals, shared notes, and resources they are eligible for."
      />
      {term.length < 2 ? <section className="card"><p className="empty">Type at least two characters.</p></section> : null}
      {term.length >= 2 && hits.length === 0 ? <section className="card"><p className="empty">No matches.</p></section> : null}
      {hits.length ? (
        <section className="card">
          {hits.map((hit) => (
            <Link key={`${hit.kind}-${hit.href}-${hit.detail}`} href={hit.href} className="attention">
              <strong>{hit.title}</strong>
              <span>{kindLabel[hit.kind]} · {hit.detail}</span>
            </Link>
          ))}
        </section>
      ) : null}
    </>
  );
}
