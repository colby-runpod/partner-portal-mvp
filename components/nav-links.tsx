"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string; icon: IconName };
export type NavGroup = { label?: string; icon?: IconName; items: NavItem[] };

type IconName = "home" | "inbox" | "partners" | "deals" | "chart" | "book" | "flag" | "check" | "bell" | "building" | "sliders";

export function NavLinks({ groups }: { groups: NavGroup[] }) {
  const pathname = usePathname();
  return (
    <div className="nav-groups">
      {groups.map((group) =>
        group.label ? (
          <NavSection key={group.label} group={group as NavGroup & { label: string }} pathname={pathname} />
        ) : (
          <nav className="nav" key={group.items.map((item) => item.href).join()}>
            {group.items.map((item) => (
              <NavLink key={item.href} item={item} pathname={pathname} />
            ))}
          </nav>
        ),
      )}
    </div>
  );
}

function NavSection({ group, pathname }: { group: NavGroup & { label: string }; pathname: string }) {
  const [open, setOpen] = useState(true);
  return (
    <details
      className="nav-group"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        {group.icon ? <Icon name={group.icon} /> : null}
        {group.label}
        <svg viewBox="0 0 24 24" aria-hidden="true" className="nav-icon chev">
          <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <nav className="nav nested">
        {group.items.map((item) => (
          <NavLink key={item.href} item={item} pathname={pathname} />
        ))}
      </nav>
    </details>
  );
}

function NavLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = item.href === "/admin" || item.href === "/portal"
    ? pathname === item.href
    : pathname === item.href || pathname.startsWith(`${item.href}/`);
  return (
    <Link href={item.href} data-active={active ? "true" : "false"}>
      <Icon name={item.icon} />
      {item.label}
    </Link>
  );
}

function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, string> = {
    home: "M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z",
    inbox: "M4 6h16v12H4zM4 6l8 7 8-7",
    partners: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16.5 11a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM3.5 19c.4-2.4 2.3-4 4.5-4s4.1 1.6 4.5 4M14 15c1.7 0 3.3 1 3.8 3",
    deals: "M5 7h14v11H5zM8 7V5h8v2M8 12h8M8 15h5",
    chart: "M5 19V9M10 19V5M15 19v-7M20 19H4",
    book: "M6 5h9a3 3 0 0 1 3 3v11H8a2 2 0 0 0-2 2V5zM6 5a2 2 0 0 0-2 2v12",
    flag: "M6 20V4m0 0h9l-1.5 3L15 10H6",
    check: "M8 12.5 10.5 15 16 9M5 5h14v14H5z",
    bell: "M6 16h12l-1.2-2V9a4.8 4.8 0 0 0-9.6 0v5zM10 16.5a2 2 0 0 0 4 0",
    building: "M4 20V7l8-3 8 3v13M9 20v-4h6v4M9 9h.01M15 9h.01M9 13h.01M15 13h.01",
    sliders: "M4 8h16M4 16h16M8 6v4M16 14v4",
  };
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="nav-icon">
      <path d={paths[name]} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
