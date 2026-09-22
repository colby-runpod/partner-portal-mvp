"use client";

import { useEffect, useRef } from "react";

export function SideSearch({ action, label }: { action: string; label: string }) {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        input.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <form className="side-search" action={action}>
      <svg viewBox="0 0 24 24" aria-hidden="true" className="nav-icon">
        <circle cx="11" cy="11" r="6" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M16 16l4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <input ref={input} name="q" type="search" placeholder="Search" aria-label={label} />
      <kbd>⌘K</kbd>
    </form>
  );
}
