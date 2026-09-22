import Link from "next/link";
import { signOut } from "@/lib/auth";

export function AccountMenu({
  name,
  detail,
  settingsHref,
}: {
  name: string;
  detail: string;
  settingsHref: string;
}) {
  const parts = name.trim().split(/\s+/);
  const initials = (parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : name.slice(0, 2)).toUpperCase();
  return (
    <details className="account-menu">
      <summary className="account-chip" aria-label={name}>
        <span className="avatar">{initials}</span>
      </summary>
      <div className="menu">
        <p><b>{name}</b><span>{detail}</span></p>
        <Link className="menu-item" href={settingsHref}>Settings</Link>
        <form action={signOut}>
          <button type="submit" className="menu-item">Sign out</button>
        </form>
      </div>
    </details>
  );
}
