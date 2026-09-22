import { notFound } from "next/navigation";
import { requirePartner } from "@/lib/auth";
import { canSeeResource, getPartner, getResource, recordResourceView } from "@/lib/domain";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Resource" };

export default async function PortalResourcePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePartner();
  const partner = getPartner(user.partnerOrgId!);
  const { id } = await params;
  const resource = getResource(id);
  if (!partner || !resource || !canSeeResource(partner, resource)) notFound();
  recordResourceView(id, user);
  return (
    <>
      <PageHeader kicker={`Version ${resource.version}`} title={resource.title} lede={resource.summary} />
      <section className="card">
        <p>{resource.body}</p>
      </section>
    </>
  );
}
