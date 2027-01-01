import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { attentionItems, dashboard, listDeals, listApplications, recentEvents } from "@/lib/domain";
import { Badge, Timeline } from "@/components/ui";

export const metadata = { title: "Home" };

export default async function OverviewPage() {
  const user = await getSessionUser();
  const first = user?.name.split(" ")[0] ?? "there";
  const stats = dashboard();
  const applications = listApplications("in_review");
  const deals = listDeals().filter((deal) => deal.status === "in_review");
  const events = recentEvents(6);
  const attention = attentionItems();
  const waiting = [...applications.map((application) => ({
    key: application.id,
    href: `/admin/applications/${application.id}`,
    title: application.companyName,
    meta: "Application",
    status: application.status,
  })), ...deals.map((deal) => ({
    key: deal.id,
    href: `/admin/deals/${deal.id}`,
    title: deal.customerName,
    meta: `${deal.partnerName}${deal.conflict ? " · conflict" : ""}${deal.existingCustomer === "yes" ? " · existing customer" : ""}`,
    status: deal.status,
  }))].slice(0, 6);

  return (
    <>
      <div className="welcome-row">
        <h1>Welcome, {first}!</h1>
        <Link className="button" href="/admin/attention">Review queue</Link>
      </div>
      <section className="promo">
        <div>
          <h2>{attention[0] ? attention[0].title : "Nothing is waiting"}</h2>
          <p>{attention[0] ? attention[0].detail : "Applications, conflicts, and review dates are clear."}</p>
        </div>
        {attention[0] ? <Link className="button" href={attention[0].href}>Open it</Link> : null}
      </section>
      <div className="dash">
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Needs a decision</h2>
              <p>Applications and registrations waiting on Partnerships.</p>
            </div>
            <Link className="view-all" href="/admin/attention">View all</Link>
          </div>
          {waiting.length === 0 ? <p className="empty">Nothing is waiting.</p> : null}
          {waiting.map((item) => (
            <Link className="item" key={item.key} href={item.href}>
              <span className="item-copy">
                <span className="item-title">{item.title}</span>
                <span className="item-meta">{item.meta}</span>
              </span>
              <Badge value={item.status} />
            </Link>
          ))}
        </section>
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Recent history</h2>
              <p>Latest changes across the evaluation records.</p>
            </div>
          </div>
          <Timeline events={events} />
        </section>
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Queue</h2>
              <p>Open the application and deal queues from here.</p>
            </div>
          </div>
          <Link className="item" href="/admin/applications?status=in_review">
            <span className="item-copy">
              <span className="item-title">Applications in review</span>
              <span className="item-meta">Not yet a partner</span>
            </span>
            <b>{stats.inReviewApplications}</b>
          </Link>
          <Link className="item" href="/admin/deals?status=in_review">
            <span className="item-copy">
              <span className="item-title">Deals in review</span>
              <span className="item-meta">Includes the seeded conflict and existing-customer case</span>
            </span>
            <b>{deals.length}</b>
          </Link>
          <Link className="item" href="/admin/partners">
            <span className="item-copy">
              <span className="item-title">Active partners</span>
              <span className="item-meta">Each partner sees only their organization</span>
            </span>
            <b>{stats.activePartners}</b>
          </Link>
        </section>
      </div>
    </>
  );
}
