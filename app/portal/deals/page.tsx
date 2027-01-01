import Link from "next/link";
import { canRegisterDeals } from "@/lib/access";
import { requirePartner } from "@/lib/auth";
import { getPartner, listDeals, ruleForPartnerType } from "@/lib/domain";
import { daysUntil, money, protectionPhrase } from "@/lib/format";
import { Badge, PageHeader } from "@/components/ui";

export const metadata = { title: "Deals" };

export default async function PortalDealsPage() {
  const user = await requirePartner();
  const rule = ruleForPartnerType(getPartner(user.partnerOrgId!)?.partnerType ?? "referral");
  const deals = listDeals({ partnerOrgId: user.partnerOrgId! }).slice().sort(byUrgency);
  return (
    <>
      <PageHeader
        kicker="Referral"
        title="Your deals"
        lede={`${rule.title}. ${rule.protectionApplies ? `${rule.protectionDays} days of customer-domain protection after approval.` : "No domain protection."}`}
        action={canRegisterDeals(user.role) ? <Link className="button" href="/portal/deals/new">Register a deal</Link> : undefined}
      />
      {deals.length === 0 ? (
        <section className="card">
          <p className="empty">No registrations yet.</p>
          {canRegisterDeals(user.role) ? <Link className="button" href="/portal/deals/new">Register a deal</Link> : <p className="muted">A company admin or member registers a customer.</p>}
        </section>
      ) : null}
      {deals.length ? <div className="table-wrap card">
        <table>
          <thead>
            <tr>
              <th>Customer</th>
              <th>Value</th>
              <th>Status</th>
              <th>Protection</th>
            </tr>
          </thead>
          <tbody>
            {deals.map((deal) => (
              <tr key={deal.id}>
                <td>
                  <Link href={`/portal/deals/${deal.id}`}>{deal.customerName}</Link>
                  <div className="mono">{deal.customerDomain}</div>
                </td>
                <td>{money(deal.estimatedValueCents)}</td>
                <td>
                  <Badge value={deal.status} />
                  {deal.conflict ? <div className="badge bad">Conflict</div> : null}
                </td>
                <td>{protectionPhrase(deal.protectionExpiresAt, deal.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div> : null}
    </>
  );
}

function byUrgency(a: { status: string; protectionExpiresAt: string | null }, b: { status: string; protectionExpiresAt: string | null }) {
  const rank: Record<string, number> = { in_review: 0, submitted: 0, approved: 1, won: 2, expired: 3, rejected: 4, lost: 5 };
  const left = (rank[a.status] ?? 9) - (rank[b.status] ?? 9);
  if (left !== 0) return left;
  return (daysUntil(a.protectionExpiresAt) ?? 9999) - (daysUntil(b.protectionExpiresAt) ?? 9999);
}
