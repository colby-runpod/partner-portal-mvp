import Link from "next/link";
import { RunpodMark } from "@/components/brand";
import { submitApplication } from "@/lib/actions";
import { MOTIONS, PARTNER_TYPES } from "@/lib/types";
import { label } from "@/lib/format";

export const metadata = { title: "Apply" };

export default function ApplyPage() {
  return (
    <main className="login">
      <section className="auth-card wide">
        <div className="auth-mark" style={{ justifyContent: "flex-start" }}>
          <RunpodMark size={32} />
        </div>
        <p className="kicker">ON-01</p>
        <h1>Apply to the referral program</h1>
        <p className="lede">
          A complete non-link referral goes to qualification. Incomplete, duplicate, and other motions are saved with a reason and do not create a partner.
        </p>
        <form action={submitApplication}>
          <div className="fields">
            <label className="field"><span>Company</span><input name="companyName" required /></label>
            <label className="field"><span>Domain</span><input name="domain" placeholder="company.com" required /></label>
            <label className="field"><span>Contact name</span><input name="contactName" required /></label>
            <label className="field"><span>Contact email</span><input name="contactEmail" type="email" required /></label>
            <label className="field">
              <span>Partner type</span>
              <select name="partnerType" defaultValue="referral">
                {PARTNER_TYPES.map((type) => <option key={type} value={type}>{label(type)}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Motion</span>
              <select name="motion" defaultValue="non_link_referral">
                {MOTIONS.map((motion) => <option key={motion} value={motion}>{label(motion)}</option>)}
              </select>
            </label>
            <label className="field"><span>Country</span><input name="country" /></label>
            <label className="field"><span>Expected referrals / month</span><input name="expectedMonthlyReferrals" inputMode="numeric" /></label>
            <label className="field wide"><span>Use case</span><textarea name="useCase" /></label>
          </div>
          <div className="form-actions">
            <button type="submit">Submit application</button>
            <Link className="button secondary" href="/">Back to sign in</Link>
            <Link className="button secondary" href="/apply/status">Check an application</Link>
          </div>
        </form>
      </section>
    </main>
  );
}
