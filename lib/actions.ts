"use server";

import { redirect } from "next/navigation";
import { canRegisterDeals, isPartner, isRole, isStaff } from "./access";
import { requireAdmin, requireUser, startSession } from "./auth";
import {
  addContact,
  addNote,
  addOnboardingTask,
  advanceLifecycle,
  createApplication,
  createPortalUser,
  decideApplication,
  decideDeal,
  findUserByEmail,
  nextQueueItem,
  publishResource,
  recordRefund,
  recordRevenue,
  setAgreement,
  setCertification,
  setHealth,
  setPartnerStatus,
  setReferences,
  setRecordOwner,
  setReviewDate,
  setUserActive,
  setUserRole,
  setTask,
  setTier,
  submitDeal,
  updateApplication,
  updateContact,
  updateDeal,
  updateNote,
  updatePartnerIdentity,
  updateTypeRule,
  updateUserProfile,
  removeContact,
} from "./domain";
import type {
  AgreementStatus,
  Certification,
  Health,
  Motion,
  PartnerStatus,
  PartnerType,
  Stage,
  Tier,
} from "./types";

export async function signInWithEmail(formData: FormData) {
  const user = findUserByEmail(String(formData.get("email") ?? ""));
  if (!user) redirect("/?notice=No+account+uses+that+email.&tone=error");
  await startSession(user);
}

export async function signInWithProvider(formData: FormData) {
  const provider = String(formData.get("provider") ?? "That method");
  redirect(`/?notice=${encodeURIComponent(`${provider} sign-in is not connected yet. Continue with your email.`)}&tone=error`);
}

function go(path: string, message?: string, tone: "ok" | "error" = "ok"): never {
  if (!message) redirect(path);
  const [base, query] = path.split("?");
  const params = new URLSearchParams(query ?? "");
  params.set("notice", message);
  params.set("tone", tone);
  redirect(`${base}?${params.toString()}`);
}

function read(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "");
}

function safePath(path: string, fallback: string): string {
  const value = path.split("?")[0];
  if (value === "/portal" || value.startsWith("/portal/") || value.startsWith("/admin/")) return value;
  return fallback;
}

function dealFromForm(formData: FormData) {
  return {
    customerName: read(formData, "customerName"),
    customerDomain: read(formData, "customerDomain"),
    title: read(formData, "title"),
    estimatedValue: read(formData, "estimatedValue"),
    note: read(formData, "note"),
    customerContactName: read(formData, "customerContactName"),
    customerContactEmail: read(formData, "customerContactEmail"),
    country: read(formData, "country"),
    useCase: read(formData, "useCase"),
    expectedCloseOn: read(formData, "expectedCloseOn"),
    relationship: read(formData, "relationship"),
    existingCustomer: read(formData, "existingCustomer"),
    productInterest: read(formData, "productInterest"),
    attribution: read(formData, "attribution"),
    hubspotDealId: read(formData, "hubspotDealId"),
  };
}

export async function submitApplication(formData: FormData) {
  const result = createApplication({
    companyName: read(formData, "companyName"),
    domain: read(formData, "domain"),
    contactName: read(formData, "contactName"),
    contactEmail: read(formData, "contactEmail"),
    partnerType: read(formData, "partnerType") as PartnerType,
    motion: read(formData, "motion") as Motion,
    country: read(formData, "country"),
    useCase: read(formData, "useCase"),
    expectedMonthlyReferrals: read(formData, "expectedMonthlyReferrals"),
  });
  if (!result.ok) go("/apply", result.error, "error");
  const messages: Record<string, string> = {
    in_review: "Application submitted and queued for qualification.",
    incomplete: "Saved as incomplete. It was not queued until the missing fields are provided.",
    duplicate: "Recorded as a duplicate. A second organization was not created.",
    deferred: "Recorded and parked. This motion is outside the initial non-link referral workflow.",
    coexistence_review:
      "Recorded and not enrolled.",
  };
  const email = read(formData, "contactEmail").trim().toLowerCase();
  const params = new URLSearchParams({
    email,
    code: result.data.referenceCode,
  });
  go(`/apply/status?${params.toString()}`, messages[result.data.status] ?? "Application recorded.");
}

