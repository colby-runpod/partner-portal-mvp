import Link from "next/link";
import { notFound } from "next/navigation";
import { reviewDeal } from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { getDeal, getPartner, listAdmins, listEvents, listNotes, ruleForPartnerType } from "@/lib/domain";
import { OwnerForm } from "@/components/owner-form";
import { DealEditForm } from "@/components/deal-edit-form";
import { DealFacts } from "@/components/deal-facts";
import { NotesPanel } from "@/components/notes-panel";
import { formatWhen, money } from "@/lib/format";
import { Badge, Callout, PageHeader, Timeline } from "@/components/ui";

export const metadata = { title: "Deal" };

export default async function DealDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAdmin();
  const { id } = await params;
  const deal = getDeal(id);
  if (!deal) notFound();
  const events = listEvents("deal", id);
  const notes = listNotes("deal", id, "admin");
  const canReview = deal.status === "in_review" || deal.status === "submitted" || deal.status === "expired";
  const rule = ruleForPartnerType(getPartner(deal.partnerOrgId)?.partnerType ?? "referral");
  const admins = listAdmins();
  return (
    <>
      <PageHeader
        kicker={deal.partnerName}
        title={deal.customerName}
        lede={deal.title}
        action={<Badge value={deal.status} />}
      />
      {deal.conflict ? (
        <Callout tone="bad" title="Competing claim">
          {deal.conflict.partnerName} already holds protection on {deal.customerDomain} through {formatWhen(deal.conflict.protectionExpiresAt)}. This claim cannot be approved while that window is open.{" "}
          <Link href={`/admin/deals/${deal.conflict.dealId}`}>View the protected deal</Link>.
        </Callout>
      ) : null}
      {deal.existingCustomer === "yes" ? (
        <Callout tone="warn" title="Partner marked this as an existing Runpod customer">
          Confirm that before approving protection. Existing direct customers are not eligible.
        </Callout>
      ) : null}
      {deal.attribution === "influenced" ? (
        <Callout tone="warn" title="Influenced registration">
          Approval can still protect the domain if the type uses protection. This evaluation does not calculate a fee.
        </Callout>
      ) : null}
      {deal.status === "expired" ? (
        <Callout tone="warn" title="Protection ended">
          The customer domain can be approved again if no other partner holds an active window.
        </Callout>
      ) : null}
      <section className="grid-stats">
        <article className="stat"><span>Estimated value</span><b>{money(deal.estimatedValueCents)}</b></article>
        <article className="stat"><span>Attribution</span><b>{deal.attribution === "sourced" ? "Sourced" : "Influenced"}</b></article>
        <article className="stat"><span>Existing customer</span><b>{deal.existingCustomer === "yes" ? "Yes" : deal.existingCustomer === "no" ? "No" : "Not captured"}</b></article>
        <article className="stat"><span>Protection</span><b>{deal.protectionExpiresAt ? formatWhen(deal.protectionExpiresAt) : "Starts if approved"}</b></article>
      </section>
      <div className="split">
        <section className="card">
          <h2>Registration</h2>
          <DealFacts deal={deal} partnerHref={`/admin/partners/${deal.partnerOrgId}`} />
          {deal.decisionReason ? <p>{deal.decisionReason}</p> : null}
          <OwnerForm entity="deal" id={deal.id} ownerUserId={deal.ownerUserId} admins={admins} returnTo={`/admin/deals/${deal.id}`} />
        </section>
        <section className="card">
          <h2>Decision</h2>
          <p className="muted">{rule.title}. {rule.context}</p>
          {canReview ? (
            <form action={reviewDeal}>
              <input type="hidden" name="id" value={deal.id} />
              <label className="field">
                <span>Reason</span>
                <textarea name="reason" placeholder="Required for rejection or loss" />
              </label>
              {deal.conflict ? (
                <p className="muted">Approval stays closed until the other partner’s protection ends.</p>
              ) : null}
              <div className="form-actions">
                {deal.conflict ? null : (
                  <button type="submit" name="decision" value="approved">{rule.protectionApplies ? `Approve for ${rule.protectionDays} days` : "Approve without domain protection"}</button>
                )}
                {deal.status !== "expired" ? (
                  <button type="submit" name="decision" value="rejected" className="danger">Decline</button>
                ) : null}
              </div>
            </form>
          ) : (
            <p className="muted">This deal already has a decision. The partner sees the approved status and stage.</p>
          )}
        </section>
      </div>
      <NotesPanel
        notes={notes}
        entityType="deal"
        entityId={deal.id}
        returnTo={`/admin/deals/${deal.id}`}
        allowInternal
        editorId={user.id}
      />
      <DealEditForm deal={deal} lockIdentity={deal.status === "approved" || deal.status === "won"} showHubspot={false} />
      <section className="card">
        <h2>History</h2>
        <Timeline events={events} />
      </section>
    </>
  );
}
