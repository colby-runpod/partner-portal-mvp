import Link from "next/link";
import { getSettings, listCommissions, listRevenue, reconcile } from "@/lib/domain";
import { formatWhen, money, rateLabel } from "@/lib/format";
import { Badge, PageHeader } from "@/components/ui";

export const metadata = { title: "Outcomes" };

export default function OutcomesPage() {
  const settings = getSettings();
  const check = reconcile();
  const revenue = listRevenue();
  const commissions = listCommissions();
  return (
    <>
      <PageHeader
        kicker="LP-04 · IR-03"
        title="Attributable outcomes"
        lede="Each revenue event belongs to one partner. Sourced referral commission is calculated for verification. Payouts are off."
      />
      <div className={`callout ${check.ok ? "good" : "bad"}`}>
        <strong>{check.ok ? "Reconciliation passed" : "Reconciliation needs attention"}</strong>
        <p>
          {check.sourcedRevenueEvents} sourced revenue events and {check.commissionLines} commission lines.
          Influenced commission lines: {check.influencedRevenueWithCommission}.
          Overlapping protections: {check.overlappingProtections.length ? check.overlappingProtections.join(", ") : "none"}.
          Payouts {check.payoutsEnabled ? "enabled" : "disabled"}.
          Net revenue {money(check.netRevenueCents)} · net commission {money(check.netCommissionCents)} at {rateLabel(settings.referralRateBps)}.
        </p>
      </div>
      <div className="split even">
        <section className="card">
          <h2>Revenue ledger</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Partner</th><th>Customer</th><th>Ref</th><th>Amount</th><th>When</th></tr>
              </thead>
              <tbody>
                {revenue.map((event) => (
                  <tr key={event.id}>
                    <td>{event.partnerName}</td>
                    <td><Link href={`/admin/deals/${event.dealId}`}>{event.customerName}</Link></td>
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
          <h2>Commission lines</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Partner</th><th>Status</th><th>Amount</th></tr>
              </thead>
              <tbody>
                {commissions.map((line) => (
                  <tr key={line.id}>
                    <td>{line.partnerName}<div className="muted">{line.customerName}</div></td>
                    <td><Badge value={line.status} /></td>
                    <td>{money(line.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