async function reviewApplicationDecision(
  formData: FormData,
  decision: "approved" | "rejected" | "closed" | "needs_info",
) {
  const actor = await requireAdmin();
  const id = read(formData, "id");
  const result = decideApplication(id, decision, read(formData, "reason"), actor);
  if (!result.ok) go(`/admin/applications/${id}`, result.error, "error");
  if (decision === "needs_info") {
    go(`/admin/applications/${id}`, "Asked for more information. The applicant can see the reason with their reference code.");
  }
  if (result.data.partnerOrgId) {
    const next = nextQueueItem(`/admin/applications/${id}`);
    go(
      `/admin/partners/${result.data.partnerOrgId}`,
      next
        ? `Application accepted. Partner organization created. Sign-in email: check the partner record. Next in the queue: ${next.title}.`
        : "Application accepted. Partner organization created.",
    );
  }
  openNext(`/admin/applications/${id}`, decision === "rejected" ? "Application declined." : "Application closed.");
}

export async function acceptApplication(formData: FormData) {
  await reviewApplicationDecision(formData, "approved");
}

export async function requestApplicationInfo(formData: FormData) {
  await reviewApplicationDecision(formData, "needs_info");
}

export async function declineApplication(formData: FormData) {
  await reviewApplicationDecision(formData, "rejected");
}

export async function closeApplication(formData: FormData) {
  await reviewApplicationDecision(formData, "closed");
}

export async function reviewApplication(formData: FormData) {
  const decision = read(formData, "decision");
  if (decision !== "approved" && decision !== "rejected" && decision !== "closed" && decision !== "needs_info") {
    go(`/admin/applications/${read(formData, "id")}`, "Choose accept, more information, or decline.", "error");
  }
  await reviewApplicationDecision(formData, decision);
}

export async function moveLifecycle(formData: FormData) {
  const actor = await requireAdmin();
  const id = read(formData, "id");
  const result = advanceLifecycle(id, actor, read(formData, "overrideNote"));
  go(`/admin/partners/${id}`, result.ok ? "Lifecycle updated." : result.error, result.ok ? "ok" : "error");
}

export async function changeTier(formData: FormData) {
  const actor = await requireAdmin();
  const id = read(formData, "id");
  const result = setTier(id, read(formData, "tier") as Tier, actor);
  go(`/admin/partners/${id}`, result.ok ? "Tier updated. Certification and lifecycle were not changed." : result.error, result.ok ? "ok" : "error");
}

export async function changeCertification(formData: FormData) {
  const actor = await requireAdmin();
  const id = read(formData, "id");
  const result = setCertification(id, read(formData, "certification") as Certification, actor);
  go(`/admin/partners/${id}`, result.ok ? "Certification updated. Tier and lifecycle were not changed." : result.error, result.ok ? "ok" : "error");
}

export async function changeStatus(formData: FormData) {
  const actor = await requireAdmin();
  const id = read(formData, "id");
  const status = read(formData, "status") as PartnerStatus;
  const result = setPartnerStatus(id, status, actor);
  const message =
    status === "offboarded" || status === "suspended"
      ? "Status updated and partner access revoked."
      : "Status updated.";
  go(`/admin/partners/${id}`, result.ok ? message : result.error, result.ok ? "ok" : "error");
}

export async function changeAgreement(formData: FormData) {
  const actor = await requireAdmin();
  const id = read(formData, "id");
  const result = setAgreement(id, read(formData, "agreement") as AgreementStatus, actor);
  go(`/admin/partners/${id}`, result.ok ? "Agreement updated." : result.error, result.ok ? "ok" : "error");
}

export async function changeHealth(formData: FormData) {
  const actor = await requireAdmin();
  const id = read(formData, "id");
  const result = setHealth(id, read(formData, "health") as Health, actor);
  go(`/admin/partners/${id}`, result.ok ? "Health updated." : result.error, result.ok ? "ok" : "error");
}

export async function changeReferences(formData: FormData) {
  const actor = await requireAdmin();
  const id = read(formData, "id");
  const result = setReferences(id, read(formData, "hubspot"), read(formData, "partnerstack"), actor);
  go(`/admin/partners/${id}`, result.ok ? "References saved. No system sync was run." : result.error, result.ok ? "ok" : "error");
}

