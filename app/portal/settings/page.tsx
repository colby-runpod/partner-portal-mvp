import Link from "next/link";
import { notFound } from "next/navigation";
import { saveUserProfile } from "@/lib/actions";
import { requirePartner } from "@/lib/auth";
import { getPartner, getSettings } from "@/lib/domain";
import { label, rateLabel } from "@/lib/format";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Settings" };

export default async function PortalSettingsPage() {
  const user = await requirePartner();
  const partner = getPartner(user.partnerOrgId!);
  if (!partner) notFound();
  const settings = getSettings();
  return (
    <>
      <PageHeader
        kicker={partner.name}
        title="Settings"
        lede="Your sign-in and the program rules that apply when you register a deal. Tier, lifecycle, and agreement are managed by Partnerships."
      />
      <div className="split">
        <section className="card">
          <h2>Account</h2>
          <dl className="kv">
            <dt>Name</dt><dd>{user.name}</dd>
            <dt>Email</dt><dd>{user.email}</dd>
            <dt>Organization</dt><dd><Link href="/portal/company">{partner.name}</Link></dd>
          <dt>Sign-in</dt><dd>Email on this portal. Google, Microsoft, and passkey are not connected.</dd>
        </dl>
          <form action={saveUserProfile}>
            <input type="hidden" name="userId" value={user.id} />
            <input type="hidden" name="returnTo" value="/portal/settings" />
            <input type="hidden" name="email" value={user.email} />
            <label className="field"><span>Name</span><input name="name" defaultValue={user.name} required /></label>
            <button className="secondary" type="submit">Update name</button>
            <p className="muted">Partnerships changes the sign-in email. A name change does not change your organization.</p>
          </form>
        </section>
        <section className="card">
          <h2>Program rules</h2>
          <dl className="kv">
            <dt>Referral rate</dt><dd>{rateLabel(settings.referralRateBps)} of sourced revenue</dd>
            <dt>Protection</dt><dd>{settings.protectionDays} days after approval</dd>
            <dt>Influenced deals</dt><dd>No referral commission</dd>
            <dt>Payouts</dt><dd>Off</dd>
            <dt>Your standing</dt><dd>{label(partner.lifecycle)} · {label(partner.tier)}</dd>
          </dl>
          <p className="muted">These rules are set by Partnerships. Commission figures in Outcomes are for verification, not payment.</p>
        </section>
      </div>
    </>
  );
}
