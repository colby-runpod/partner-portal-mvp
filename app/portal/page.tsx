import Link from "next/link";
import { notFound } from "next/navigation";
import { canRegisterDeals } from "@/lib/access";
import { requirePartner } from "@/lib/auth";
import { getPartner, listDeals, listPartnerUpdates, listTasks } from "@/lib/domain";
import { daysUntil, formatDate, formatWhen, money } from "@/lib/format";
import { Badge } from "@/components/ui";

export const metadata = { title: "Home" };

export default async function PortalHome() {
  const user = await requirePartner();
  const partner = getPartner(user.partnerOrgId!);
  if (!partner) notFound();
  const tasks = listTasks(partner.id);
  const deals = listDeals({ partnerOrgId: partner.id });
  const required = tasks.filter((task) => task.required);
  const done = required.filter((task) => task.completedAt).length;
  const openDeals = deals.filter((deal) => ["in_review", "approved"].includes(deal.status));
  const expiring = openDeals.filter((deal) => {
    const days = daysUntil(deal.protectionExpiresAt);
    return deal.status === "approved" && days !== null && days >= 0 && days <= 30;
  });
  const openTasks = required.filter((task) => !task.completedAt);
  const updates = listPartnerUpdates(partner.id);
  const waiting = openDeals.filter((deal) => deal.status === "in_review");
  const canRegister = canRegisterDeals(user.role);
  const step = partner.status === "suspended" || partner.status === "offboarded"
    ? {
        title: "This organization is paused",
        body: "Partnerships turned sign-in limits on. Your history stays on the company record.",
        href: "/portal/company",
        action: "View company",
      }
    : openTasks.length
      ? {
          title: openTasks[0].title,
          body: `${openTasks.length} required onboarding step${openTasks.length === 1 ? "" : "s"} still open. Finishing them does not change your tier or certification.`,
          href: "/portal/onboarding",
          action: "Continue",
        }
      : expiring[0]
        ? {
            title: `${expiring[0].customerName} protection is ending`,
            body: `The window closes ${formatDate(expiring[0].protectionExpiresAt?.slice(0, 10) ?? null)}. Partnerships decides whether it can be extended.`,
            href: `/portal/deals/${expiring[0].id}`,
            action: "Open the deal",
          }
        : deals.length === 0
          ? canRegister
            ? {
                title: "Register your first customer",
                body: "Protection starts only after Partnerships approves the customer domain.",
                href: "/portal/deals/new",
                action: "Register a deal",
              }
            : {
                title: "Deals your team registers show up here",
                body: "A company admin or member submits the customer. You can follow the review from Deals.",
                href: "/portal/deals",
                action: "View deals",
              }
          : waiting[0]
            ? {
                title: `${waiting[0].customerName} is in review`,
                body: "Partnerships still has to accept or reject that registration. You can update it until they decide.",
                href: `/portal/deals/${waiting[0].id}`,
                action: "View registration",
              }
            : canRegister
              ? {
                  title: "You're clear to register another customer",
                  body: "Open deals are protected or closed. A new registration starts another review.",
                  href: "/portal/deals/new",
                  action: "Register a deal",
                }
              : {
                  title: "Your team can register another customer",
                  body: "Open deals are protected or closed. A company admin or member starts the next review.",
                  href: "/portal/deals",
                  action: "View deals",
                };
  return (
    <>
      <div className="welcome-row">
        <h1>Welcome, {user.name.split(" ")[0]}!</h1>
        {canRegister ? <Link className="button" href="/portal/deals/new">New deal</Link> : null}
      </div>
      <section className="promo">
        <div>
          <h2>{step.title}</h2>
          <p>{step.body}</p>
        </div>
        <Link className="button" href={step.href}>{step.action}</Link>
      </section>
      <div className="dash">
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Open deals</h2>
              <p>Registrations still in review or inside a protection window.</p>
            </div>
            <Link className="view-all" href="/portal/deals">View all</Link>
          </div>
          {openDeals.length === 0 ? <p className="empty">No open registrations.</p> : null}
          {openDeals.slice(0, 5).map((deal) => (
            <Link className="item" key={deal.id} href={`/portal/deals/${deal.id}`}>
              <span className="item-copy">
                <span className="item-title">{deal.customerName}</span>
                <span className="item-meta">{deal.title} · {money(deal.estimatedValueCents)}</span>
              </span>
              <Badge value={deal.status} />
            </Link>
          ))}
        </section>
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Standing</h2>
              <p>{partner.name}</p>
            </div>
            <Link className="view-all" href="/portal/company">View all</Link>
          </div>
          <div className="item">
            <span className="item-copy"><span className="item-title">Lifecycle</span><span className="item-meta">Separate from tier</span></span>
            <Badge value={partner.lifecycle} />
          </div>
          <div className="item">
            <span className="item-copy"><span className="item-title">Tier</span><span className="item-meta">Separate from certification</span></span>
            <Badge value={partner.tier} />
          </div>
          <div className="item">
            <span className="item-copy"><span className="item-title">Agreement</span><span className="item-meta">Owner {partner.ownerName}</span></span>
            <Badge value={partner.agreementStatus} />
          </div>
          <div className="item">
            <span className="item-copy"><span className="item-title">Certification</span><span className="item-meta">Does not set the tier</span></span>
            <Badge value={partner.certification} />
          </div>
          <div className="item">
            <span className="item-copy"><span className="item-title">Status</span></span>
            <Badge value={partner.status} />
          </div>
        </section>
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Onboarding</h2>
              <p>{done} of {required.length} required</p>
            </div>
            <Link className="view-all" href="/portal/onboarding">View all</Link>
          </div>
          <div className="progress" style={{ margin: "12px 0" }}>
            <i style={{ width: `${required.length ? (done / required.length) * 100 : 0}%` }} />
          </div>
          {openTasks.slice(0, 3).map((task) => (
            <Link className="item" key={task.id} href="/portal/onboarding">
              <span className="item-copy">
                <span className="item-title">{task.title}</span>
                <span className="item-meta">Required</span>
              </span>
            </Link>
          ))}
          {openTasks.length === 0 ? <p className="empty">Required steps are complete. Partnerships moves the lifecycle when the gates are met.</p> : null}
        </section>
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Updates</h2>
              <p>Decisions, shared notes, and revenue for this organization.</p>
            </div>
            <Link className="view-all" href="/portal/company">View all</Link>
          </div>
          {updates.length === 0 ? <p className="empty">Nothing has changed yet. Partnerships posts a decision here.</p> : null}
          {updates.map((update) => (
            <Link className="item" key={update.id} href={update.href}>
              <span className="item-copy">
                <span className="item-title">{update.title}</span>
                <span className="item-meta">{update.detail}{update.detail ? " · " : ""}{formatWhen(update.createdAt)}</span>
              </span>
            </Link>
          ))}
        </section>
      </div>
    </>
  );
}
