import Link from "next/link";
import { listApplications } from "@/lib/domain";
import { formatWhen, label } from "@/lib/format";
import { Badge, Filters, PageHeader } from "@/components/ui";

export const metadata = { title: "Applications" };

const options = [
  { id: "all", label: "All" },
  { id: "in_review", label: "Needs review" },
  { id: "needs_info", label: "Needs information" },
  { id: "incomplete", label: "Incomplete" },
  { id: "duplicate", label: "Duplicates" },
  { id: "deferred", label: "Deferred" },
  { id: "coexistence_review", label: "Coexistence" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Rejected" },
  { id: "closed", label: "Closed" },
];

export default async function ApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const applications = listApplications(status && status !== "all" ? status : undefined);
  return (
    <>
      <PageHeader
        kicker="Review"
        title="Partner applications"
        lede="Complete referral applications enter review. Incomplete or duplicate submissions are saved with a reason and do not create a partner."
        action={<Link className="button secondary" href="/apply">New application</Link>}
      />
      <Filters base="/admin/applications" current={status} options={options} />
      <div className="table-wrap card">
        <table>
          <thead>
            <tr>
              <th>Company</th>
              <th>Motion</th>
              <th>Status</th>
              <th>Owner</th>
              <th>Submitted</th>
            </tr>
          </thead>
          <tbody>
            {applications.map((application) => (
              <tr key={application.id}>
                <td>
                  <Link href={`/admin/applications/${application.id}`}>{application.companyName}</Link>
                  <div className="mono">{application.domain}</div>
                </td>
                <td>{label(application.motion)}</td>
                <td><Badge value={application.status} /></td>
                <td>{application.ownerName ?? "—"}</td>
                <td>{formatWhen(application.submittedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
