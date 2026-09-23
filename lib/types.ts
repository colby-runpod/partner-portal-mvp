import type { Role } from "./access";

export const STAGES = [
  "applied",
  "qualified",
  "agreement",
  "onboarding",
  "activated",
  "performing",
] as const;

export const TIERS = ["registered", "preferred", "strategic"] as const;
export const CERTIFICATIONS = ["none", "referral_certified"] as const;
export const PARTNER_STATUSES = ["active", "paused", "suspended", "offboarded"] as const;
export const AGREEMENT_STATUSES = ["none", "sent", "signed", "declined"] as const;
export const HEALTH = ["healthy", "watch", "at_risk"] as const;
export const MOTIONS = [
  "non_link_referral",
  "affiliate_link",
  "reseller",
  "si",
  "technology",
] as const;
export const PARTNER_TYPES = ["referral", "reseller", "si", "technology", "strategic_alliance", "model", "cloud"] as const;
export const ATTRIBUTIONS = ["sourced", "influenced"] as const;
export const PRODUCT_INTERESTS = ["gpu_cloud", "serverless", "instant_clusters", "storage", "unsure"] as const;
export const RELATIONSHIPS = ["new_introduction", "existing_customer_of_partner", "active_opportunity"] as const;

export type Stage = (typeof STAGES)[number];
export type Tier = (typeof TIERS)[number];
export type Certification = (typeof CERTIFICATIONS)[number];
export type PartnerStatus = (typeof PARTNER_STATUSES)[number];
export type AgreementStatus = (typeof AGREEMENT_STATUSES)[number];
export type Health = (typeof HEALTH)[number];
export type Motion = (typeof MOTIONS)[number];
export type PartnerType = (typeof PARTNER_TYPES)[number];
export type Attribution = (typeof ATTRIBUTIONS)[number];
export type ProductInterest = (typeof PRODUCT_INTERESTS)[number];
export type Relationship = (typeof RELATIONSHIPS)[number];
export type { Role };

export const TIER_RANK: Record<Tier, number> = {
  registered: 1,
  preferred: 2,
  strategic: 3,
};

export const STAGE_RANK: Record<Stage, number> = {
  applied: 1,
  qualified: 2,
  agreement: 3,
  onboarding: 4,
  activated: 5,
  performing: 6,
};

export type Result<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  partnerOrgId: string | null;
  partnerOrgName: string | null;
};

export type PartnerOrg = {
  id: string;
  name: string;
  domain: string;
  partnerType: PartnerType;
  motion: Motion;
  lifecycle: Stage;
  status: PartnerStatus;
  tier: Tier;
  certification: Certification;
  agreementStatus: AgreementStatus;
  agreementReviewOn: string | null;
  ownerUserId: string;
  ownerName: string;
  health: Health;
  hubspotCompanyId: string | null;
  partnerstackAffiliateId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Contact = {
  id: string;
  partnerOrgId: string;
  name: string;
  email: string;
  title: string;
};

export type Application = {
  id: string;
  companyName: string;
  domain: string;
  contactName: string;
  contactEmail: string;
  partnerType: PartnerType;
  motion: Motion;
  country: string;
  useCase: string;
  expectedMonthlyReferrals: number | null;
  status: string;
  decisionReason: string | null;
  ownerUserId: string | null;
  ownerName: string | null;
  agreementStatus: AgreementStatus;
  partnerOrgId: string | null;
  duplicateOfPartnerId: string | null;
  submittedAt: string | null;
  decidedAt: string | null;
  createdAt: string;
  referenceCode: string;
};

export type ApplicationReceipt = {
  companyName: string;
  status: string;
  reason: string | null;
  referenceCode: string;
  submittedAt: string | null;
  decidedAt: string | null;
};

export type PartnerUpdate = {
  id: string;
  title: string;
  detail: string;
  href: string;
  createdAt: string;
  tone: "good" | "warn" | "bad" | "info";
};

export type Deal = {
  id: string;
  partnerOrgId: string;
  partnerName: string;
  customerName: string;
  customerDomain: string;
  title: string;
  estimatedValueCents: number;
  currency: string;
  attribution: Attribution;
  status: string;
  protectionExpiresAt: string | null;
  ownerUserId: string | null;
  ownerName: string | null;
  decisionReason: string | null;
  hubspotDealId: string | null;
  customerContactName: string | null;
  customerContactEmail: string | null;
  country: string | null;
  useCase: string | null;
  expectedCloseOn: string | null;
  relationship: string | null;
  existingCustomer: "yes" | "no" | "unknown";
  productInterest: string | null;
  submittedAt: string;
  decidedAt: string | null;
  createdAt: string;
  conflict: ProtectionConflict | null;
};

export type ProtectionConflict = {
  dealId: string;
  partnerOrgId: string;
  partnerName: string;
  protectionExpiresAt: string;
};

export type RevenueEvent = {
  id: string;
  dealId: string;
  partnerOrgId: string;
  partnerName: string;
  customerName: string;
  kind: "revenue" | "refund";
  amountCents: number;
  occurredAt: string;
  externalRef: string;
};

export type CommissionLine = {
  id: string;
  revenueEventId: string;
  dealId: string;
  partnerOrgId: string;
  partnerName: string;
  customerName: string;
  rateBps: number;
  amountCents: number;
  status: "pending_verification" | "reversed";
  note: string;
  createdAt: string;
};

export type Resource = {
  id: string;
  title: string;
  summary: string;
  body: string;
  partnerTypes: string;
  minTier: Tier;
  minLifecycle: Stage;
  version: number;
  ownerName: string;
  reviewDate: string;
  published: boolean;
  viewCount: number;
};

export type OnboardingTask = {
  id: string;
  partnerOrgId: string;
  title: string;
  required: boolean;
  sortOrder: number;
  completedAt: string | null;
  stepKey: string | null;
  section: string;
  detail: string;
};

export type AuditEvent = {
  id: string;
  entityType: string;
  entityId: string;
  actorUserId: string | null;
  actorName: string | null;
  action: string;
  note: string | null;
  createdAt: string;
};

export type ProgramSettings = {
  referralRateBps: number;
  protectionDays: number;
  payoutsEnabled: boolean;
};

export type TypeRule = {
  typeId: string;
  title: string;
  body: string;
  rateKind: "referral" | "revenue_share" | "none";
  rateBps: number;
  protectionDays: number;
  protectionApplies: boolean;
  context: string;
};

export type Note = {
  id: string;
  entityType: "partner" | "deal";
  entityId: string;
  partnerOrgId: string;
  visibility: "internal" | "shared";
  body: string;
  authorUserId: string;
  authorName: string;
  createdAt: string;
};

export type AttentionItem = {
  id: string;
  kind: "protection" | "agreement" | "onboarding" | "health" | "conflict";
  title: string;
  detail: string;
  href: string;
  tone: "warn" | "bad" | "info";
};

export type SearchHit = {
  kind: "partner" | "deal" | "application" | "resource" | "note";
  title: string;
  detail: string;
  href: string;
};
