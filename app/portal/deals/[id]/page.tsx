import { notFound } from "next/navigation";
import { canRegisterDeals, canWriteNotes } from "@/lib/access";
import { requirePartner } from "@/lib/auth";
import { getDeal, listNotes } from "@/lib/domain";
import { daysUntil, formatWhen, money } from "@/lib/format";
import { NotesPanel } from "@/components/notes-panel";
import { DealEditForm } from "@/components/deal-edit-form";
import { DealFacts } from "@/components/deal-facts";
import { Badge, Callout, PageHeader } from "@/components/ui";

export const metadata = { title: "Deal" };

export default async function PortalDealPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePartner();
  const { id } = await params;
  const deal = getDeal(id, user.partnerOrgId!);
  if (!deal) notFound();
  const notes = listNotes("deal", id, "partner");
  const days = daysUntil(deal.protectionExpiresAt);
  return (
    <>
      <PageHeader kicker={deal.customerDomain} title={deal.customerName} lede={deal.title} action={<Badge value={deal.status} />} />
      {deal.conflict ? (
        <Callout tone="bad" title="Runpod already has this account">
          Protection is already active through {formatWhen(deal.conflict.protectionExpiresAt)}. Runpod cannot approve a second claim while that window is open. The other partner is not named here.
        </Callout>
      ) : null}
      {deal.existingCustomer === "yes" ? (
        <Callout tone="warn" title="You marked this as an existing Runpod customer">
          Partnerships confirms that before a decision. If Runpod already has the account, the registration can be declined without naming another partner.
        </Callout>
      ) : null}
      <section className="grid-stats">
        <article className="stat"><span>Estimated value</span><b>{money(deal.estimatedValueCents)}</b></article>
        <article className="stat"><span>Status</span><b>{deal.status === "approved" ? "Approved" : deal.status === "in_review" ? "In review" : deal.status}</b></article>
        <article className="stat"><span>Protection</span><b>{deal.status === "approved" && days !== null && days >= 0 ? `${days} days left` : formatWhen(deal.protectionExpiresAt)}</b></article>
      </section>
      <section className="card">
        <h2>Registration</h2>
        <DealFacts deal={deal} />
        {deal.decisionReason ? <p>{deal.decisionReason}</p> : <p className="muted">Waiting on a partnerships decision.</p>}
      </section>
      <NotesPanel
        notes={notes}
        entityType="deal"
        entityId={deal.id}
        returnTo={`/portal/deals/${deal.id}`}
        allowInternal={false}
        editorId={user.id}
        canWrite={canWriteNotes(user.role)}
      />
      {canRegisterDeals(user.role) && ["in_review", "submitted"].includes(deal.status) ? (
        <DealEditForm deal={deal} lockIdentity={false} showHubspot={false} />
      ) : null}
    </>
  );
}
