import { notFound } from "next/navigation";
import { saveResource } from "@/lib/actions";
import { getResource } from "@/lib/domain";
import { formatDate, label } from "@/lib/format";
import { STAGES, TIERS } from "@/lib/types";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Resource" };

export default async function ResourceDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const resource = getResource(id);
  if (!resource) notFound();
  return (
    <>
      <PageHeader
        kicker={`Version ${resource.version} · ${resource.viewCount} partner views`}
        title={resource.title}
        lede={resource.summary}
      />
      <section className="card">
        <p>{resource.body}</p>
        <p className="muted">
          Visible to {resource.partnerTypes} partners at {label(resource.minTier)} or above, from {label(resource.minLifecycle)}.
          Owner {resource.ownerName}. Review {formatDate(resource.reviewDate)}.
        </p>
      </section>
      <section className="card">
        <h2>Replace with a new version</h2>
        <form action={saveResource}>
          <input type="hidden" name="id" value={resource.id} />
          <div className="fields">
            <label className="field"><span>Title</span><input name="title" defaultValue={resource.title} required /></label>
            <label className="field"><span>Summary</span><input name="summary" defaultValue={resource.summary} required /></label>
            <label className="field">
              <span>Minimum tier</span>
              <select name="minTier" defaultValue={resource.minTier}>{TIERS.map((tier) => <option key={tier} value={tier}>{label(tier)}</option>)}</select>
            </label>
            <label className="field">
              <span>Minimum lifecycle</span>
              <select name="minLifecycle" defaultValue={resource.minLifecycle}>{STAGES.map((stage) => <option key={stage} value={stage}>{label(stage)}</option>)}</select>
            </label>
            <label className="field wide"><span>Body</span><textarea name="body" defaultValue={resource.body} required /></label>
          </div>
          <button type="submit">Publish next version</button>
        </form>
      </section>
    </>
  );
}
