import Link from "next/link";
import { listDeals } from "@/lib/domain";
import { daysUntil, money, protectionPhrase } from "@/lib/format";
import { Badge, Filters, PageHeader } from "@/components/ui";

export const metadata = { title: "Deals" };

const options = [
  { id: "all", label: "All" },
  { id: "in_review", label: "Needs review" },
  { id: "approved", label: "Protected" },
  { id: "expired", label: "Expired" },
  { id: "won", label: "Won" },
  { id: "rejected", label: "Rejected" },
  { id: "lost", label: "Lost" },
];

export default async function DealsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const deals = listDeals(status && status !== "all" ? { status } : undefined).slice().sort((a, b) => {
    const rank: Record<string, number> = { in_review: 0, submitted: 0, approved: 1, won: 2, expired: 3, rejected: 4, lost: 5 };
    const left = (rank[a.status] ?? 9) - (rank[b.status] ?? 9);
    if (left !== 0) return left;
    return (daysUntil(a.protectionExpiresAt) ?? 9999) - (daysUntil(b.protectionExpiresAt) ?? 9999);
  });
  return (
    <>
      <PageHeader
        kicker="Review"
        title="Deal registration"
        lede="Customer domain is the match key. One partner can hold protection. Conflicts and existing-customer cases stay in this queue."
      />
      <Filters base="/admin/deals" current={status} options={options} />
      {deals.length === 0 ? <section className="card"><p className="empty">No deals in this view.</p></section> : null}
      {deals.length ? <div className="table-wrap card">
        <table>
          <thead>
            <tr>
              <th>Customer</th>
              <th>Partner</th>
              <th>Value</th>
              <th>Attribution</th>
              <th>Status</th>
              <th>Protection</th>
            </tr>
          </thead>
          <tbody>
            {deals.map((deal) => (
              <tr key={deal.id}>
                <td>
                  <Link href={`/admin/deals/${deal.id}`}>{deal.customerName}</Link>
                  <div className="mono">{deal.customerDomain}</div>
                </td>
                <td>{deal.partnerName}</td>
                <td>{money(deal.estimatedValueCents)}</td>
                <td><Badge value={deal.attribution} /></td>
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
