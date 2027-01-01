import Link from "next/link";
import { notFound } from "next/navigation";
import { saveUserProfile } from "@/lib/actions";
import { requirePartner } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/access";
import { getPartner } from "@/lib/domain";

export const metadata = { title: "Settings" };

function splitName(name: string) {
  const parts = name.trim().split(/\s+/);
  return { first: parts[0] ?? "", last: parts.slice(1).join(" ") };
}

export default async function PortalSettingsPage() {
  const user = await requirePartner();
  const partner = getPartner(user.partnerOrgId!);
  if (!partner) notFound();
  const { first, last } = splitName(user.name);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p className="lede">Account information for {partner.name}. Partnerships manages the company record.</p>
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
          <p className="muted">Role: {ROLE_LABEL[user.role]}. Sign-in email {user.email}. This evaluation uses demo email sign-in only.</p>
          <div className="account-actions">
            <button type="submit">Save changes</button>
          </div>
        </form>
      </section>
      <p><Link href="/portal/company">View company record</Link> · <Link href="/portal/users">View users</Link></p>
    </>
  );
}
