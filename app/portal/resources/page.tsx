import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePartner } from "@/lib/auth";
import { getPartner, listResources, visibleResources } from "@/lib/domain";
import { label } from "@/lib/format";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Resources" };

export default async function PortalResourcesPage() {
  const user = await requirePartner();
  const partner = getPartner(user.partnerOrgId!);
  if (!partner) notFound();
  const resources = visibleResources(partner);
  const hidden = listResources().filter((resource) => resource.published).length - resources.length;
  return (
    <>
      <PageHeader
        kicker="ON-03"
        title="Resources"
        lede={`Showing what ${label(partner.tier)} partners can use from the ${label(partner.lifecycle)} stage.`}
      />
      {hidden > 0 ? (
        <p className="muted">{hidden === 1 ? "1 more resource unlocks" : `${hidden} more resources unlock`} when your tier or lifecycle advances. Titles stay hidden until then.</p>
      ) : null}
      <div className="stack">
        {resources.map((resource) => (
          <Link key={resource.id} href={`/portal/resources/${resource.id}`} className="card">
            <h2>{resource.title}</h2>
            <p className="muted">{resource.summary}</p>
            <span className="mono">v{resource.version}</span>
          </Link>
        ))}
      </div>
    </>
  );
}
