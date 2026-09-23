import Link from "next/link";
import { notFound } from "next/navigation";
import { RuleSection } from "@/components/rule-section";
import { saveUserProfile } from "@/lib/actions";
import { requirePartner } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/access";
import { getPartner, listTypeRules, ruleForPartnerType } from "@/lib/domain";
import { label, rateLabel } from "@/lib/format";

export const metadata = { title: "Settings" };

function splitName(name: string) {
  const parts = name.trim().split(/\s+/);
  return { first: parts[0] ?? "", last: parts.slice(1).join(" ") };
}

export default async function PortalSettingsPage() {
  const user = await requirePartner();
  const partner = getPartner(user.partnerOrgId!);
  if (!partner) notFound();
  const rules = listTypeRules();
  const yours = ruleForPartnerType(partner.partnerType);
  const { first, last } = splitName(user.name);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p className="lede">Account information for {partner.name}. Tier, lifecycle, and agreement are managed by Partnerships.</p>
        </div>
      </div>
      <section className="card account-card">
        <h2>Account information</h2>
        <form action={saveUserProfile}>
          <input type="hidden" name="userId" value={user.id} />
          <input type="hidden" name="returnTo" value="/portal/settings" />
          <input type="hidden" name="email" value={user.email} />
          <div className="fields">
            <label className="field"><span>First name</span><input name="firstName" defaultValue={first} required /></label>
            <label className="field"><span>Last name</span><input name="lastName" defaultValue={last} /></label>
          </div>
          <p className="muted">Role: {ROLE_LABEL[user.role]}. Sign-in email {user.email}. A Partnerships admin changes that email. Google, Microsoft, and passkey are not connected.</p>
          <div className="account-actions">
            <button type="submit">Save changes</button>
          </div>
        </form>
      </section>
      <section className="card">
        <h2>Program rules</h2>
        <p className="muted">Your type is {yours.title}. Partnerships sets the rate, protection, and context for every type. Commission figures are for verification, not payment. Your standing is {label(partner.lifecycle)} · {label(partner.tier)}.</p>
      </section>
      {rules.map((rule) => (
        <RuleSection
          key={rule.typeId}
          title={rule.title}
          badge={rule.typeId === yours.typeId ? "Your type" : undefined}
          defaultOpen={rule.typeId === yours.typeId}
        >
          <div className="settings-body">
            <p>{rule.body}</p>
            <p>{rule.context}</p>
            <dl className="kv">
              <dt>Compensation</dt>
              <dd>{rule.rateKind === "none" ? "No standard rate" : rule.rateKind === "revenue_share" ? `${rateLabel(rule.rateBps)} revenue share` : `${rateLabel(rule.rateBps)} referral commission on sourced revenue`}</dd>
              <dt>Domain protection</dt>
              <dd>{rule.protectionApplies ? `${rule.protectionDays} days after approval` : "Off"}</dd>
              <dt>Influenced work</dt><dd>No referral fee</dd>
              <dt>Payouts</dt><dd>Off</dd>
            </dl>
          </div>
        </RuleSection>
      ))}
      <p><Link href="/portal/company">View company record</Link> · <Link href="/portal/users">View users</Link></p>
    </>
  );
}
