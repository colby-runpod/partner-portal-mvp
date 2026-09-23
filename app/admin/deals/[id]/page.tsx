import Link from "next/link";
import { notFound } from "next/navigation";
import { addRefund, addRevenue, reviewDeal } from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { getDeal, getPartner, listAdmins, listCommissions, listEvents, listNotes, listRevenue, partnerDealRevenue, ruleForPartnerType } from "@/lib/domain";
import { OwnerForm } from "@/components/owner-form";
import { DealEditForm } from "@/components/deal-edit-form";
import { DealFacts } from "@/components/deal-facts";
import { NotesPanel } from "@/components/notes-panel";
import { formatWhen, money, rateLabel } from "@/lib/format";
import { Badge, Callout, PageHeader, Timeline } from "@/components/ui";

export const metadata = { title: "Deal" };

export default async function DealDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAdmin();
  const { id } = await params;
  const deal = getDeal(id);
  if (!deal) notFound();
  const totals = partnerDealRevenue(id);
  const revenue = listRevenue().filter((event) => event.dealId === id);
  const commissions = listCommissions().filter((line) => line.dealId === id);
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
          {rule.protectionApplies
            ? "Approval can still protect the domain. It does not create referral commission."
            : `${rule.title} does not take customer-domain protection, and influenced work does not earn a referral fee.`}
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
        <article className="stat"><span>Recognized revenue</span><b>{money(totals.revenueCents)}</b></article>
        <article className="stat"><span>Commission to verify</span><b>{money(totals.commissionCents)}</b></article>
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
                  <button type="submit" name="decision" value="rejected" className="danger">Reject</button>
                ) : null}
                <button type="submit" name="decision" value="lost" className="secondary">Mark lost</button>
              </div>
            </form>
          ) : deal.status === "approved" ? (
            <form action={reviewDeal}>
              <input type="hidden" name="id" value={deal.id} />
              <label className="field">
                <span>Loss reason</span>
                <textarea name="reason" required />
              </label>
              <button type="submit" name="decision" value="lost" className="secondary">Mark lost</button>
            </form>
          ) : (
            <p className="muted">This deal is closed for protection changes.</p>
          )}
          {deal.attribution === "influenced" ? (
            <p className="muted">Influenced deals can record revenue later, but they do not earn referral commission.</p>
          ) : null}
        </section>
      </div>
      <div className="split even">
        <section className="card">
          <h2>Revenue</h2>
          <p className="muted">Recording revenue marks the deal won and, for sourced deals, calculates commission for verification. Nothing is paid.</p>
          {["approved", "won"].includes(deal.status) ? (
            <form action={addRevenue}>
              <input type="hidden" name="id" value={deal.id} />
              <label className="field">
                <span>Recognized amount (USD)</span>
                <input name="amount" placeholder="18400" />
              </label>
              <button type="submit">Record revenue</button>
            </form>
          ) : <p className="muted">Approve the deal before recognizing revenue.</p>}
          {deal.status === "won" ? (
            <form action={addRefund} style={{ marginTop: 16 }}>
              <input type="hidden" name="id" value={deal.id} />
              <label className="field">
                <span>Refund amount (USD)</span>
                <input name="amount" placeholder="2400" />
              </label>
              <button className="secondary" type="submit">Record refund</button>
            </form>
          ) : null}
          <div className="table-wrap">
            <table>
              <tbody>
                {revenue.map((event) => (
                  <tr key={event.id}>
                    <td>{event.kind}</td>
                    <td className="mono">{event.externalRef}</td>
                    <td>{money(event.amountCents)}</td>
                    <td>{formatWhen(event.occurredAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="card">
          <h2>Commission verification</h2>
          <p className="muted">Lines stay in pending verification or reversed. There is no paid status.</p>
          <div className="table-wrap">
            <table>
              <tbody>
                {commissions.map((line) => (
                  <tr key={line.id}>
                    <td><Badge value={line.status} /></td>
                    <td>{rateLabel(line.rateBps)}</td>
                    <td>{money(line.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {commissions.map((line) => <p key={`${line.id}-note`} className="muted">{line.note}</p>)}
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
      <DealEditForm deal={deal} lockIdentity={deal.status === "approved" || deal.status === "won"} showHubspot />
      <section className="card">
        <h2>History</h2>
        <Timeline events={events} />
      </section>
    </>
  );
}