export async function toggleTask(formData: FormData) {
  const actor = await requireUser();
  const result = setTask(read(formData, "taskId"), read(formData, "completed") === "1", actor);
  const next = isStaff(actor.role) ? `/admin/partners/${read(formData, "orgId")}` : "/portal/onboarding";
  go(next, result.ok ? "Checklist updated." : result.error, result.ok ? "ok" : "error");
}

export async function createDeal(formData: FormData) {
  const actor = await requireUser();
  if (!canRegisterDeals(actor.role)) {
    go("/portal/deals", "Viewers can follow deals. A company admin or member registers them.", "error");
  }
  const orgId = isPartner(actor.role) ? actor.partnerOrgId : read(formData, "orgId");
  if (!orgId) go("/portal/deals/new", "Missing partner organization.", "error");
  const result = submitDeal(orgId, dealFromForm(formData), actor);
  if (!result.ok) {
    go(isStaff(actor.role) ? `/admin/partners/${orgId}` : "/portal/deals/new", result.error, "error");
  }
  go(
    isStaff(actor.role) ? `/admin/deals/${result.data.id}` : `/portal/deals/${result.data.id}`,
    "Deal submitted for review.",
  );
}

async function reviewDealDecision(formData: FormData, decision: "approved" | "rejected" | "lost") {
  const actor = await requireAdmin();
  const id = read(formData, "id");
  const result = decideDeal(id, decision, read(formData, "reason"), actor);
  if (!result.ok) go(`/admin/deals/${id}`, result.error, "error");
  openNext(`/admin/deals/${id}`, "Deal decision recorded.");
}

export async function approveDeal(formData: FormData) {
  await reviewDealDecision(formData, "approved");
}

export async function declineDeal(formData: FormData) {
  await reviewDealDecision(formData, "rejected");
}

export async function reviewDeal(formData: FormData) {
  const decision = read(formData, "decision");
  if (decision !== "approved" && decision !== "rejected" && decision !== "lost") {
    go(`/admin/deals/${read(formData, "id")}`, "Choose approve or decline.", "error");
  }
  await reviewDealDecision(formData, decision);
}

function openNext(stay: string, done: string): never {
  const next = nextQueueItem(stay);
  if (next) go(next.href, `${done} Next: ${next.title}.`);
  go(stay, `${done} Nothing else is waiting.`);
}

export async function addRevenue(formData: FormData) {
  const actor = await requireAdmin();
  const id = read(formData, "id");
  const result = recordRevenue(id, read(formData, "amount"), actor);
  go(`/admin/deals/${id}`, result.ok ? "Revenue recorded. Sourced commission is pending verification, not payout." : result.error, result.ok ? "ok" : "error");
}

export async function addRefund(formData: FormData) {
  const actor = await requireAdmin();
  const id = read(formData, "id");
  const result = recordRefund(id, read(formData, "amount"), actor);
  go(`/admin/deals/${id}`, result.ok ? "Refund recorded and sourced commission reversed." : result.error, result.ok ? "ok" : "error");
}

export async function saveResource(formData: FormData) {
  const actor = await requireAdmin();
  const result = publishResource(
    {
      id: read(formData, "id") || undefined,
      title: read(formData, "title"),
      summary: read(formData, "summary"),
      body: read(formData, "body"),
      minTier: read(formData, "minTier") as Tier,
      minLifecycle: read(formData, "minLifecycle") as Stage,
    },
    actor,
  );
  if (!result.ok) go("/admin/resources", result.error, "error");
  go(`/admin/resources/${result.data.id}`, "Resource published.");
}

export async function saveContact(formData: FormData) {
  const actor = await requireAdmin();
  const orgId = read(formData, "orgId");
  const result = addContact(
    orgId,
    { name: read(formData, "name"), email: read(formData, "email"), title: read(formData, "title") },
    actor,
  );
  go(`/admin/partners/${orgId}`, result.ok ? "Contact added. This does not create a portal login." : result.error, result.ok ? "ok" : "error");
}

