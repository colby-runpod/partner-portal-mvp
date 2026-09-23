import Link from "next/link";
import { ROLE_LABEL, canManageProgram } from "@/lib/access";
import { RuleSection } from "@/components/rule-section";
import { saveProgramSettings, saveUserProfile } from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { listTypeRules } from "@/lib/domain";
import { rateLabel } from "@/lib/format";

export const metadata = { title: "Settings" };

const outside = [
  "Passwords, SSO, and multi-factor authentication",
  "Payout accounts and live commission payment",
  "HubSpot sync and PartnerStack enrollment",
  "Email reminders for agreement reviews or expiring protection",
];

function splitName(name: string) {
  const parts = name.trim().split(/\s+/);
  return { first: parts[0] ?? "", last: parts.slice(1).join(" ") };
}

export default async function AdminSettingsPage() {
  const user = await requireAdmin();
  const manageProgram = canManageProgram(user.role);
  const rules = listTypeRules();
  const { first, last } = splitName(user.name);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p className="lede">Account information and the program rules this portal controls.</p>
        </div>
      </div>
      <section className="card account-card">
        <h2>Account information</h2>
        <form action={saveUserProfile}>
          <input type="hidden" name="userId" value={user.id} />
          <input type="hidden" name="returnTo" value="/admin/settings" />
          <div className="fields">
            <label className="field"><span>First name</span><input name="firstName" defaultValue={first} required /></label>
            <label className="field"><span>Last name</span><input name="lastName" defaultValue={last} /></label>
            {manageProgram ? (
              <label className="field wide"><span>Sign-in email</span><input name="email" type="email" defaultValue={user.email} required /></label>
            ) : (
              <input type="hidden" name="email" value={user.email} />
            )}
          </div>
          <p className="muted">Role: {ROLE_LABEL[user.role]}. {manageProgram ? "" : `Sign-in email ${user.email}. A Partnerships admin changes that email. `}Google, Microsoft, and passkey are not connected.</p>
          <div className="account-actions">
            <button type="submit">Save changes</button>
          </div>
        </form>
      </section>
      <section className="card">
        <h2>Program rules</h2>
        <p className="muted">Each partner type keeps its own rate, protection, and commercial context. A rate change does not rewrite commission already calculated. Influenced work does not earn a referral fee. Payouts stay off. {manageProgram ? "" : "A Partnerships admin saves changes to these rules."}</p>
      </section>
      {rules.map((rule) => (
        <RuleSection key={rule.typeId} title={rule.title} defaultOpen={rule.typeId === "reseller"}>
          <div className="settings-body">
            <p className="muted">{rule.body}</p>
            <p className="muted">Current: {rule.rateKind === "none" ? "no standard rate" : `${rateLabel(rule.rateBps)} ${rule.rateKind === "revenue_share" ? "revenue share" : "referral"}`}. {rule.protectionApplies ? `${rule.protectionDays} days of protection.` : "Protection is off."}</p>
            {manageProgram ? (
            <form action={saveProgramSettings}>
              <input type="hidden" name="typeId" value={rule.typeId} />
              <label className="field">
                <span>What this type needs</span>
                <textarea name="context" defaultValue={rule.context} required />
              </label>
              <div className="fields">
                <label className="field">
                  <span>Compensation</span>
                  <select name="rateKind" defaultValue={rule.rateKind}>
                    <option value="referral">Referral commission on sourced revenue</option>
                    <option value="revenue_share">Revenue share for verification</option>
                    <option value="none">No standard rate</option>
                  </select>
                </label>
                <label className="field">
                  <span>Rate (%)</span>
                  <input name="ratePercent" type="number" min={0} max={25} step="0.01" defaultValue={rule.rateBps / 100} required />
                  <small>0 when this type has no standard rate. 25 is the maximum.</small>
                </label>
                <label className="field">
                  <span>Domain protection</span>
                  <select name="protectionApplies" defaultValue={rule.protectionApplies ? "1" : "0"}>
                    <option value="1">Holds the customer domain after approval</option>
                    <option value="0">No customer-domain protection</option>
                  </select>
                </label>
                <label className="field">
                  <span>Protection window (days)</span>
                  <input name="protectionDays" type="number" min={30} max={180} step={1} defaultValue={rule.protectionDays} required />
                  <small>Used only when domain protection is on. 30 to 180 days.</small>
                </label>
              </div>
              <div className="account-actions">
                <button type="submit">Save changes</button>
              </div>
            </form>
            ) : (
              <p>{rule.context}</p>
            )}
          </div>
        </RuleSection>
      ))}
      <details className="settings-section">
        <summary>Not connected <span aria-hidden="true">▾</span></summary>
        <div className="settings-body">
          <ul className="scope-list">
            {outside.map((item) => <li key={item}>{item}</li>)}
          </ul>
          <p><Link href="/admin/users">Manage users</Link></p>
        </div>
      </details>
    </>
  );
}
