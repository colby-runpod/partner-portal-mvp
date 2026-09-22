import Link from "next/link";
import { listResources } from "@/lib/domain";
import { formatDate, label } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { STAGES, TIERS } from "@/lib/types";
import { saveResource } from "@/lib/actions";

export const metadata = { title: "Resources" };

export default function ResourcesPage() {
  const resources = listResources();
  return (
    <>
      <PageHeader
        kicker="ON-03"
        title="Resource library"
        lede="Partners only see resources that match their type, tier, and lifecycle stage. Views are counted once per partner user."
      />
      <div className="table-wrap card">
        <table>
          <thead>
            <tr>
              <th>Resource</th>
              <th>Audience</th>
              <th>Version</th>
              <th>Review</th>
              <th>Views</th>
            </tr>
          </thead>
          <tbody>
            {resources.map((resource) => (
              <tr key={resource.id}>
                <td>
                  <Link href={`/admin/resources/${resource.id}`}>{resource.title}</Link>
                  <div className="muted">{resource.summary}</div>
                </td>
                <td>{label(resource.minTier)} · from {label(resource.minLifecycle)}</td>
                <td>v{resource.version}</td>
                <td>{formatDate(resource.reviewDate)} · {resource.ownerName}</td>
                <td>{resource.viewCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section className="card">
        <h2>Publish a resource</h2>
        <form action={saveResource}>
          <div className="fields">
            <label className="field"><span>Title</span><input name="title" required /></label>
            <label className="field"><span>Summary</span><input name="summary" required /></label>
            <label className="field">
              <span>Minimum tier</span>
              <select name="minTier" defaultValue="registered">{TIERS.map((tier) => <option key={tier} value={tier}>{label(tier)}</option>)}</select>
            </label>
            <label className="field">
              <span>Minimum lifecycle</span>
              <select name="minLifecycle" defaultValue="qualified">{STAGES.map((stage) => <option key={stage} value={stage}>{label(stage)}</option>)}</select>
            </label>
            <label className="field wide"><span>Body</span><textarea name="body" required /></label>
          </div>
          <button type="submit">Publish version 1</button>
        </form>
      </section>
    </>
  );
}
