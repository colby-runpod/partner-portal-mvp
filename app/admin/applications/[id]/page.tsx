import Link from "next/link";
import { notFound } from "next/navigation";
import { reviewApplication, saveApplicationUpdate } from "@/lib/actions";
import { getApplication, listAdmins, listEvents } from "@/lib/domain";
import { OwnerForm } from "@/components/owner-form";
import { formatWhen, label } from "@/lib/format";
import { MOTIONS, PARTNER_TYPES } from "@/lib/types";
import { Badge, Callout, PageHeader, Timeline } from "@/components/ui";

export const metadata = { title: "Application" };

export default async function ApplicationDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const application = getApplication(id);
  if (!application) notFound();
  const events = listEvents("application", id);
  const admins = listAdmins();
  return (
    <>
      <PageHeader
        kicker={application.domain}
        title={application.companyName}
        action={<Badge value={application.status} />}
      />
      {application.status === "duplicate" ? (
        <Callout tone="bad" title="Duplicate domain">
          This submission matches an existing partner or open application
          {application.duplicateOfPartnerId ? (
            <> (<Link href={`/admin/partners/${application.duplicateOfPartnerId}`}>open partner</Link>)</>
          ) : null}
          . No second organization was created.
        </Callout>
      ) : null}
      {application.status === "incomplete" ? (
        <Callout tone="warn" title="Not queued">{application.decisionReason}</Callout>
      ) : null}
      {application.status === "coexistence_review" ? (
        <Callout tone="info" title="Saved without enrollment">
          This record was saved and was not enrolled.
        </Callout>
      ) : null}
      {application.status === "deferred" ? (
        <Callout tone="warn" title="Outside the initial workflow">{application.decisionReason}</Callout>
      ) : null}
      <div className="split">
        <section className="card">
          <h2>Submission</h2>
          <dl className="kv">
            <dt>Reference</dt><dd className="mono">{application.referenceCode || "—"}<div className="muted">The applicant uses this code with their contact email to check status.</div></dd>
            <dt>Contact</dt><dd>{application.contactName} · {application.contactEmail}</dd>
            <dt>Type</dt><dd>{label(application.partnerType)}</dd>
            <dt>Motion</dt><dd>{label(application.motion)}</dd>
            <dt>Country</dt><dd>{application.country || "—"}</dd>
            <dt>Expected referrals</dt><dd>{application.expectedMonthlyReferrals ?? "—"} / month</dd>
            <dt>Use case</dt><dd>{application.useCase || "—"}</dd>
            <dt>Owner</dt><dd>{application.ownerName ?? "Unassigned"}</dd>
            <dt>Submitted</dt><dd>{formatWhen(application.submittedAt)}</dd>
            <dt>Decided</dt><dd>{formatWhen(application.decidedAt)}</dd>
          </dl>
          {application.decisionReason ? <p className="muted">{application.decisionReason}</p> : null}
          <OwnerForm entity="application" id={application.id} ownerUserId={application.ownerUserId} admins={admins} returnTo={`/admin/applications/${application.id}`} />
          {application.partnerOrgId ? (
            <p><Link href={`/admin/partners/${application.partnerOrgId}`}>Open partner record</Link></p>
          ) : null}
        </section>
        <section className="card">
          <h2>Decision</h2>
          {application.status === "in_review" || application.status === "needs_info" ? (
            <form action={reviewApplication}>
              <input type="hidden" name="id" value={application.id} />
              <label className="field">
                <span>Note</span>
                <textarea name="reason" placeholder="Required to ask for more information or to decline" />
              </label>
              <div className="form-actions">
                <button name="decision" value="approved" type="submit">Accept and create partner</button>
                <button name="decision" value="needs_info" className="secondary" type="submit">Ask for more information</button>
                <button name="decision" value="rejected" className="danger" type="submit">Decline</button>
              </div>
            </form>
          ) : ["deferred", "coexistence_review", "incomplete", "duplicate"].includes(application.status) ? (
            <form action={reviewApplication}>
              <input type="hidden" name="id" value={application.id} />
              <label className="field">
                <span>Close-out reason</span>
                <textarea name="reason" required />
              </label>
              <button name="decision" value="closed" className="secondary" type="submit">Close without enrollment</button>
            </form>
          ) : (
            <p className="muted">This application already has a final status.</p>
          )}
        </section>
      </div>
      {!["approved", "rejected", "closed"].includes(application.status) ? (
        <section className="card">
          <h2>Correct submission</h2>
          <p className="muted">Saving runs the qualification rules again. An approved partner is not rewritten from here.</p>
          <form action={saveApplicationUpdate}>
            <input type="hidden" name="id" value={application.id} />
            <div className="fields">
              <label className="field"><span>Company</span><input name="companyName" defaultValue={application.companyName} required /></label>
              <label className="field"><span>Domain</span><input name="domain" defaultValue={application.domain} required /></label>
              <label className="field"><span>Contact name</span><input name="contactName" defaultValue={application.contactName} required /></label>
              <label className="field"><span>Contact email</span><input name="contactEmail" type="email" defaultValue={application.contactEmail} required /></label>
              <label className="field"><span>Country</span><input name="country" defaultValue={application.country} required /></label>
              <label className="field">
                <span>Expected referrals / month</span>
                <input name="expectedMonthlyReferrals" defaultValue={application.expectedMonthlyReferrals ?? ""} required />
              </label>
              <label className="field">
                <span>Type</span>
                <select name="partnerType" defaultValue={application.partnerType}>
                  {PARTNER_TYPES.map((item) => <option key={item} value={item}>{label(item)}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Motion</span>
                <select name="motion" defaultValue={application.motion}>
                  {MOTIONS.map((item) => <option key={item} value={item}>{label(item)}</option>)}
                </select>
              </label>
              <label className="field wide"><span>Use case</span><textarea name="useCase" defaultValue={application.useCase} required /></label>
            </div>
            <button type="submit">Update and re-check</button>
          </form>
        </section>
      ) : null}
      <section className="card">
        <h2>History</h2>
        <Timeline events={events} />
      </section>
    </>
  );
}
