import type { ReactNode } from "react";
import { requireAdmin } from "@/lib/auth";
import { attentionItems } from "@/lib/domain";
import { Shell } from "@/components/shell";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireAdmin();
  return <Shell user={user} attentionCount={attentionItems().length}>{children}</Shell>;
}
