import { notFound } from "next/navigation";
import { ROLE_DETAIL, ROLE_LABEL, rolesActorCanAssign } from "@/lib/access";
import { savePortalUser } from "@/lib/actions";
import { requirePartner } from "@/lib/auth";
import { getPartner, listOrgUsers } from "@/lib/domain";
import { UserDirectory } from "@/components/user-directory";

export const metadata = { title: "Users" };

const companyRoles = ["partner_admin", "partner_member", "partner_viewer"] as const;

export default async function PortalUsersPage() {
  const user = await requirePartner();
  const partner = getPartner(user.partnerOrgId!);
  if (!partner) notFound();
  const people = listOrgUsers(partner.id);
  const choices = rolesActorCanAssign(user.role, "partner");
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Users</h1>
          <p className="lede">People at {partner.name} who can sign in. A company admin sets the role. A directory contact is not automatically a login.</p>
        </div>
      </div>
      <section className="card">
        <h2>Access</h2>
        <dl className="kv access-list">
          {companyRoles.map((role) => (
            <div key={role}>
              <dt>{ROLE_LABEL[role]}</dt>
              <dd>{ROLE_DETAIL[role]}</dd>
            </div>
          ))}
        </dl>
      </section>
      <UserDirectory
        users={people}
        currentUserId={user.id}
        returnTo="/portal/users"
        canManage={choices.length > 0}
        roleChoices={choices}
        canEditOwnEmail={false}
      />
      {choices.length > 0 && partner.status !== "offboarded" ? (
        <section className="card" id="add-user">
          <h2>Add a user</h2>
          <form action={savePortalUser}>
            <input type="hidden" name="partnerOrgId" value={partner.id} />
            <input type="hidden" name="returnTo" value="/portal/users" />
            <div className="fields">
              <label className="field"><span>Name</span><input name="name" required /></label>
              <label className="field"><span>Title</span><input name="title" required /></label>
              <label className="field"><span>Email</span><input name="email" type="email" required /></label>
              <label className="field">
                <span>Role</span>
                <select name="role" defaultValue="partner_member">
                  {choices.map((role) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}
                </select>
              </label>
            </div>
            <div className="account-actions">
              <button type="submit">Add a user</button>
            </div>
          </form>
        </section>
      ) : (
        <p className="muted">A company admin adds people and changes who can sign in.</p>
      )}
    </>
  );
}
