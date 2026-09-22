import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { attentionItems, dashboard, listDeals, listApplications, recentEvents } from "@/lib/domain";
import { STAGES } from "@/lib/types";
import { label, money } from "@/lib/format";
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
  const maxStage = Math.max(1, ...STAGES.map((stage) => stats.lifecycle[stage]));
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
    meta: `${deal.partnerName}${deal.conflict ? " · conflict" : ""}`,
    status: deal.status,
  }))].slice(0, 5);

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
              <p>Latest changes across the program.</p>
            </div>
          </div>
          <Timeline events={events} />
        </section>
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Pipeline</h2>
              <p>Sourced protection is separate from influenced value.</p>
            </div>
            <Link className="view-all" href="/admin/deals">View all</Link>
          </div>
          <Link className="item" href="/admin/deals?status=approved">
            <span className="item-copy">
              <span className="item-title">Sourced pipeline</span>
              <span className="item-meta">Approved protection</span>
            </span>
            <b>{money(stats.sourcedPipelineCents)}</b>
          </Link>
          <Link className="item" href="/admin/deals">
            <span className="item-copy">
              <span className="item-title">Influenced pipeline</span>
              <span className="item-meta">No commission</span>
            </span>
            <b>{money(stats.influencedPipelineCents)}</b>
          </Link>
          <Link className="item" href="/admin/outcomes">
            <span className="item-copy">
              <span className="item-title">Realized revenue</span>
              <span className="item-meta">Recorded outcomes</span>
            </span>
            <b>{money(stats.realizedRevenueCents)}</b>
          </Link>
          <Link className="item" href="/admin/outcomes">
            <span className="item-copy">
              <span className="item-title">Commission to verify</span>
              <span className="item-meta">Not a payout</span>
            </span>
            <b>{money(stats.commissionCents)}</b>
          </Link>
        </section>
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Partners</h2>
              <p>{stats.activePartners} active. Lifecycle is separate from tier.</p>
            </div>
            <Link className="view-all" href="/admin/partners">View all</Link>
          </div>
          <div className="bars" style={{ marginTop: 8 }}>
            {STAGES.map((stage) => (
              <div className="bar-row" key={stage}>
                <span>{label(stage)}</span>
                <div className="bar"><i style={{ width: `${(stats.lifecycle[stage] / maxStage) * 100}%` }} /></div>
                <b>{stats.lifecycle[stage]}</b>
              </div>
            ))}
          </div>
          <div className="row" style={{ margin: "12px 0" }}>
            {Object.entries(stats.tiers).map(([tier, count]) => (
              <span key={tier} className="badge">{label(tier)} {count}</span>
            ))}
          </div>
          <Link className="item" href="/admin/applications?status=in_review">
            <span className="item-copy">
              <span className="item-title">Applications in review</span>
              <span className="item-meta">Not yet a partner</span>
            </span>
            <b>{stats.inReviewApplications}</b>
          </Link>
        </section>
      </div>
    </>
  );
}
