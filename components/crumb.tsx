"use client";

import { usePathname } from "next/navigation";

const names: Array<[string, string]> = [
  ["/admin/applications", "Applications"],
  ["/admin/attention", "Attention"],
  ["/admin/partners", "Partners"],
  ["/admin/deals", "Deals"],
  ["/admin/outcomes", "Outcomes"],
  ["/admin/resources", "Resources"],
  ["/admin/settings", "Settings"],
  ["/admin/users", "Users"],
  ["/admin/scope", "Scope"],
  ["/admin/search", "Search"],
  ["/admin", "Home"],
  ["/portal/deals/new", "Register a deal"],
  ["/portal/deals", "Deals"],
  ["/portal/onboarding", "Onboarding"],
  ["/portal/outcomes", "Outcomes"],
  ["/portal/resources", "Resources"],
  ["/portal/company", "Company"],
  ["/portal/settings", "Settings"],
  ["/portal/users", "Users"],
  ["/portal/search", "Search"],
  ["/portal", "Home"],
];

export function Crumb() {
  const path = usePathname();
  const match = names.find(([href]) => href === path || (href !== "/admin" && href !== "/portal" && path.startsWith(`${href}/`)));
  const section = match?.[1] ?? "Home";
  const detail = match && path !== match[0];
  return (
    <div className="crumb">
      {detail ? <span>{section}</span> : <b>{section}</b>}
      {detail ? <><span aria-hidden="true">/</span><b>Record</b></> : null}
    </div>
  );
}
