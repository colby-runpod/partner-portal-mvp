import { saveDealUpdate } from "@/lib/actions";
import { label } from "@/lib/format";
import { PRODUCT_INTERESTS, RELATIONSHIPS, type Deal } from "@/lib/types";

export function DealEditForm({ deal, lockIdentity, showHubspot }: { deal: Deal; lockIdentity: boolean; showHubspot: boolean }) {
  return (
    <section className="card">
      <h2>Update registration</h2>
      <p className="muted">
        {lockIdentity
          ? "Domain and attribution stay fixed after approval. Other details can still be corrected. This does not rewrite commission already calculated."
          : "Saving re-checks the customer domain against open protection. It does not approve the deal."}
      </p>
      <form action={saveDealUpdate}>
        <input type="hidden" name="id" value={deal.id} />
        <input type="hidden" name="note" value="" />
        <div className="fields">
          <label className="field"><span>Company</span><input name="customerName" defaultValue={deal.customerName} required /></label>
          <label className="field">
            <span>Domain</span>
            <input name="customerDomain" defaultValue={deal.customerDomain} required readOnly={lockIdentity} />
          </label>
          <label className="field"><span>Contact name</span><input name="customerContactName" defaultValue={deal.customerContactName ?? ""} required /></label>
          <label className="field"><span>Contact email</span><input name="customerContactEmail" type="email" defaultValue={deal.customerContactEmail ?? ""} required /></label>
          <label className="field"><span>Country</span><input name="country" defaultValue={deal.country ?? ""} required /></label>
          <label className="field">
            <span>Already a Runpod customer?</span>
            <select name="existingCustomer" required defaultValue={deal.existingCustomer === "unknown" ? "" : deal.existingCustomer}>
              <option value="" disabled>Choose one</option>
              <option value="no">No</option>
              <option value="yes">Yes</option>
            </select>
          </label>
          <label className="field wide"><span>Opportunity</span><input name="title" defaultValue={deal.title} required /></label>
          <label className="field"><span>Estimated value (USD)</span><input name="estimatedValue" defaultValue={(deal.estimatedValueCents / 100).toFixed(2)} required /></label>
          <label className="field"><span>Expected close</span><input name="expectedCloseOn" type="date" defaultValue={deal.expectedCloseOn ?? ""} required /></label>
          <label className="field">
            <span>Product interest</span>
            <select name="productInterest" required defaultValue={deal.productInterest ?? "gpu_cloud"}>
              {PRODUCT_INTERESTS.map((item) => <option key={item} value={item}>{label(item)}</option>)}
            </select>
          </label>
          <label className="field wide">
            <span>Use case</span>
            <textarea name="useCase" required minLength={12} defaultValue={deal.useCase ?? ""} />
          </label>
          <label className="field">
            <span>How you know them</span>
            <select name="relationship" required defaultValue={deal.relationship ?? "new_introduction"}>
              {RELATIONSHIPS.map((item) => <option key={item} value={item}>{label(item)}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Attribution</span>
            {lockIdentity ? <input type="hidden" name="attribution" value={deal.attribution} /> : null}
            <select name={lockIdentity ? undefined : "attribution"} defaultValue={deal.attribution} disabled={lockIdentity}>
              <option value="sourced">Sourced</option>
              <option value="influenced">Influenced</option>
            </select>
          </label>
          {showHubspot ? (
            <label className="field wide">
              <span>HubSpot deal ID</span>
              <input name="hubspotDealId" defaultValue={deal.hubspotDealId ?? ""} placeholder="Manual reference. Sync is off." />
            </label>
          ) : null}
        </div>
        <button type="submit">Save registration</button>
      </form>
    </section>
  );
}
