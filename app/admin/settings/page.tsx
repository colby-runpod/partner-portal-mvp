import { ROLE_LABEL, canManageProgram } from "@/lib/access";
import { saveUserProfile } from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";

export const metadata = { title: "Settings" };

function splitName(name: string) {
  const parts = name.trim().split(/\s+/);
  return { first: parts[0] ?? "", last: parts.slice(1).join(" ") };
}

export default async function AdminSettingsPage() {
  const user = await requireAdmin();
  const manageProgram = canManageProgram(user.role);
  const { first, last } = splitName(user.name);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p className="lede">Account information for this evaluation. Program rules stay fixed for the walkthrough.</p>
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
          <p className="muted">Role: {ROLE_LABEL[user.role]}. {manageProgram ? "" : `Sign-in email ${user.email}. A Partnerships admin changes that email. `}This evaluation uses demo email sign-in only.</p>
          <div className="account-actions">
            <button type="submit">Save changes</button>
          </div>
        </form>
      </section>
    </>
  );
}
