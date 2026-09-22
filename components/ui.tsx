import Link from "next/link";
import type { ReactNode } from "react";
import type { AuditEvent } from "@/lib/types";
import { eventLabel, formatWhen, toneFor, label } from "@/lib/format";

export function Badge({ value }: { value: string }) {
  return <span className={`badge ${toneFor(value)}`}>{label(value)}</span>;
}

export function PageHeader({
  kicker,
  title,
  lede,
  action,
}: {
  kicker?: string;
  title: string;
  lede?: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-head">
      <div>
        {kicker ? <p className="kicker">{kicker}</p> : null}
        <h1>{title}</h1>
        {lede ? <p className="lede">{lede}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Filters({
  base,
  current,
  options,
}: {
  base: string;
  current?: string;
  options: Array<{ id: string; label: string }>;
}) {
  return (
    <div className="filters row" style={{ marginBottom: 16 }}>
      {options.map((option) => {
        const active = (current ?? "all") === option.id;
        const href = option.id === "all" ? base : `${base}?status=${option.id}`;
        return (
          <Link key={option.id} href={href} data-active={active ? "true" : "false"}>
            {option.label}
          </Link>
        );
      })}
    </div>
  );
}

export function Timeline({ events }: { events: AuditEvent[] }) {
  if (!events.length) return <p className="empty">No history yet.</p>;
  return (
    <ol className="timeline">
      {events.map((event) => (
        <li key={event.id}>
          <b>{eventLabel(event.action)}</b>
          <span>
            {formatWhen(event.createdAt)}
            {event.actorName ? ` · ${event.actorName}` : ""}
          </span>
          {event.note ? <p>{event.note}</p> : null}
        </li>
      ))}
    </ol>
  );
}

export function Callout({
  tone,
  title,
  children,
}: {
  tone: "good" | "warn" | "bad" | "info";
  title: string;
  children: ReactNode;
}) {
  return (
    <div className={`callout ${tone}`}>
      <strong>{title}</strong>
      <p>{children}</p>
    </div>
  );
}
