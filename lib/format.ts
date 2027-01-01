import type { Stage, Tier } from "./types";

const STAGE_LABEL: Record<string, string> = {
  applied: "Applied",
  qualified: "Qualified",
  agreement: "Agreement",
  onboarding: "Onboarding",
  activated: "Activated",
  performing: "Performing",
};

const TIER_LABEL: Record<string, string> = {
  registered: "Registered",
  preferred: "Preferred",
  strategic: "Strategic",
};

const LABELS: Record<string, string> = {
  ...STAGE_LABEL,
  ...TIER_LABEL,
  none: "None",
  referral_certified: "Referral certified",
  active: "Active",
  paused: "Paused",
  suspended: "Suspended",
  offboarded: "Offboarded",
  sent: "Sent",
  signed: "Signed",
  declined: "Declined",
  healthy: "Healthy",
  watch: "Watch",
  at_risk: "At risk",
  non_link_referral: "Referral",
  affiliate_link: "Affiliate link",
  reseller: "Reseller",
  si: "SI / consulting",
  technology: "Technology / integration",
  referral: "Referral",
  strategic_alliance: "Strategic alliance",
  model: "Model / AI",
  cloud: "Cloud and marketplace",
  sourced: "Sourced",
  influenced: "Influenced",
  gpu_cloud: "GPU cloud",
  serverless: "Serverless",
  instant_clusters: "Instant clusters",
  storage: "Storage",
  unsure: "Not sure yet",
  new_introduction: "New introduction",
  existing_customer_of_partner: "Existing customer of the partner",
  active_opportunity: "Active opportunity",
  unknown: "Not captured",
  yes: "Yes",
  no: "No",
  in_review: "In review",
  needs_info: "Needs more information",
  approved: "Approved",
  rejected: "Rejected",
  incomplete: "Incomplete",
  duplicate: "Duplicate",
  deferred: "Deferred",
  coexistence_review: "Coexistence review",
  closed: "Closed",
  submitted: "Submitted",
  expired: "Expired",
  won: "Won",
  lost: "Lost",
  pending_verification: "Pending verification",
  reversed: "Reversed",
  revenue: "Revenue",
  refund: "Refund",
  admin: "Partnerships",
  partner: "Partner",
};

const EVENT_LABEL: Record<string, string> = {
  signed_in: "Signed in",
  application_submitted: "Application submitted",
  application_incomplete: "Application marked incomplete",
  application_duplicate: "Duplicate application recorded",
  application_deferred: "Application deferred",
  application_coexistence: "Sent to coexistence review",
  application_needs_info: "More information requested",
  application_approved: "Application approved",
  application_rejected: "Application rejected",
  application_closed: "Application closed",
  partner_created: "Partner organization created",
  lifecycle_advanced: "Lifecycle advanced",
  lifecycle_override: "Lifecycle gate overridden",
  tier_changed: "Tier changed",
  certification_changed: "Certification changed",
  status_changed: "Status changed",
  access_revoked: "Partner access revoked",
  agreement_changed: "Agreement updated",
  health_changed: "Health updated",
  references_updated: "External references updated",
  task_completed: "Onboarding task completed",
  task_reopened: "Onboarding task reopened",
  deal_submitted: "Deal submitted",
  deal_approved: "Deal approved",
  deal_rejected: "Deal rejected",
  deal_lost: "Deal marked lost",
  protection_expired: "Protection expired",
  revenue_recorded: "Revenue recorded",
  refund_recorded: "Refund recorded",
  commission_calculated: "Commission calculated",
  commission_reversed: "Commission reversed",
  resource_published: "Resource version published",
  resource_viewed: "Resource viewed",
  note_shared: "Note shared",
  note_internal: "Internal note added",
  contact_added: "Contact added",
  contact_updated: "Contact updated",
  contact_removed: "Contact removed",
  program_updated: "Program settings updated",
  deal_updated: "Registration updated",
  application_updated: "Application updated",
  partner_profile_updated: "Partner profile updated",
  agreement_review_updated: "Agreement review date updated",
  name_updated: "Name updated",
  email_updated: "Sign-in email updated",
  user_added: "Sign-in added",
  role_changed: "Role changed",
  access_disabled: "Sign-in turned off",
  access_enabled: "Sign-in turned on",
  owner_reassigned: "Owner reassigned",
  note_updated: "Note updated",
  task_added: "Onboarding task added",
};