export async function saveNote(formData: FormData) {
  const actor = await requireUser();
  const entityType = read(formData, "entityType") === "deal" ? "deal" : "partner";
  const entityId = read(formData, "entityId");
  const requested = read(formData, "visibility") === "internal" ? "internal" : "shared";
  const result = addNote(
    { entityType, entityId, visibility: requested, body: read(formData, "body") },
    actor,
  );
  const fallback = isStaff(actor.role) ? "/admin" : "/portal";
  const returnTo = read(formData, "returnTo");
  const path = returnTo.split("?")[0];
  const next = path === "/portal" || path.startsWith("/portal/") || path.startsWith("/admin/") ? path : fallback;
  go(next, result.ok ? "Note saved." : result.error, result.ok ? "ok" : "error");
}

export async function saveProgramSettings(formData: FormData) {
  const actor = await requireAdmin();
  const percent = Number(read(formData, "ratePercent"));
  const days = Number(read(formData, "protectionDays"));
  if (!Number.isFinite(percent) || !Number.isInteger(days)) {
    go("/admin/settings", "Enter a rate and a whole number of protection days.", "error");
  }
  const result = updateTypeRule(
    read(formData, "typeId"),
    {
      rateKind: read(formData, "rateKind"),
      rateBps: Math.round(percent * 100),
      protectionDays: days,
      protectionApplies: read(formData, "protectionApplies") === "1",
      context: read(formData, "context"),
    },
    actor,
  );
  go("/admin/settings", result.ok ? "Program rule saved. Payouts stay off." : result.error, result.ok ? "ok" : "error");
}

export async function saveDealUpdate(formData: FormData) {
  const actor = await requireUser();
  const id = read(formData, "id");
  const fallback = isStaff(actor.role) ? `/admin/deals/${id}` : `/portal/deals/${id}`;
  const result = updateDeal(id, dealFromForm(formData), actor);
  if (!result.ok) go(fallback, result.error, "error");
  go(fallback, result.data.changed ? "Registration updated." : "No changes to save.");
}

export async function saveApplicationUpdate(formData: FormData) {
  const actor = await requireAdmin();
  const id = read(formData, "id");
  const result = updateApplication(
    id,
    {
      companyName: read(formData, "companyName"),
      domain: read(formData, "domain"),
      contactName: read(formData, "contactName"),
      contactEmail: read(formData, "contactEmail"),
      partnerType: read(formData, "partnerType") as PartnerType,
      motion: read(formData, "motion") as Motion,
      country: read(formData, "country"),
      useCase: read(formData, "useCase"),
      expectedMonthlyReferrals: read(formData, "expectedMonthlyReferrals"),
    },
    actor,
  );
  go(
    `/admin/applications/${id}`,
    result.ok ? `Application updated. Status is now ${result.data.status.replaceAll("_", " ")}.` : result.error,
    result.ok ? "ok" : "error",
  );
}

export async function saveContactUpdate(formData: FormData) {
  const actor = await requireAdmin();
  const orgId = read(formData, "orgId");
  const result = updateContact(
    read(formData, "contactId"),
    { name: read(formData, "name"), email: read(formData, "email"), title: read(formData, "title") },
    actor,
  );
  go(`/admin/partners/${orgId}`, result.ok ? "Contact updated." : result.error, result.ok ? "ok" : "error");
}

export async function deleteContact(formData: FormData) {
  const actor = await requireAdmin();
  const orgId = read(formData, "orgId");
  const result = removeContact(read(formData, "contactId"), actor);
  go(`/admin/partners/${orgId}`, result.ok ? "Contact removed." : result.error, result.ok ? "ok" : "error");
}

export async function savePartnerIdentity(formData: FormData) {
  const actor = await requireAdmin();
  const id = read(formData, "id");
  const result = updatePartnerIdentity(id, read(formData, "name"), read(formData, "domain"), actor);
  go(`/admin/partners/${id}`, result.ok ? "Partner profile updated." : result.error, result.ok ? "ok" : "error");
}

