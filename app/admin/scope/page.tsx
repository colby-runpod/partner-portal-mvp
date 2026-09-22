import { PageHeader } from "@/components/ui";

export const metadata = { title: "MVP scope" };

const included = [
  ["ON-01", "Registration with required fields, duplicate detection, qualification, approval, and owner."],
  ["ON-02", "Partner workspace limited to that organization's deals, tasks, outcomes, and eligible resources."],
  ["ON-03", "Resource library segmented by type, tier, and lifecycle, with version and view count."],
  ["ON-04", "Required onboarding checklist. Certification stays a separate field. No LMS."],
  ["DP-01", "Deal registration with customer contact, use case, close date, relationship, product interest, and sourced or influenced attribution. Domain match, conflict block, protection, expiry, and decision history."],
  ["LP-01", "Lifecycle stages and evidence gates, with an explicit override record."],
  ["LP-02", "Registered, Preferred, and Strategic tiers, independent from certification and lifecycle."],
  ["LP-04", "Dashboard and outcome ledger separating sourced pipeline, influenced pipeline, and revenue."],
  ["LP-05", "Agreement review date and owner, surfaced on the attention queue. No reminder email."],
  ["IR-03", "Referral commission calculation and refund reversal. No live payout."],
  ["PF-01", "Organization, contact, owner, type, motion, lifecycle, status, tier, agreement, and health."],
  ["PF-02", "Organization isolation and an audit history. SSO is not connected."],
  ["IN-01", "Optional HubSpot IDs stored as manual references. No production sync."],
  ["IN-02", "PartnerStack remains the affiliate system. Link-based applications are parked, not enrolled."],
];

const later = [
  "Lead distribution, co-sell, quoting, demo credits, and trade-in programs.",
  "SPIFFs, rebates, MDF, distributor credits, and gamification.",
  "Joint business plans and sales-out inventory.",
  "Production HubSpot, billing, and payout integrations.",
  "Vendor scoring for PartnerStack expansion, Unifyr, Channelscaler, and ZINFI/Symfee.",
];

export default function ScopePage() {
  return (
    <>
      <PageHeader
        kicker="Requirements frame"
        title="What this MVP covers"
        lede="Built from the September 22, 2026 Runpod PRM requirements as a bounded non-link referral workflow. It is an evaluation system, not a vendor selection or a purchase approval."
      />
      <section className="card">
        <h2>In this build</h2>
        <div className="table-wrap">
          <table>
            <tbody>
              {included.map(([id, text]) => (
                <tr key={id}>
                  <td className="mono">{id}</td>
                  <td>{text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="card">
        <h2>Left for a later decision</h2>
        <ul className="scope-list">
          {later.map((item) => <li key={item}>{item}</li>)}
        </ul>
      </section>
      <p className="muted">
        Source: Runpod PRM Requirements. Parent decision: decide PRM evaluation scope, pilot boundary, and purchase timing.
      </p>
    </>
  );
}
