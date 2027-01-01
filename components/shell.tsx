import Link from "next/link";
import type { ReactNode } from "react";
import { isPartner, ROLE_LABEL } from "@/lib/access";
import type { SessionUser } from "@/lib/types";
import { AccountMenu } from "./account-menu";
import { Crumb } from "./crumb";
import { EvalBanner } from "./eval-banner";
import { RunpodLockup } from "./brand";
import { NavLinks, type NavGroup } from "./nav-links";
import { SideSearch } from "./side-search";

const adminNav: NavGroup[] = [
  {
    items: [
      { href: "/admin", label: "Home", icon: "home" },
      { href: "/admin/attention", label: "Attention", icon: "bell" },
      { href: "/admin/applications", label: "Applications", icon: "inbox" },
      { href: "/admin/partners", label: "Partners", icon: "partners" },
      { href: "/admin/users", label: "Users", icon: "partners" },
      { href: "/admin/deals", label: "Deals", icon: "deals" },
    ],
  },
];

const portalNav: NavGroup[] = [
  {
    items: [
      { href: "/portal", label: "Home", icon: "home" },
      { href: "/portal/company", label: "Company", icon: "building" },
      { href: "/portal/users", label: "Users", icon: "partners" },
      { href: "/portal/deals", label: "Deals", icon: "deals" },
      { href: "/portal/onboarding", label: "Onboarding", icon: "check" },
    ],
  },
];

export function Shell({
  user,
  attentionCount = 0,
  children,
}: {
  user: SessionUser;
  attentionCount?: number;
  children: ReactNode;
}) {
  const partner = isPartner(user.role);
  const home = partner ? "/portal" : "/admin";
  return (
    <div className="app">
      <header className="topbar">
        <Link href={home} className="brand" aria-label="Runpod home">
          <RunpodLockup height={20} />
        </Link>
        <Crumb />
        <div className="topbar-actions">
          {partner ? null : (
            <Link className="icon-btn" href="/admin/attention" aria-label={attentionCount ? `Attention, ${attentionCount} waiting` : "Attention"}>
              <svg viewBox="0 0 24 24" aria-hidden="true" className="nav-icon">
                <path d="M6 16h12l-1.2-2V9a4.8 4.8 0 0 0-9.6 0v5zM10 16.5a2 2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
              </svg>
              {attentionCount > 0 ? <i className="dot" /> : null}
            </Link>
          )}
          <Link className="org-chip" href={partner ? "/portal/company" : "/admin/partners"}>
            <span>Org</span>
            <b>{partner ? user.partnerOrgName ?? "Partner" : "Runpod"}</b>
            <svg viewBox="0 0 24 24" aria-hidden="true" className="nav-icon">
              <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
          <AccountMenu
            name={user.name}
            detail={ROLE_LABEL[user.role]}
            settingsHref={partner ? "/portal/settings" : "/admin/settings"}
          />
        </div>
      </header>
      <div className="workspace">
        <aside className="aside">
          <SideSearch
            action={partner ? "/portal/search" : "/admin/search"}
            label={partner ? "Search your deals" : "Search partners, deals, applications"}
          />
          <NavLinks groups={partner ? portalNav : adminNav} />
        </aside>
        <div className="main">
          <EvalBanner />
          <div className="content">{children}</div>
        </div>
      </div>
    </div>
  );
}
