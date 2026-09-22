import Link from "next/link";
import { attentionItems } from "@/lib/domain";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Attention" };

const groups = [
  ["conflict", "Competing claims"],
  ["protection", "Protection ending"],
  ["agreement", "Agreement reviews"],
  ["onboarding", "Onboarding still open"],
  ["health", "Health"],
] as const;

export default function AttentionPage() {
  const items = attentionItems();
  return (
    <>
      <PageHeader
        kicker="Partnerships"
        title="Attention"
        lede="Open work that needs a person: conflicts, protection windows inside 30 days, agreement reviews, unfinished onboarding, and partners on watch. Nothing here sends an email."
      />
      {items.length === 0 ? (
        <section className="card"><p className="empty">Nothing needs attention.</p></section>
      ) : null}
      {groups.map(([kind, title]) => {
        const group = items.filter((item) => item.kind === kind);
        if (!group.length) return null;
        return (
          <section className="card" key={kind}>
            <h2>{title}</h2>
            {group.map((item) => (
              <Link key={item.id} href={item.href} className={`attention tone-${item.tone}`}>
                <strong>{item.title}</strong>
                <span>{item.detail}</span>
              </Link>
            ))}
          </section>
        );
      })}
    </>
  );
}
