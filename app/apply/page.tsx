import Link from "next/link";
import { EvalBanner } from "@/components/eval-banner";
import { RunpodMark } from "@/components/brand";
import { submitApplication } from "@/lib/actions";

export const metadata = { title: "Apply" };

export default function ApplyPage() {
  return (
    <main className="login">
      <EvalBanner />
      <section className="auth-card wide">
        <div className="auth-mark" style={{ justifyContent: "flex-start" }}>
          <RunpodMark size={32} />
        </div>
        <p className="kicker">Referral</p>
        <h1>Apply as a referral partner</h1>
        <p className="lede">
          A complete referral application goes to review. Incomplete or duplicate submissions are saved with a reason and do not create a partner.
        </p>
        <form action={submitApplication}>
          <input type="hidden" name="partnerType" value="referral" />
          <input type="hidden" name="motion" value="non_link_referral" />
          <div className="fields">
            <label className="field"><span>Company</span><input name="companyName" required /></label>
            <label className="field"><span>Domain</span><input name="domain" placeholder="company.com" required /></label>
            <label className="field"><span>Contact name</span><input name="contactName" required /></label>
            <label className="field"><span>Contact email</span><input name="contactEmail" type="email" required /></label>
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
