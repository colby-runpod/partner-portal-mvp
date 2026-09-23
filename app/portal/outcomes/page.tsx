import Link from "next/link";
import { requirePartner } from "@/lib/auth";
import { getPartner, listCommissions, listRevenue, ruleForPartnerType } from "@/lib/domain";
import { formatWhen, money } from "@/lib/format";
import { Badge, PageHeader } from "@/components/ui";

export const metadata = { title: "Outcomes" };

export default async function PortalOutcomesPage() {
  const user = await requirePartner();
  const rule = ruleForPartnerType(getPartner(user.partnerOrgId!)?.partnerType ?? "referral");
  const revenue = listRevenue(user.partnerOrgId!);
  const commissions = listCommissions(user.partnerOrgId!);
  const net = revenue.reduce((sum, event) => sum + event.amountCents, 0);
  const commission = commissions.reduce((sum, line) => sum + line.amountCents, 0);
  return (
    <>
      <PageHeader
        kicker="IR-03"
        title="Your outcomes"
        lede={`${rule.title}. ${rule.rateKind === "revenue_share" ? "Revenue share" : rule.rateKind === "referral" ? "Referral commission" : "No standard rate"} is for verification on your organization only. It is not a payout.`}
      />
      <section className="grid-stats">
        <article className="stat"><span>Recognized revenue</span><b>{money(net)}</b></article>
        <article className="stat"><span>Commission to verify</span><b>{money(commission)}</b></article>
      </section>
      <section className="card">
        <h2>Ledger</h2>
        {revenue.length === 0 ? <p className="empty">No recognized revenue yet.</p> : null}
        <div className="table-wrap">
          <table>
            <tbody>
              {revenue.map((event) => (
                <tr key={event.id}>
                  <td><Link href={`/portal/deals/${event.dealId}`}>{event.customerName}</Link></td>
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
        <h2>Commission</h2>
        {commissions.length === 0 ? <p className="empty">No commission lines.</p> : null}
        {commissions.map((line) => (
          <p key={line.id}>
            <Badge value={line.status} /> <Link href={`/portal/deals/${line.dealId}`}>{money(line.amountCents)}</Link>
            <span className="muted"> · {line.note}</span>
          </p>
        ))}
      </section>
    </>
  );
}
