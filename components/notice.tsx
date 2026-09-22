"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

function NoticeText() {
  const params = useSearchParams();
  const notice = params.get("notice");
  if (!notice) return null;
  const tone = params.get("tone") === "error" ? "error" : "ok";
  return <div className={`flash ${tone}`}>{notice}</div>;
}

export function Notice() {
  return (
    <Suspense fallback={null}>
      <NoticeText />
    </Suspense>
  );
}
