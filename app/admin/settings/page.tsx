import { savePortalUser, saveProgramSettings, saveUserAccess, saveUserProfile } from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { getSettings, listAdmins } from "@/lib/domain";
import { rateLabel } from "@/lib/format";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Settings" };

const outside = [
  "Passwords, SSO, and multi-factor authentication",
  "Payout accounts and live commission payment",
  "HubSpot sync and PartnerStack enrollment",
  "Email reminders for agreement reviews or expiring protection",
];

export default async function AdminSettingsPage() {
  const user = await requireAdmin();
  const settings = getSettings();
  const admins = listAdmins();
  return (
    <>
      <PageHeader
        kicker="Partnerships"
        title="Settings"
        lede="Account identity and the two program rules this portal controls. Sign-in providers, payouts, and production sync stay disconnected."
      />
      <section className="card">
        <h2>Account</h2>
        <dl className="kv">
          <dt>Name</dt><dd>{user.name}</dd>
          <dt>Email</dt><dd>{user.email}</dd>
          <dt>Role</dt><dd>Partnerships</dd>
          <dt>Sign-in</dt><dd>Email on this portal. Google, Microsoft, and passkey are not connected.</dd>
        </dl>
        <form action={saveUserProfile}>
          <input type="hidden" name="userId" value={user.id} />
          <input type="hidden" name="returnTo" value="/admin/settings" />
          <div className="fields">
            <label className="field"><span>Name</span><input name="name" defaultValue={user.name} required /></label>
            <label className="field"><span>Sign-in email</span><input name="email" type="email" defaultValue={user.email} required /></label>
          </div>
          <button className="secondary" type="submit">Update account</button>
        </form>
      </section>
      <section className="card">
        <h2>Partnerships team</h2>
        <p className="muted">These people can review applications, deals, and partner records. They sign in with email. No password is stored.</p>
        {admins.map((person) => (
          <form key={person.id} action={saveUserProfile} className="note">
            <input type="hidden" name="userId" value={person.id} />
            <input type="hidden" name="returnTo" value="/admin/settings" />
            <div className="fields">
              <label className="field"><span>Name</span><input name="name" defaultValue={person.name} required /></label>
              <label className="field"><span>Email</span><input name="email" type="email" defaultValue={person.email} required /></label>
            </div>
            <div className="row">
              <button className="secondary" type="submit">Update person</button>
              {person.id === user.id ? null : (
                <button className="secondary" type="submit" formAction={saveUserAccess} name="active" value={person.active ? "0" : "1"}>
                  {person.active ? "Turn sign-in off" : "Turn sign-in on"}
                </button>
              )}
            </div>
            <p className="muted">{person.id === user.id ? "This is you." : person.active ? "Can sign in." : "Sign-in is off."}</p>
          </form>
        ))}
        <form action={savePortalUser}>
          <input type="hidden" name="role" value="admin" />
          <input type="hidden" name="returnTo" value="/admin/settings" />
          <input type="hidden" name="title" value="" />
          <h2>Add a Partnerships person</h2>
          <div className="fields">
            <label className="field"><span>Name</span><input name="name" required /></label>
            <label className="field"><span>Email</span><input name="email" type="email" required /></label>
          </div>
          <button type="submit">Add sign-in</button>
        </form>
      </section>
      <div className="split" id="program">
        <section className="card">
          <h2>Program rules</h2>
          <dl className="kv">
            <dt>Referral rate</dt><dd>{rateLabel(settings.referralRateBps)} of sourced revenue</dd>
            <dt>Protection</dt><dd>{settings.protectionDays} days from approval</dd>
            <dt>Payouts</dt><dd>Off</dd>
            <dt>Influenced deals</dt><dd>No commission</dd>
          </dl>
          <p className="muted">Changing the rate does not rewrite commission already calculated. The next approval uses the protection length saved here.</p>
        </section>
        <section className="card">
          <h2>Update program rules</h2>
          <form action={saveProgramSettings}>
            <label className="field">
              <span>Referral rate (%)</span>
              <input name="ratePercent" type="number" min={0} max={25} step="0.01" defaultValue={settings.referralRateBps / 100} required />
              <small>0 to 25. Used for verification only.</small>
            </label>
            <label className="field">
              <span>Protection window (days)</span>
              <input name="protectionDays" type="number" min={30} max={180} step={1} defaultValue={settings.protectionDays} required />
              <small>30 to 180 days. Applies to the next approval.</small>
            </label>
            <button type="submit">Save program rules</button>
          </form>
        </section>
      </div>
      <section className="card">
        <h2>Not in settings</h2>
        <ul className="scope-list">
          {outside.map((item) => <li key={item}>{item}</li>)}
        </ul>
      </section>
    </>
  );
}
