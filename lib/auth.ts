import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { isPartner, isStaff } from "./access";
import { addEvent } from "./db";
import { findUser } from "./domain";
import type { SessionUser } from "./types";

export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const id = jar.get("prm_user")?.value;
  if (!id) return null;
  const user = findUser(id);
  if (!user?.active) return null;
  return user;
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (!isStaff(user.role)) redirect("/portal");
  return user;
}

export async function requirePartner(): Promise<SessionUser> {
  const user = await requireUser();
  if (!isPartner(user.role) || !user.partnerOrgId) redirect("/admin");
  return user;
}

export async function startSession(user: SessionUser) {
  if (!user.active) {
    redirect("/?notice=Access+has+been+revoked+for+this+account.&tone=error");
  }
  const jar = await cookies();
  jar.set("prm_user", user.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
  addEvent({
    entityType: "user",
    entityId: user.id,
    actorUserId: user.id,
    action: "signed_in",
    note: isStaff(user.role) ? "Partnerships console" : user.partnerOrgName,
  });
  redirect(isStaff(user.role) ? "/admin" : "/portal");
}

export async function signIn(formData: FormData) {
  "use server";
  const user = findUser(String(formData.get("userId") ?? ""));
  if (!user) redirect("/?notice=Unknown+account.&tone=error");
  await startSession(user);
}

export async function signOut() {
  "use server";
  const jar = await cookies();
  jar.delete("prm_user");
  redirect("/");
}
