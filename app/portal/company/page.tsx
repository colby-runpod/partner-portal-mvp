import { notFound } from "next/navigation";
import { canWriteNotes } from "@/lib/access";
import { requirePartner } from "@/lib/auth";
import { getPartner, listContacts, listNotes, listOrgActivity, listOrgUsers } from "@/lib/domain";
import { formatDate, label, reviewUrgency } from "@/lib/format";
import { NotesPanel } from "@/components/notes-panel";
import { Badge, PageHeader, Timeline } from "@/components/ui";

export const metadata = { title: "Company" };

export default async function CompanyPage() {
  const user = await requirePartner();
  const partner = getPartner(user.partnerOrgId!);
  if (!partner) notFound();
  const contacts = listContacts(partner.id);
  const people = listOrgUsers(partner.id);
  const notes = listNotes("partner", partner.id, "partner");
  const events = listOrgActivity(partner.id, "partner");
  const urgency = reviewUrgency(partner.agreementReviewOn);
  return (
    <>
      <PageHeader
        kicker={partner.domain}
        title={partner.name}
        lede="This is the record Runpod holds for your organization."
        action={<Badge value={partner.status} />}
      />
      {urgency === "soon" || urgency === "overdue" ? (
        <div className={`callout ${urgency === "overdue" ? "bad" : "warn"}`}>
          <strong>Agreement review {formatDate(partner.agreementReviewOn)}</strong>
          <p>Your partnerships owner is {partner.ownerName}. This date is tracked here. It does not send a reminder.</p>
        </div>
      ) : null}
      <div className="split">
        <div className="stack">
          <section className="card">
            <h2>Standing</h2>
            <dl className="kv">
              <dt>Lifecycle</dt><dd>{label(partner.lifecycle)}</dd>
              <dt>Tier</dt><dd>{label(partner.tier)}</dd>
              <dt>Certification</dt><dd>{label(partner.certification)}</dd>
              <dt>Agreement</dt><dd><Badge value={partner.agreementStatus} /></dd>
              <dt>Review date</dt><dd>{formatDate(partner.agreementReviewOn)}</dd>
              <dt>Owner</dt><dd>{partner.ownerName}</dd>
            </dl>
          </section>
          <section className="card">
            <h2>People with sign-in</h2>
            {people.map((person) => (
              <p key={person.id}>
                {person.name}{person.id === user.id ? " · you" : ""}
                <br /><span className="muted">{person.email}{person.active ? "" : " · sign-in off"}</span>
              </p>
            ))}
            <p className="muted">Partnerships adds or removes sign-in. A directory contact is not automatically a login.</p>
          </section>
          <section className="card">
            <h2>Contacts</h2>
            {contacts.map((contact) => (
              <p key={contact.id}>{contact.name} · {contact.title}<br /><span className="muted">{contact.email}</span></p>
            ))}
            <p className="muted">A contact listed here is not automatically a portal login.</p>
          </section>
          <NotesPanel
            notes={notes}
            entityType="partner"
            entityId={partner.id}
            returnTo="/portal/company"
            allowInternal={false}
            editorId={user.id}
            canWrite={canWriteNotes(user.role)}
          />
        </div>
        <section className="card">
          <h2>Activity</h2>
          <Timeline events={events} />
        </section>
      </div>
    </>
  );
}
