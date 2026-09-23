import Link from "next/link";
import { ROLE_LABEL, rolesActorCanAssign } from "@/lib/access";
import { notFound } from "next/navigation";
import {
  changeAgreement,
  changeCertification,
  changeHealth,
  changeReferences,
  changeStatus,
  changeTier,
  deleteContact,
  moveLifecycle,
  saveContact,
  saveContactUpdate,
  savePartnerIdentity,
  saveReviewDate,
  savePortalUser,
  saveTask,
  saveUserAccess,
  saveUserProfile,
  saveUserRole,
  toggleTask,
} from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { getPartner, listAdmins, listContacts, listDeals, listEvents, listNotes, listOrgUsers, listTasks } from "@/lib/domain";
import { OwnerForm } from "@/components/owner-form";
import { NotesPanel } from "@/components/notes-panel";
import { formatDate, formatWhen, label, money, nextStage, reviewUrgency } from "@/lib/format";
import {
  AGREEMENT_STATUSES,
  CERTIFICATIONS,
  HEALTH,
  PARTNER_STATUSES,
  TIERS,
} from "@/lib/types";
import { Badge, PageHeader, Timeline } from "@/components/ui";

export const metadata = { title: "Partner" };

export default async function PartnerDetail({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireAdmin();
  const { id } = await params;
  const partner = getPartner(id);
  if (!partner) notFound();
  const tasks = listTasks(id);
  const contacts = listContacts(id);
  const notes = listNotes("partner", id, "admin");
  const users = listOrgUsers(id);
  const admins = listAdmins();
  const deals = listDeals({ partnerOrgId: id });
  const events = listEvents("partner", id);
  const upcoming = nextStage(partner.lifecycle);
  const urgency = reviewUrgency(partner.agreementReviewOn);
  const done = tasks.filter((task) => task.required && task.completedAt).length;
  const required = tasks.filter((task) => task.required).length;

  return (
    <>
      <PageHeader
        kicker={`${label(partner.partnerType)} · ${label(partner.motion)}`}
        title={partner.name}
        lede={`${partner.domain} · Owner ${partner.ownerName}`}
        action={<Badge value={partner.status} />}
      />
      <section className="grid-stats">
        <article className="stat"><span>Lifecycle</span><b>{label(partner.lifecycle)}</b></article>
        <article className="stat"><span>Tier</span><b>{label(partner.tier)}</b></article>
        <article className="stat"><span>Certification</span><b>{label(partner.certification)}</b></article>
        <article className="stat"><span>Onboarding</span><b>{done}/{required}</b></article>
        <article className="stat"><span>Agreement review</span><b>{formatDate(partner.agreementReviewOn)}</b></article>
        <article className="stat"><span>Health</span><b>{label(partner.health)}</b></article>
      </section>
      {urgency === "soon" || urgency === "overdue" ? (
        <div className={`callout ${urgency === "overdue" ? "bad" : "warn"}`}>
          <strong>{urgency === "overdue" ? "Agreement review is overdue" : "Agreement review is inside 30 days"}</strong>
          <p>Date and owner are tracked. Reminder automation is outside this MVP.</p>
        </div>
      ) : null}
      <div className="split">
        <div className="stack">
          <section className="card">
            <h2>Profile</h2>
            <form action={savePartnerIdentity}>
              <input type="hidden" name="id" value={partner.id} />
              <div className="fields">
                <label className="field"><span>Company name</span><input name="name" defaultValue={partner.name} required /></label>
                <label className="field"><span>Domain</span><input name="domain" defaultValue={partner.domain} required /></label>
              </div>
              <button className="secondary" type="submit">Update profile</button>
            </form>
          </section>
          <section className="card">
            <h2>Record</h2>
            <dl className="kv">
              <dt>Agreement</dt><dd><Badge value={partner.agreementStatus} /></dd>
              <dt>HubSpot company</dt><dd>{partner.hubspotCompanyId ?? "Not referenced"}</dd>
              <dt>PartnerStack affiliate</dt><dd>{partner.partnerstackAffiliateId ?? "None · non-link referral"}</dd>
              <dt>Created</dt><dd>{formatWhen(partner.createdAt)}</dd>
            </dl>
            <p className="muted">HubSpot IDs are manual cross-references. Sync is not connected. A blank PartnerStack ID means this partner is not in the link-based affiliate program.</p>
          </section>
          <section className="card">
            <h2>Onboarding checklist</h2>
            {tasks.map((task) => (
              <form key={task.id} action={toggleTask} className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
                <input type="hidden" name="taskId" value={task.id} />
                <input type="hidden" name="orgId" value={partner.id} />
                <input type="hidden" name="completed" value={task.completedAt ? "0" : "1"} />
                <span>{task.section ? `${task.section} · ` : ""}{task.title}{task.required ? "" : " · optional"}</span>
                <button className="secondary" type="submit">{task.completedAt ? `Done ${formatWhen(task.completedAt)}` : "Mark done"}</button>
              </form>
            ))}
            <form action={saveTask}>
              <input type="hidden" name="orgId" value={partner.id} />
              <label className="field"><span>Add a task</span><input name="title" required /></label>
              <label className="field">
                <span>Required</span>
                <select name="required" defaultValue="1">
                  <option value="1">Required for activation</option>
                  <option value="0">Optional</option>
                </select>
              </label>
              <button className="secondary" type="submit">Add task</button>
            </form>
          </section>
          <section className="card">
            <h2>Deals</h2>
            <div className="table-wrap">
              <table>
                <tbody>
                  {deals.map((deal) => (
                    <tr key={deal.id}>
                      <td><Link href={`/admin/deals/${deal.id}`}>{deal.customerName}</Link><div className="muted">{deal.title}</div></td>
                      <td>{money(deal.estimatedValueCents)}</td>
                      <td><Badge value={deal.attribution} /></td>
                      <td><Badge value={deal.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="card">
            <h2>Contacts</h2>
            {contacts.map((contact) => (
              <form key={contact.id} action={saveContactUpdate} className="note">
                <input type="hidden" name="orgId" value={partner.id} />
                <input type="hidden" name="contactId" value={contact.id} />
                <div className="fields">
                  <label className="field"><span>Name</span><input name="name" defaultValue={contact.name} required /></label>
                  <label className="field"><span>Title</span><input name="title" defaultValue={contact.title} required /></label>
                  <label className="field wide"><span>Email</span><input name="email" type="email" defaultValue={contact.email} required /></label>
                </div>
                <div className="row">
                  <button className="secondary" type="submit">Update contact</button>
                  <button className="danger" type="submit" formAction={deleteContact}>Remove</button>
                </div>
              </form>
            ))}
            <form action={saveContact}>
              <input type="hidden" name="orgId" value={partner.id} />
              <div className="fields">
                <label className="field"><span>Name</span><input name="name" required /></label>
                <label className="field"><span>Title</span><input name="title" required /></label>
                <label className="field wide"><span>Email</span><input name="email" type="email" required /></label>
              </div>
              <button type="submit">Add contact</button>
              <p className="muted">Adding a contact does not create a portal login.</p>
            </form>
          </section>
          <NotesPanel
            notes={notes}
            entityType="partner"
            entityId={partner.id}
            returnTo={`/admin/partners/${partner.id}`}
            allowInternal
            editorId={actor.id}
          />
        </div>
        <div className="stack">
          <section className="card">
            <h2>Lifecycle</h2>
            {upcoming && partner.status !== "offboarded" ? (
              <form action={moveLifecycle}>
                <input type="hidden" name="id" value={partner.id} />
                <p className="muted">Next stage is {label(upcoming)}. A missing gate blocks the move unless you record an override.</p>
                <label className="field">
                  <span>Override note</span>
                  <input name="overrideNote" placeholder="Leave blank when the gate is met" />
                </label>
                <button type="submit">Move to {label(upcoming)}</button>
              </form>
            ) : <p className="muted">No further lifecycle move is available.</p>}
          </section>
          <Control title="Tier" name="tier" value={partner.tier} options={TIERS} action={changeTier} id={partner.id} hint="Does not change certification or lifecycle." />
          <Control title="Certification" name="certification" value={partner.certification} options={CERTIFICATIONS} action={changeCertification} id={partner.id} hint="Does not change tier or lifecycle." />
          <Control title="Agreement" name="agreement" value={partner.agreementStatus} options={AGREEMENT_STATUSES} action={changeAgreement} id={partner.id} />
          <section className="card">
            <h2>Agreement review</h2>
            <form action={saveReviewDate}>
              <input type="hidden" name="id" value={partner.id} />
              <label className="field">
                <span>Review date</span>
                <input name="reviewDate" type="date" defaultValue={partner.agreementReviewOn ?? ""} required />
                <small>Updates the date on the attention queue. It does not send a reminder.</small>
              </label>
              <button className="secondary" type="submit">Update review date</button>
            </form>
          </section>
          <section className="card">
            <h2>Owner</h2>
            <OwnerForm entity="partner" id={partner.id} ownerUserId={partner.ownerUserId} admins={admins} returnTo={`/admin/partners/${partner.id}`} />
          </section>
          <section className="card">
            <h2>Portal access</h2>
            <p className="muted">Each person signs in with their email. The role controls what they can change. This local portal does not store a password.</p>
            {users.length === 0 ? <p className="empty">No portal login for this organization.</p> : null}
            {users.map((person) => {
              const choices = rolesActorCanAssign(actor.role, "partner");
              return (
              <div key={person.id} className="note">
                <form action={saveUserProfile}>
                  <input type="hidden" name="userId" value={person.id} />
                  <input type="hidden" name="returnTo" value={`/admin/partners/${partner.id}`} />
                  <div className="fields">
                    <label className="field"><span>Name</span><input name="name" defaultValue={person.name} required /></label>
                    <label className="field"><span>Sign-in email</span><input name="email" type="email" defaultValue={person.email} required /></label>
                  </div>
                  <div className="row">
                    <button className="secondary" type="submit">Update person</button>
                    <button className="secondary" type="submit" formAction={saveUserAccess} name="active" value={person.active ? "0" : "1"}>
                      {person.active ? "Turn sign-in off" : "Turn sign-in on"}
                    </button>
                  </div>
                  <p className="muted">{ROLE_LABEL[person.role]}. {person.active ? "Can sign in." : "Sign-in is off. Their history stays."}</p>
                </form>
                {choices.includes(person.role) ? (
                  <form action={saveUserRole}>
                    <input type="hidden" name="userId" value={person.id} />
                    <input type="hidden" name="returnTo" value={`/admin/partners/${partner.id}`} />
                    <label className="field">
                      <span>Role</span>
                      <select name="role" defaultValue={person.role}>
                        {choices.map((role) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}
                      </select>
                    </label>
                    <button className="secondary" type="submit">Save role</button>
                  </form>
                ) : (
                  <p className="muted">A Partnerships admin changes a company admin role.</p>
                )}
              </div>
              );
            })}
            {partner.status === "offboarded" ? null : (
              <form action={savePortalUser}>
                <input type="hidden" name="partnerOrgId" value={partner.id} />
                <input type="hidden" name="returnTo" value={`/admin/partners/${partner.id}`} />
                <h2>Add a person</h2>
                <div className="fields">
                  <label className="field"><span>Name</span><input name="name" required /></label>
                  <label className="field"><span>Title</span><input name="title" required /></label>
                  <label className="field"><span>Email</span><input name="email" type="email" required /></label>
                  <label className="field">
                    <span>Role</span>
                    <select name="role" defaultValue="partner_member">
                      {rolesActorCanAssign(actor.role, "partner").map((role) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}
                    </select>
                  </label>
                </div>
                <button type="submit">Add sign-in</button>
              </form>
            )}
          </section>
          <Control title="Status" name="status" value={partner.status} options={PARTNER_STATUSES} action={changeStatus} id={partner.id} hint="Suspended and offboarded partners lose sign-in. History stays." />
          <Control title="Health" name="health" value={partner.health} options={HEALTH} action={changeHealth} id={partner.id} />
          <section className="card">
            <h2>External references</h2>
            <form action={changeReferences}>
              <input type="hidden" name="id" value={partner.id} />
              <label className="field">
                <span>HubSpot company ID</span>
                <input name="hubspot" defaultValue={partner.hubspotCompanyId ?? ""} />
              </label>
              <label className="field">
                <span>PartnerStack affiliate ID</span>
                <input name="partnerstack" defaultValue={partner.partnerstackAffiliateId ?? ""} />
              </label>
              <button className="secondary" type="submit">Save references</button>
            </form>
          </section>
        </div>
      </div>
      <section className="card">
        <h2>History</h2>
        <Timeline events={events} />
      </section>
    </>
  );
}

function Control({
  title,
  name,
  value,
  options,
  action,
  id,
  hint,
}: {
  title: string;
  name: string;
  value: string;
  options: readonly string[];
  action: (formData: FormData) => Promise<void>;
  id: string;
  hint?: string;
}) {
  return (
    <section className="card">
      <h2>{title}</h2>
      <form action={action}>
        <input type="hidden" name="id" value={id} />
        <label className="field">
          <span>{title}</span>
          <select name={name} defaultValue={value}>
            {options.map((option) => (
              <option key={option} value={option}>{label(option)}</option>
            ))}
          </select>
          {hint ? <small>{hint}</small> : null}
        </label>
        <button className="secondary" type="submit">Update {title.toLowerCase()}</button>
      </form>
    </section>
  );
}
