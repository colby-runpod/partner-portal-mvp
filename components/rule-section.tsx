"use client";

import { useState, type ReactNode } from "react";

export function RuleSection({
  title,
  badge,
  defaultOpen = false,
  children,
}: {
  title: string;
  badge?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details
      className="settings-section"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        {title}
        {badge ? <span className="badge accent">{badge}</span> : <span aria-hidden="true">▾</span>}
      </summary>
      {children}
    </details>
  );
}
