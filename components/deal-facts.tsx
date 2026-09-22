import Link from "next/link";
import { formatDate, formatWhen, label } from "@/lib/format";
import type { Deal } from "@/lib/types";

export function DealFacts({ deal, partnerHref }: { deal: Deal; partnerHref?: string }) {
  return (
    <dl className="kv">
      <dt>Domain</dt><dd className="mono">{deal.customerDomain}</dd>
      <dt>Contact</dt><dd>{deal.customerContactName ?? "Not captured"}{deal.customerContactEmail ? <><br /><span className="muted">{deal.customerContactEmail}</span></> : null}</dd>
      <dt>Country</dt><dd>{deal.country ?? "Not captured"}</dd>
      <dt>Use case</dt><dd>{deal.useCase ?? "Not captured"}</dd>
      <dt>Expected close</dt><dd>{formatDate(deal.expectedCloseOn)}</dd>
      <dt>Product</dt><dd>{label(deal.productInterest)}</dd>
      <dt>Relationship</dt><dd>{label(deal.relationship)}</dd>
      <dt>Existing Runpod customer</dt><dd>{label(deal.existingCustomer)}</dd>
      {partnerHref ? <><dt>Partner</dt><dd><Link href={partnerHref}>{deal.partnerName}</Link></dd></> : null}
      <dt>Owner</dt><dd>{deal.ownerName ?? "—"}</dd>
      <dt>Protection</dt><dd>{formatWhen(deal.protectionExpiresAt)}</dd>
      <dt>HubSpot deal</dt><dd>{deal.hubspotDealId ?? "Not referenced · sync is off"}</dd>
      <dt>Submitted</dt><dd>{formatWhen(deal.submittedAt)}</dd>
      <dt>Decided</dt><dd>{formatWhen(deal.decidedAt)}</dd>
    </dl>
  );
}
