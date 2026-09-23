import { notFound } from "next/navigation";
import { canRegisterDeals, canWriteNotes } from "@/lib/access";
import { requirePartner } from "@/lib/auth";
import { getDeal, listNotes, partnerDealRevenue } from "@/lib/domain";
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
  const totals = partnerDealRevenue(id);
  const notes = listNotes("deal", id, "partner");
  const days = daysUntil(deal.protectionExpiresAt);
  return (
    <>
      <PageHeader kicker={deal.customerDomain} title={deal.customerName} lede={deal.title} action={<Badge value={deal.status} />} />
      {deal.conflict ? (
        <Callout tone="bad" title="Another partner holds this domain">
          Protection is already active through {formatWhen(deal.conflict.protectionExpiresAt)}. Runpod cannot approve a second claim while that window is open.
        </Callout>
      ) : null}
      {deal.attribution === "influenced" ? (
        <Callout tone="warn" title="Influenced registration">
          This does not earn referral commission, even if the domain is protected.
        </Callout>
      ) : null}
      <section className="grid-stats">
        <article className="stat"><span>Estimated value</span><b>{money(deal.estimatedValueCents)}</b></article>
        <article className="stat"><span>Recognized revenue</span><b>{money(totals.revenueCents)}</b></article>
        <article className="stat"><span>Commission in verification</span><b>{money(totals.commissionCents)}</b></article>
        <article className="stat"><span>Protection</span><b>{deal.status === "approved" && days !== null && days >= 0 ? `${days} days left` : formatWhen(deal.protectionExpiresAt)}</b></article>
      </section>
      <section className="card">
        <h2>Registration</h2>
        <DealFacts deal={deal} />
        {deal.decisionReason ? <p>{deal.decisionReason}</p> : <p className="muted">Waiting on a partnerships decision.</p>}
        <p className="muted">Commission figures are for verification. They are not a payout.</p>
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