export async function saveReviewDate(formData: FormData) {
  const actor = await requireAdmin();
  const id = read(formData, "id");
  const result = setReviewDate(id, read(formData, "reviewDate"), actor);
  go(`/admin/partners/${id}`, result.ok ? "Agreement review date updated. No reminder is sent." : result.error, result.ok ? "ok" : "error");
}

export async function saveUserProfile(formData: FormData) {
  const actor = await requireUser();
  const fallback = isStaff(actor.role) ? "/admin/settings" : "/portal/settings";
  const first = read(formData, "firstName").trim();
  const last = read(formData, "lastName").trim();
  const name = first ? `${first} ${last}`.trim() : read(formData, "name");
  const result = updateUserProfile(
    read(formData, "userId") || actor.id,
    { name, email: read(formData, "email") },
    actor,
  );
  const next = safePath(read(formData, "returnTo"), fallback);
  if (!result.ok) go(next, result.error, "error");
  go(next, result.data.changed ? "Profile updated." : "No changes to save.");
}

export async function saveNoteUpdate(formData: FormData) {
  const actor = await requireUser();
  const fallback = isStaff(actor.role) ? "/admin" : "/portal";
  const result = updateNote(
    read(formData, "noteId"),
    { body: read(formData, "body"), visibility: read(formData, "visibility") },
    actor,
  );
  go(safePath(read(formData, "returnTo"), fallback), result.ok ? "Note updated." : result.error, result.ok ? "ok" : "error");
}

export async function savePortalUser(formData: FormData) {
  const actor = await requireUser();
  const role = read(formData, "role");
  if (!isRole(role)) go(isStaff(actor.role) ? "/admin/users" : "/portal/users", "Choose a role.", "error");
  const fallback = isStaff(role) ? "/admin/users" : isStaff(actor.role) ? `/admin/partners/${read(formData, "partnerOrgId")}` : "/portal/users";
  const result = createPortalUser(
    {
      name: read(formData, "name"),
      email: read(formData, "email"),
      role,
      partnerOrgId: isStaff(role) ? null : read(formData, "partnerOrgId") || actor.partnerOrgId,
      title: read(formData, "title"),
    },
    actor,
  );
  go(
    safePath(read(formData, "returnTo"), fallback),
    result.ok ? "Sign-in added. They use that email on the login page. No password is stored." : result.error,
    result.ok ? "ok" : "error",
  );
}

export async function saveUserRole(formData: FormData) {
  const actor = await requireUser();
  const fallback = isStaff(actor.role) ? "/admin/users" : "/portal/users";
  const role = read(formData, "role");
  if (!isRole(role)) go(fallback, "Choose a role.", "error");
  const result = setUserRole(read(formData, "userId"), role, actor);
  go(safePath(read(formData, "returnTo"), fallback), result.ok ? "Role updated." : result.error, result.ok ? "ok" : "error");
}

export async function saveUserAccess(formData: FormData) {
  const actor = await requireUser();
  const fallback = isStaff(actor.role) ? "/admin/settings" : "/portal";
  const result = setUserActive(read(formData, "userId"), read(formData, "active") === "1", actor);
  go(safePath(read(formData, "returnTo"), fallback), result.ok ? "Access updated." : result.error, result.ok ? "ok" : "error");
}

export async function saveOwner(formData: FormData) {
  const actor = await requireAdmin();
  const entity = read(formData, "entity");
  const kind = entity === "deal" || entity === "application" || entity === "partner" ? entity : "partner";
  const id = read(formData, "id");
  const fallback = kind === "deal" ? `/admin/deals/${id}` : kind === "application" ? `/admin/applications/${id}` : `/admin/partners/${id}`;
  const result = setRecordOwner(kind, id, read(formData, "ownerUserId"), actor);
  go(safePath(read(formData, "returnTo"), fallback), result.ok ? "Owner updated." : result.error, result.ok ? "ok" : "error");
}

export async function saveTask(formData: FormData) {
  const actor = await requireAdmin();
  const orgId = read(formData, "orgId");
  const result = addOnboardingTask(
    orgId,
    { title: read(formData, "title"), required: read(formData, "required") === "1" },
    actor,
  );
  go(`/admin/partners/${orgId}`, result.ok ? "Onboarding task added." : result.error, result.ok ? "ok" : "error");
}

