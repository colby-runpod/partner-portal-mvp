"use client";

import { useMemo, useState } from "react";
import { ROLE_LABEL, type Role } from "@/lib/access";
import { saveUserAccess, saveUserProfile, saveUserRole } from "@/lib/actions";

export type DirectoryUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
};

export function UserDirectory({
  users,
  currentUserId,
  returnTo,
  canManage,
  roleChoices,
  canEditOwnEmail,
}: {
  users: DirectoryUser[];
  currentUserId: string;
  returnTo: string;
  canManage: boolean;
  roleChoices: Role[];
  canEditOwnEmail: boolean;
}) {
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return users;
    return users.filter((user) => `${user.name} ${user.email} ${ROLE_LABEL[user.role]} ${user.role}`.toLowerCase().includes(term));
  }, [query, users]);

  return (
    <section className="card users-card">
      <div className="card-head">
        <div>
          <h2>Users</h2>
          <p>The users in your organization with their roles and access.</p>
        </div>
        {canManage ? <a className="button" href="#add-user">Add a user</a> : null}
      </div>
      <label className="user-search">
        <span className="sr">Search</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" />
      </label>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Access</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr><td colSpan={4} className="muted">No users match that search.</td></tr>
            ) : null}
            {shown.map((person) => (
              <tr key={person.id}>
                <td>
                  <b>{person.name}</b>
                  <div className="muted">{person.email}</div>
                </td>
                <td>{ROLE_LABEL[person.role]}</td>
                <td>{person.active ? "Can sign in" : "Sign-in off"}</td>
                <td>
                  {canManage ? (
                    <details className="row-menu">
                      <summary aria-label={`Actions for ${person.name}`}>⋯</summary>
                      <div className="menu">
                        <form action={saveUserProfile}>
                          <input type="hidden" name="userId" value={person.id} />
                          <input type="hidden" name="returnTo" value={returnTo} />
                          <label className="field"><span>Name</span><input name="name" defaultValue={person.name} required /></label>
                          {person.id === currentUserId && !canEditOwnEmail ? (
                            <input type="hidden" name="email" value={person.email} />
                          ) : (
                            <label className="field"><span>Email</span><input name="email" type="email" defaultValue={person.email} required /></label>
                          )}
                          <button className="secondary" type="submit">Save</button>
                        </form>
                        {person.id === currentUserId || roleChoices.length === 0 ? null : (
                          <form action={saveUserRole}>
                            <input type="hidden" name="userId" value={person.id} />
                            <input type="hidden" name="returnTo" value={returnTo} />
                            <label className="field">
                              <span>Role</span>
                              <select name="role" defaultValue={person.role}>
                                {roleChoices.map((role) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}
                              </select>
                            </label>
                            <button className="secondary" type="submit">Save role</button>
                          </form>
                        )}
                        {person.id === currentUserId ? <p>This is you.</p> : (
                          <form action={saveUserAccess}>
                            <input type="hidden" name="userId" value={person.id} />
                            <input type="hidden" name="returnTo" value={returnTo} />
                            <button className="secondary" type="submit" name="active" value={person.active ? "0" : "1"}>
                              {person.active ? "Turn sign-in off" : "Turn sign-in on"}
                            </button>
                          </form>
                        )}
                      </div>
                    </details>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