const TONE: Record<string, string> = {
  approved: "good",
  signed: "good",
  active: "good",
  healthy: "good",
  won: "good",
  performing: "good",
  strategic: "accent",
  preferred: "accent",
  referral_certified: "accent",
  sourced: "info",
  in_review: "info",
  needs_info: "warn",
  submitted: "info",
  qualified: "info",
  onboarding: "info",
  activated: "info",
  pending_verification: "warn",
  watch: "warn",
  sent: "warn",
  incomplete: "warn",
  deferred: "warn",
  coexistence_review: "warn",
  influenced: "warn",
  expired: "bad",
  rejected: "bad",
  duplicate: "bad",
  declined: "bad",
  suspended: "bad",
  offboarded: "bad",
  at_risk: "bad",
  lost: "bad",
  reversed: "bad",
  refund: "bad",
  paused: "neutral",
  closed: "neutral",
  none: "neutral",
  registered: "neutral",
};

export function label(value: string | null | undefined): string {
  if (!value) return "—";
  return LABELS[value] ?? value.replaceAll("_", " ");
}

export function eventLabel(action: string): string {
  return EVENT_LABEL[action] ?? label(action);
}

export function toneFor(value: string): string {
  return TONE[value] ?? "neutral";
}

export function money(cents: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(cents / 100);
}

export function formatWhen(iso: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(iso));
}

export function formatDate(day: string | null): string {
  if (!day) return "—";
  return formatWhen(`${day}T00:00:00.000Z`);
}

export function rateLabel(bps: number): string {
  return `${(bps / 100).toFixed(bps % 100 === 0 ? 0 : 2)}%`;
}

export function protectionPhrase(iso: string | null, status: string): string {
  if (status === "in_review" || status === "submitted") return "Starts if approved";
  if (status === "rejected" || status === "lost") return "None";
  if (status === "won") return "Closed";
  if (status === "approved" && !iso) return "No domain protection";
  const days = daysUntil(iso);
  if (status === "expired" || (days !== null && days < 0)) return iso ? `Ended ${formatWhen(iso)}` : "Ended";
  if (days === null) return "—";
  if (days === 0) return "Ends today";
  if (days === 1) return "1 day left";
  return `${days} days left`;
}

export function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  const target = new Date(iso.includes("T") ? iso : `${iso}T00:00:00.000Z`);
  const today = new Date();
  const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const end = Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate());
  return Math.round((end - start) / 86_400_000);
}

export function reviewUrgency(day: string | null): "none" | "ok" | "soon" | "overdue" {
  if (!day) return "none";
  const today = new Date().toISOString().slice(0, 10);
  if (day < today) return "overdue";
  const soon = new Date();
  soon.setUTCDate(soon.getUTCDate() + 30);
  if (day <= soon.toISOString().slice(0, 10)) return "soon";
  return "ok";
}

export function nextStage(stage: Stage): Stage | null {
  const order: Stage[] = [
    "applied",
    "qualified",
    "agreement",
    "onboarding",
    "activated",
    "performing",
  ];
  const index = order.indexOf(stage);
  return index >= 0 && index < order.length - 1 ? order[index + 1] : null;
}

export function tierLabel(tier: Tier): string {
  return TIER_LABEL[tier];
}

export function dollarsToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const cents = Math.round(Number(cleaned) * 100);
  if (!Number.isFinite(cents) || cents <= 0) return null;
  return cents;
}

export function normalizeDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/^www\./, "");
}

export function isEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.trim());
}
