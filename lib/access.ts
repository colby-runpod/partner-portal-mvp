export const ROLES = [
  "partnerships_admin",
  "partnerships_reviewer",
  "partner_admin",
  "partner_member",
  "partner_viewer",
] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  partnerships_admin: "Partnerships admin",
  partnerships_reviewer: "Partnerships reviewer",
  partner_admin: "Company admin",
  partner_member: "Member",
  partner_viewer: "Viewer",
};

export const ROLE_DETAIL: Record<Role, string> = {
  partnerships_admin: "Program rules, staff access, and every review.",
  partnerships_reviewer: "Applications, deals, outcomes, and partner records. Program rules and Partnerships access stay with an admin.",
  partner_admin: "Users at the company, deal registration, onboarding, and outcomes.",
  partner_member: "Deal registration, onboarding, and outcomes. Sign-in changes stay with a company admin.",
  partner_viewer: "Read only. Deals, onboarding, outcomes, and resources stay visible. Registration and checklist updates stay with an admin or member.",
};

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

export function isStaff(role: Role): boolean {
  return role === "partnerships_admin" || role === "partnerships_reviewer";
}

export function isPartner(role: Role): boolean {
  return role === "partner_admin" || role === "partner_member" || role === "partner_viewer";
}

export function canManageProgram(role: Role): boolean {
  return role === "partnerships_admin";
}

export function canManageStaff(role: Role): boolean {
  return role === "partnerships_admin";
}

export function canRegisterDeals(role: Role): boolean {
  return role !== "partner_viewer";
}

export function canWriteNotes(role: Role): boolean {
  return role !== "partner_viewer";
}

export function canCompleteOnboarding(role: Role): boolean {
  return role !== "partner_viewer";
}

export function rolesActorCanAssign(actorRole: Role, targetSide: "staff" | "partner"): Role[] {
  if (actorRole === "partnerships_admin") {
    return targetSide === "staff"
      ? ["partnerships_admin", "partnerships_reviewer"]
      : ["partner_admin", "partner_member", "partner_viewer"];
  }
  if (actorRole === "partnerships_reviewer" && targetSide === "partner") {
    return ["partner_member", "partner_viewer"];
  }
  if (actorRole === "partner_admin" && targetSide === "partner") {
    return ["partner_admin", "partner_member", "partner_viewer"];
  }
  return [];
}
