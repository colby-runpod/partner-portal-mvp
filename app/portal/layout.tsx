import type { ReactNode } from "react";
import { requirePartner } from "@/lib/auth";
import { Shell } from "@/components/shell";

export default async function PortalLayout({ children }: { children: ReactNode }) {
  const user = await requirePartner();
  return <Shell user={user}>{children}</Shell>;
}
