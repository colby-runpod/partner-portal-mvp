import Link from "next/link";
import { listPartners } from "@/lib/domain";
import { reviewUrgency, label, formatDate } from "@/lib/format";
import { Badge, PageHeader } from "@/components/ui";

export const metadata = { title: "Partners" };

export default function PartnersPage() {
  const partners = listPartners();
  return (
    <>
      <PageHeader
        kicker="PF-01"
        title="Partner organizations"
        lede="Type, motion, lifecycle, status, tier, and certification stay independent. Agreement review dates are tracked here; renewal automation is not."
      />
      <div className="table-wrap card">
        <table>
          <thead>
            <tr>
              <th>Partner</th>
              <th>Lifecycle</th>
              <th>Tier</th>
              <th>Status</th>
              <th>Agreement</th>
              <th>Review</th>
              <th>Owner</th>
            </tr>
          </thead>
          <tbody>
            {partners.map((partner) => {
              const urgency = reviewUrgency(partner.agreementReviewOn);
              return (
                <tr key={partner.id}>
                  <td>
                    <Link href={`/admin/partners/${partner.id}`}>{partner.name}</Link>
                    <div className="mono">{partner.domain}</div>
                  </td>
                  <td><Badge value={partner.lifecycle} /></td>
                  <td><Badge value={partner.tier} /></td>
                  <td><Badge value={partner.status} /></td>
                  <td><Badge value={partner.agreementStatus} /></td>
                  <td>
                    {formatDate(partner.agreementReviewOn)}
                    {urgency === "soon" ? <div className="badge warn">Due soon</div> : null}
                    {urgency === "overdue" ? <div className="badge bad">Overdue</div> : null}
                  </td>
                  <td>{partner.ownerName}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted">Tier labels: {label("registered")}, {label("preferred")}, {label("strategic")}. Certification is a separate column on the partner record.</p>
    </>
  );
}
