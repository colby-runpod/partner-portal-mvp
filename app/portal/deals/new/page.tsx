import { canRegisterDeals } from "@/lib/access";
import { createDeal } from "@/lib/actions";
import { requirePartner } from "@/lib/auth";
import { getPartner, ruleForPartnerType } from "@/lib/domain";
import { label, rateLabel } from "@/lib/format";
import { PRODUCT_INTERESTS, RELATIONSHIPS } from "@/lib/types";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Register a deal" };

export default async function NewDealPage() {
  const user = await requirePartner();
  const partner = getPartner(user.partnerOrgId!);
  const rule = ruleForPartnerType(partner?.partnerType ?? "referral");
  const compensation = rule.rateKind === "none" || rule.rateBps === 0
    ? "This partner type has no standard commission rate."
    : rule.rateKind === "revenue_share"
      ? `Sourced usage can be verified as ${rateLabel(rule.rateBps)} revenue share.`
      : `Sourced revenue is verified at ${rateLabel(rule.rateBps)}.`;
  const protection = rule.protectionApplies
    ? `An approval holds the customer domain for ${rule.protectionDays} days.`
    : "This partner type does not take customer-domain protection.";
  if (!canRegisterDeals(user.role)) {
    return (
      <>
        <PageHeader
          kicker="DP-01"
          title="Register a deal"
          lede="A company admin or member submits a customer. You can follow the review from Deals."
        />
      </>
    );
  }
  return (
    <>
      <PageHeader
        kicker="DP-01"
        title="Register a deal"
        lede={`${protection} ${compensation} Influenced deals earn no referral commission. Nothing on this form is paid out.`}
      />
      <section className="card">
        <form action={createDeal}>
          <fieldset className="form-section">
            <legend>Customer</legend>
            <div className="fields">
              <label className="field"><span>Company</span><input name="customerName" required /></label>
              <label className="field"><span>Domain</span><input name="customerDomain" placeholder="customer.com" required /></label>
              <label className="field"><span>Contact name</span><input name="customerContactName" required /></label>
              <label className="field"><span>Contact email</span><input name="customerContactEmail" type="email" required /></label>
              <label className="field"><span>Country</span><input name="country" required /></label>
              <label className="field">
                <span>Already a Runpod customer?</span>
                <select name="existingCustomer" required defaultValue="">
                  <option value="" disabled>Choose one</option>
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
                <small>Yes does not auto-reject. Partnerships confirms before a decision.</small>
              </label>
            </div>
          </fieldset>
          <fieldset className="form-section">
            <legend>Opportunity</legend>
            <div className="fields">
              <label className="field wide"><span>Opportunity</span><input name="title" required /></label>
              <label className="field"><span>Estimated value (USD)</span><input name="estimatedValue" placeholder="25000" required /></label>
              <label className="field"><span>Expected close</span><input name="expectedCloseOn" type="date" required /></label>
              <label className="field">
                <span>Product interest</span>
                <select name="productInterest" required defaultValue="gpu_cloud">
                  {PRODUCT_INTERESTS.map((item) => <option key={item} value={item}>{label(item)}</option>)}
                </select>
              </label>
              <label className="field wide">
                <span>Use case</span>
                <textarea name="useCase" required minLength={12} placeholder="What workload they need to run, and why now" />
              </label>
            </div>
          </fieldset>
          <fieldset className="form-section">
            <legend>Your relationship</legend>
            <div className="fields">
              <label className="field">
                <span>How you know them</span>
                <select name="relationship" required defaultValue="new_introduction">
                  {RELATIONSHIPS.map((item) => <option key={item} value={item}>{label(item)}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Attribution</span>
                <select name="attribution" required defaultValue="sourced">
                  <option value="sourced">Sourced — you brought the opportunity</option>
                  <option value="influenced">Influenced — Runpod already owned it</option>
                </select>
              </label>
              <label className="field wide">
                <span>Anything else</span>
                <textarea name="note" placeholder="Timing, competition, or who else is involved" />
              </label>
            </div>
          </fieldset>
          <button type="submit">Submit for review</button>
        </form>
      </section>
    </>
  );
}
