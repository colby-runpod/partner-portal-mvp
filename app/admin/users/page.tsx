import { ROLE_DETAIL, ROLE_LABEL, canManageStaff, rolesActorCanAssign } from "@/lib/access";
import { savePortalUser } from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { listAdmins } from "@/lib/domain";
import { UserDirectory } from "@/components/user-directory";

export const metadata = { title: "Users" };

const staffRoles = ["partnerships_admin", "partnerships_reviewer"] as const;

export default async function AdminUsersPage() {
  const user = await requireAdmin();
  const admins = listAdmins();
  const manage = canManageStaff(user.role);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Users</h1>
          <p className="lede">Partnerships people sign in with email. No password is stored. An admin grants access. A reviewer works the queue and cannot change program rules or Partnerships roles.</p>
        </div>
      </div>
      <section className="card">
        <h2>Access</h2>
        <dl className="kv access-list">
          {staffRoles.map((role) => (
            <div key={role}>
              <dt>{ROLE_LABEL[role]}</dt>
              <dd>{ROLE_DETAIL[role]}</dd>
            </div>
          ))}
        </dl>
      </section>
      <UserDirectory
        users={admins}
        currentUserId={user.id}
        returnTo="/admin/users"
        canManage={manage}
        roleChoices={rolesActorCanAssign(user.role, "staff")}
        canEditOwnEmail={manage}
      />
      {manage ? (
        <section className="card" id="add-user">
          <h2>Add a user</h2>
          <form action={savePortalUser}>
            <input type="hidden" name="returnTo" value="/admin/users" />
            <input type="hidden" name="title" value="" />
            <div className="fields">
              <label className="field"><span>Name</span><input name="name" required /></label>
              <label className="field"><span>Email</span><input name="email" type="email" required /></label>
              <label className="field">
                <span>Role</span>
                <select name="role" defaultValue="partnerships_reviewer">
                  {staffRoles.map((role) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}
                </select>
              </label>
            </div>
            <div className="account-actions">
              <button type="submit">Add a user</button>
            </div>
          </form>
        </section>
      ) : (
        <p className="muted">A Partnerships admin adds reviewers and changes these roles.</p>
      )}
    </>
  );
}
