import { randomUUID } from "node:crypto";
import { canCompleteOnboarding, canManageProgram, canRegisterDeals, canWriteNotes, isPartner, isRole, isStaff, rolesActorCanAssign } from "./access";
import { addEvent, getDb, mintReferenceCode } from "./db";
import type { Role } from "./access";
import { ONBOARDING_STEPS, PARTNER_TYPE_GUIDE, TYPE_RULE_DEFAULTS } from "./onboarding";
import {
  daysUntil,
  dollarsToCents,
  isEmail,
  nextStage,
  normalizeDomain,
  reviewUrgency,
} from "./format";
import {
  MOTIONS,
  PARTNER_TYPES,
  PRODUCT_INTERESTS,
  RELATIONSHIPS,
  STAGE_RANK,
  STAGES,
  TIER_RANK,
  type AgreementStatus,
  type Application,
  type ApplicationReceipt,
  type AttentionItem,
  type Attribution,
  type AuditEvent,
  type Certification,
  type CommissionLine,
  type Contact,
  type Deal,
  type Health,
  type Motion,
  type Note,
  type OnboardingTask,
  type PartnerOrg,
  type PartnerStatus,
  type PartnerUpdate,
  type PartnerType,
  type ProgramSettings,
  type ProtectionConflict,
  type Resource,
  type Result,
  type RevenueEvent,
  type SearchHit,
  type SessionUser,
  type Stage,
  type Tier,
  type TypeRule,
} from "./types";

type Row = Record<string, unknown>;

function str(row: Row, key: string): string {
  return String(row[key]);
}
function num(row: Row, key: string): number {
  return Number(row[key]);
}
function maybe(row: Row, key: string): string | null {
  const value = row[key];
  return value == null || value === "" ? null : String(value);
}
function maybeNum(row: Row, key: string): number | null {
  const value = row[key];
  return value == null ? null : Number(value);
}

export function nowIso(): string {
  return new Date().toISOString();
}

function commissionCents(amountCents: number, rateBps: number): number {
  return Math.round((amountCents * rateBps) / 10_000);
}

export function getSettings(): ProgramSettings {
  const row = getDb().prepare("SELECT * FROM program_settings WHERE id = 1").get() as Row;
  const reseller = listTypeRules().find((rule) => rule.typeId === "reseller");
  return {
    referralRateBps: reseller?.rateBps ?? num(row, "referral_rate_bps"),
    protectionDays: reseller?.protectionDays ?? num(row, "protection_days"),
    payoutsEnabled: num(row, "payouts_enabled") === 1,
  };
}

export function listTypeRules(): TypeRule[] {
  const rows = getDb().prepare("SELECT * FROM type_rules").all() as Row[];
  const byId = new Map(rows.map((row) => [str(row, "type_id"), row]));
  return PARTNER_TYPE_GUIDE.map((type) => {
    const row = byId.get(type.id);
    const fallback = TYPE_RULE_DEFAULTS.find((rule) => rule.id === type.id);
    return {
      typeId: type.id,
      title: type.title,
      body: type.body,
      rateKind: (row ? str(row, "rate_kind") : fallback?.rateKind ?? "none") as TypeRule["rateKind"],
      rateBps: row ? num(row, "rate_bps") : fallback?.rateBps ?? 0,
      protectionDays: row ? num(row, "protection_days") : fallback?.protectionDays ?? 90,
      protectionApplies: row ? num(row, "protection_applies") === 1 : fallback?.protectionApplies ?? false,
      context: row ? str(row, "context") : fallback?.context ?? type.body,
    };
  });
}

export function ruleForPartnerType(partnerType: string): TypeRule {
  const guide = PARTNER_TYPE_GUIDE.find((type) => type.matches.includes(partnerType)) ?? PARTNER_TYPE_GUIDE[0];
  return listTypeRules().find((rule) => rule.typeId === guide.id) ?? listTypeRules()[0];
}

export function listUsers(): SessionUser[] {
  const rows = getDb()
    .prepare(
      `SELECT u.*, p.name AS partner_name
       FROM users u
       LEFT JOIN partner_orgs p ON p.id = u.partner_org_id
       ORDER BY u.role DESC, u.name`,
    )
    .all() as Row[];
  return rows.map(mapUser);
}

export function findUserByEmail(email: string): SessionUser | null {
  const row = getDb()
    .prepare(
      `SELECT u.*, p.name AS partner_name
       FROM users u
       LEFT JOIN partner_orgs p ON p.id = u.partner_org_id
       WHERE lower(u.email) = lower(?)`,
    )
    .get(email.trim()) as Row | undefined;
  return row ? mapUser(row) : null;
}

export function findUser(id: string): SessionUser | null {
  const row = getDb()
    .prepare(
      `SELECT u.*, p.name AS partner_name
       FROM users u
       LEFT JOIN partner_orgs p ON p.id = u.partner_org_id
       WHERE u.id = ?`,
    )
    .get(id) as Row | undefined;
  return row ? mapUser(row) : null;
}

function mapUser(row: Row): SessionUser {
  return {
    id: str(row, "id"),
    name: str(row, "name"),
    email: str(row, "email"),
    role: str(row, "role") as SessionUser["role"],
    active: num(row, "active") === 1,
    partnerOrgId: maybe(row, "partner_org_id"),
    partnerOrgName: maybe(row, "partner_name"),
  };
}

export function refreshExpiredDeals() {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id FROM deals
       WHERE status = 'approved' AND protection_expires_at IS NOT NULL AND protection_expires_at < ?`,
    )
    .all(nowIso()) as Row[];
  const update = db.prepare(
    `UPDATE deals
     SET status = 'expired',
         decision_reason = CASE
           WHEN decision_reason IS NULL OR decision_reason = '' THEN 'Protection window ended.'
           ELSE decision_reason
         END
     WHERE id = ?`,
  );
  for (const row of rows) {
    update.run(str(row, "id"));
    addEvent({
      entityType: "deal",
      entityId: str(row, "id"),
      actorUserId: null,
      action: "protection_expired",
      note: "Approved protection reached its end date. The domain can be registered again if no other partner holds it.",
    });
  }
}

function activeProtections(): Array<ProtectionConflict & { domain: string }> {
  const rows = getDb()
    .prepare(
      `SELECT d.id, d.partner_org_id, d.customer_domain, d.protection_expires_at, p.name AS partner_name
       FROM deals d
       JOIN partner_orgs p ON p.id = d.partner_org_id
       WHERE d.status = 'approved'
         AND d.protection_expires_at IS NOT NULL
         AND d.protection_expires_at > ?`,
    )
    .all(nowIso()) as Row[];
  return rows.map((row) => ({
    dealId: str(row, "id"),
    partnerOrgId: str(row, "partner_org_id"),
    partnerName: str(row, "partner_name"),
    protectionExpiresAt: str(row, "protection_expires_at"),
    domain: str(row, "customer_domain"),
  }));
}

function conflictFor(
  protections: Array<ProtectionConflict & { domain: string }>,
  deal: { id: string; partnerOrgId: string; customerDomain: string },
): ProtectionConflict | null {
  const hit = protections.find(
    (item) =>
      item.domain === deal.customerDomain &&
      item.partnerOrgId !== deal.partnerOrgId &&
      item.dealId !== deal.id,
  );
  if (!hit) return null;
  return {
    dealId: hit.dealId,
    partnerOrgId: hit.partnerOrgId,
    partnerName: hit.partnerName,
    protectionExpiresAt: hit.protectionExpiresAt,
  };
}

function mapDeal(row: Row, conflict: ProtectionConflict | null): Deal {
  return {
    id: str(row, "id"),
    partnerOrgId: str(row, "partner_org_id"),
    partnerName: str(row, "partner_name"),
    customerName: str(row, "customer_name"),
    customerDomain: str(row, "customer_domain"),
    title: str(row, "title"),
    estimatedValueCents: num(row, "estimated_value_cents"),
    currency: str(row, "currency"),
    attribution: str(row, "attribution") as Attribution,
    status: str(row, "status"),
    protectionExpiresAt: maybe(row, "protection_expires_at"),
    ownerUserId: maybe(row, "owner_user_id"),
    ownerName: maybe(row, "owner_name"),
    decisionReason: maybe(row, "decision_reason"),
    hubspotDealId: maybe(row, "hubspot_deal_id"),
    customerContactName: maybe(row, "customer_contact_name"),
    customerContactEmail: maybe(row, "customer_contact_email"),
    country: maybe(row, "country"),
    useCase: maybe(row, "use_case"),
    expectedCloseOn: maybe(row, "expected_close_on"),
    relationship: maybe(row, "relationship"),
    existingCustomer: existingCustomer(maybe(row, "existing_customer")),
    productInterest: maybe(row, "product_interest"),
    submittedAt: str(row, "submitted_at"),
    decidedAt: maybe(row, "decided_at"),
    createdAt: str(row, "created_at"),
    conflict,
  };
}

const dealSelect = `
  SELECT d.*, p.name AS partner_name, u.name AS owner_name
  FROM deals d
  JOIN partner_orgs p ON p.id = d.partner_org_id
  LEFT JOIN users u ON u.id = d.owner_user_id
`;

export function listDeals(filter?: { partnerOrgId?: string; status?: string }): Deal[] {
  refreshExpiredDeals();
  const clauses: string[] = [];
  const params: string[] = [];
  if (filter?.partnerOrgId) {
    clauses.push("d.partner_org_id = ?");
    params.push(filter.partnerOrgId);
  }
  if (filter?.status) {
    clauses.push("d.status = ?");
    params.push(filter.status);
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const rows = getDb()
    .prepare(`${dealSelect} ${where} ORDER BY d.submitted_at DESC`)
    .all(...params) as Row[];
  const protections = activeProtections();
  return rows.map((row) =>
    mapDeal(
      row,
      conflictFor(protections, {
        id: str(row, "id"),
        partnerOrgId: str(row, "partner_org_id"),
        customerDomain: str(row, "customer_domain"),
      }),
    ),
  );
}

export function getDeal(id: string, partnerOrgId?: string): Deal | null {
  refreshExpiredDeals();
  const row = getDb().prepare(`${dealSelect} WHERE d.id = ?`).get(id) as Row | undefined;
  if (!row) return null;
  if (partnerOrgId && str(row, "partner_org_id") !== partnerOrgId) return null;
  return mapDeal(
    row,
    conflictFor(activeProtections(), {
      id: str(row, "id"),
      partnerOrgId: str(row, "partner_org_id"),
      customerDomain: str(row, "customer_domain"),
    }),
  );
}

export function listApplications(status?: string): Application[] {
  const rows = getDb()
    .prepare(
      `SELECT a.*, u.name AS owner_name
       FROM applications a
       LEFT JOIN users u ON u.id = a.owner_user_id
       ${status ? "WHERE a.status = ?" : ""}
       ORDER BY a.created_at DESC`,
    )
    .all(...(status ? [status] : [])) as Row[];
  return rows.map(mapApplication);
}

export function getApplication(id: string): Application | null {
  const row = getDb()
    .prepare(
      `SELECT a.*, u.name AS owner_name
       FROM applications a
       LEFT JOIN users u ON u.id = a.owner_user_id
       WHERE a.id = ?`,
    )
    .get(id) as Row | undefined;
  return row ? mapApplication(row) : null;
}

function mapApplication(row: Row): Application {
  return {
    id: str(row, "id"),
    companyName: str(row, "company_name"),
    domain: str(row, "domain"),
    contactName: str(row, "contact_name"),
    contactEmail: str(row, "contact_email"),
    partnerType: str(row, "partner_type") as PartnerType,
    motion: str(row, "motion") as Motion,
    country: str(row, "country"),
    useCase: str(row, "use_case"),
    expectedMonthlyReferrals: maybeNum(row, "expected_monthly_referrals"),
    status: str(row, "status"),
    decisionReason: maybe(row, "decision_reason"),
    ownerUserId: maybe(row, "owner_user_id"),
    ownerName: maybe(row, "owner_name"),
    agreementStatus: str(row, "agreement_status") as AgreementStatus,
    partnerOrgId: maybe(row, "partner_org_id"),
    duplicateOfPartnerId: maybe(row, "duplicate_of_partner_id"),
    submittedAt: maybe(row, "submitted_at"),
    decidedAt: maybe(row, "decided_at"),
    createdAt: str(row, "created_at"),
    referenceCode: maybe(row, "reference_code") ?? "",
  };
}

export function lookupApplication(email: string, code: string): ApplicationReceipt | null {
  const normalizedEmail = email.trim().toLowerCase();
  const compact = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!isEmail(normalizedEmail) || compact.length !== 8) return null;
  const rows = getDb()
    .prepare(
      `SELECT a.*, u.name AS owner_name
       FROM applications a
       LEFT JOIN users u ON u.id = a.owner_user_id
       WHERE lower(a.contact_email) = ?`,
    )
    .all(normalizedEmail) as Row[];
  const match = rows.map(mapApplication).find((application) => application.referenceCode.replace(/-/g, "") === compact);
  if (!match) return null;
  return {
    companyName: match.companyName,
    status: match.status,
    reason: match.decisionReason,
    referenceCode: match.referenceCode,
    submittedAt: match.submittedAt,
    decidedAt: match.decidedAt,
  };
}

export function listPartners(): PartnerOrg[] {
  const rows = getDb()
    .prepare(
      `SELECT p.*, u.name AS owner_name
       FROM partner_orgs p
       JOIN users u ON u.id = p.owner_user_id
       ORDER BY p.name`,
    )
    .all() as Row[];
  return rows.map(mapPartner);
}

export function getPartner(id: string): PartnerOrg | null {
  const row = getDb()
    .prepare(
      `SELECT p.*, u.name AS owner_name
       FROM partner_orgs p
       JOIN users u ON u.id = p.owner_user_id
       WHERE p.id = ?`,
    )
    .get(id) as Row | undefined;
  return row ? mapPartner(row) : null;
}

function mapPartner(row: Row): PartnerOrg {
  return {
    id: str(row, "id"),
    name: str(row, "name"),
    domain: str(row, "domain"),
    partnerType: str(row, "partner_type") as PartnerType,
    motion: str(row, "motion") as Motion,
    lifecycle: str(row, "lifecycle") as Stage,
    status: str(row, "status") as PartnerStatus,
    tier: str(row, "tier") as Tier,
    certification: str(row, "certification") as Certification,
    agreementStatus: str(row, "agreement_status") as AgreementStatus,
    agreementReviewOn: maybe(row, "agreement_review_on"),
    ownerUserId: str(row, "owner_user_id"),
    ownerName: str(row, "owner_name"),
    health: str(row, "health") as Health,
    hubspotCompanyId: maybe(row, "hubspot_company_id"),
    partnerstackAffiliateId: maybe(row, "partnerstack_affiliate_id"),
    createdAt: str(row, "created_at"),
    updatedAt: str(row, "updated_at"),
  };
}

export function listContacts(partnerOrgId: string): Contact[] {
  const rows = getDb()
    .prepare("SELECT * FROM contacts WHERE partner_org_id = ? ORDER BY name")
    .all(partnerOrgId) as Row[];
  return rows.map((row) => ({
    id: str(row, "id"),
    partnerOrgId: str(row, "partner_org_id"),
    name: str(row, "name"),
    email: str(row, "email"),
    title: str(row, "title"),
  }));
}

export function listTasks(partnerOrgId: string): OnboardingTask[] {
  const rows = getDb()
    .prepare("SELECT * FROM onboarding_tasks WHERE partner_org_id = ? ORDER BY sort_order")
    .all(partnerOrgId) as Row[];
  return rows.map((row) => ({
    id: str(row, "id"),
    partnerOrgId: str(row, "partner_org_id"),
    title: str(row, "title"),
    required: num(row, "required") === 1,
    sortOrder: num(row, "sort_order"),
    completedAt: maybe(row, "completed_at"),
    stepKey: maybe(row, "step_key"),
    section: maybe(row, "section") ?? "",
    detail: maybe(row, "detail") ?? "",
  }));
}

export function listEvents(entityType: string, entityId: string): AuditEvent[] {
  const rows = getDb()
    .prepare(
      `SELECT e.*, u.name AS actor_name
       FROM events e
       LEFT JOIN users u ON u.id = e.actor_user_id
       WHERE e.entity_type = ? AND e.entity_id = ?
       ORDER BY e.created_at DESC`,
    )
    .all(entityType, entityId) as Row[];
  return rows.map(mapEvent);
}

export function recentEvents(limit = 12): AuditEvent[] {
  const rows = getDb()
    .prepare(
      `SELECT e.*, u.name AS actor_name
       FROM events e
       LEFT JOIN users u ON u.id = e.actor_user_id
       ORDER BY e.created_at DESC
       LIMIT ?`,
    )
    .all(limit) as Row[];
  return rows.map(mapEvent);
}

function mapEvent(row: Row): AuditEvent {
  return {
    id: str(row, "id"),
    entityType: str(row, "entity_type"),
    entityId: str(row, "entity_id"),
    actorUserId: maybe(row, "actor_user_id"),
    actorName: maybe(row, "actor_name"),
    action: str(row, "action"),
    note: maybe(row, "note"),
    createdAt: str(row, "created_at"),
  };
}

export function listResources(): Resource[] {
  const rows = getDb()
    .prepare(
      `SELECT r.*,
        (SELECT COUNT(*) FROM resource_views v WHERE v.resource_id = r.id) AS view_count
       FROM resources r
       ORDER BY r.title`,
    )
    .all() as Row[];
  return rows.map(mapResource);
}

export function visibleResources(org: PartnerOrg): Resource[] {
  return listResources().filter((resource) => resource.published && canSeeResource(org, resource));
}

export function getResource(id: string): Resource | null {
  const row = getDb()
    .prepare(
      `SELECT r.*,
        (SELECT COUNT(*) FROM resource_views v WHERE v.resource_id = r.id) AS view_count
       FROM resources r WHERE r.id = ?`,
    )
    .get(id) as Row | undefined;
  return row ? mapResource(row) : null;
}

export function canSeeResource(org: PartnerOrg, resource: Resource): boolean {
  const types = resource.partnerTypes.split(",").map((item) => item.trim());
  return (
    types.includes(org.partnerType) &&
    TIER_RANK[org.tier] >= TIER_RANK[resource.minTier] &&
    STAGE_RANK[org.lifecycle] >= STAGE_RANK[resource.minLifecycle]
  );
}

function mapResource(row: Row): Resource {
  return {
    id: str(row, "id"),
    title: str(row, "title"),
    summary: str(row, "summary"),
    body: str(row, "body"),
    partnerTypes: str(row, "partner_types"),
    minTier: str(row, "min_tier") as Tier,
    minLifecycle: str(row, "min_lifecycle") as Stage,
    version: num(row, "version"),
    ownerName: str(row, "owner_name"),
    reviewDate: str(row, "review_date"),
    published: num(row, "published") === 1,
    viewCount: num(row, "view_count"),
  };
}

export function recordResourceView(resourceId: string, user: SessionUser) {
  if (!user.partnerOrgId) return;
  const org = getPartner(user.partnerOrgId);
  const resource = getResource(resourceId);
  if (!org || !resource || !canSeeResource(org, resource)) return;
  getDb()
    .prepare(
      `INSERT OR IGNORE INTO resource_views (id, resource_id, user_id, partner_org_id, viewed_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(randomUUID(), resourceId, user.id, user.partnerOrgId, nowIso());
}

export function listRevenue(partnerOrgId?: string): RevenueEvent[] {
  const rows = getDb()
    .prepare(
      `SELECT r.*, p.name AS partner_name, d.customer_name
       FROM revenue_events r
       JOIN partner_orgs p ON p.id = r.partner_org_id
       JOIN deals d ON d.id = r.deal_id
       ${partnerOrgId ? "WHERE r.partner_org_id = ?" : ""}
       ORDER BY r.occurred_at DESC`,
    )
    .all(...(partnerOrgId ? [partnerOrgId] : [])) as Row[];
  return rows.map((row) => ({
    id: str(row, "id"),
    dealId: str(row, "deal_id"),
    partnerOrgId: str(row, "partner_org_id"),
    partnerName: str(row, "partner_name"),
    customerName: str(row, "customer_name"),
    kind: str(row, "kind") as RevenueEvent["kind"],
    amountCents: num(row, "amount_cents"),
    occurredAt: str(row, "occurred_at"),
    externalRef: str(row, "external_ref"),
  }));
}

export function listCommissions(partnerOrgId?: string): CommissionLine[] {
  const rows = getDb()
    .prepare(
      `SELECT c.*, p.name AS partner_name, d.customer_name
       FROM commission_lines c
       JOIN partner_orgs p ON p.id = c.partner_org_id
       JOIN deals d ON d.id = c.deal_id
       ${partnerOrgId ? "WHERE c.partner_org_id = ?" : ""}
       ORDER BY c.created_at DESC`,
    )
    .all(...(partnerOrgId ? [partnerOrgId] : [])) as Row[];
  return rows.map((row) => ({
    id: str(row, "id"),
    revenueEventId: str(row, "revenue_event_id"),
    dealId: str(row, "deal_id"),
    partnerOrgId: str(row, "partner_org_id"),
    partnerName: str(row, "partner_name"),
    customerName: str(row, "customer_name"),
    rateBps: num(row, "rate_bps"),
    amountCents: num(row, "amount_cents"),
    status: str(row, "status") as CommissionLine["status"],
    note: str(row, "note"),
    createdAt: str(row, "created_at"),
  }));
}

export type Reconciliation = {
  ok: boolean;
  sourcedRevenueEvents: number;
  commissionLines: number;
  influencedRevenueWithCommission: number;
  overlappingProtections: string[];
  payoutsEnabled: boolean;
  netRevenueCents: number;
  netCommissionCents: number;
};

export function reconcile(): Reconciliation {
  refreshExpiredDeals();
  const db = getDb();
  const sourcedRows = db
    .prepare(
      `SELECT d.attribution AS attribution, o.partner_type AS partner_type
       FROM revenue_events r
       JOIN deals d ON d.id = r.deal_id
       JOIN partner_orgs o ON o.id = r.partner_org_id`,
    )
    .all() as Row[];
  const lines = db.prepare("SELECT COUNT(*) AS count FROM commission_lines").get() as Row;
  const influencedLeak = db
    .prepare(
      `SELECT COUNT(*) AS count
       FROM commission_lines c
       JOIN deals d ON d.id = c.deal_id
       WHERE d.attribution = 'influenced'`,
    )
    .get() as Row;
  const overlaps = db
    .prepare(
      `SELECT customer_domain, COUNT(*) AS count
       FROM deals
       WHERE status = 'approved'
         AND protection_expires_at IS NOT NULL
         AND protection_expires_at > ?
       GROUP BY customer_domain
       HAVING count > 1`,
    )
    .all(nowIso()) as Row[];
  const nets = db
    .prepare(
      `SELECT
         (SELECT COALESCE(SUM(amount_cents), 0) FROM revenue_events) AS revenue,
         (SELECT COALESCE(SUM(amount_cents), 0) FROM commission_lines) AS commission`,
    )
    .get() as Row;
  const settings = getSettings();
  const sourcedRevenueEvents = sourcedRows.filter((row) =>
    earnsCommission(str(row, "attribution"), ruleForPartnerType(str(row, "partner_type"))),
  ).length;
  const commissionLines = num(lines, "count");
  const influencedRevenueWithCommission = num(influencedLeak, "count");
  const overlappingProtections = overlaps.map((row) => str(row, "customer_domain"));
  return {
    ok:
      sourcedRevenueEvents === commissionLines &&
      influencedRevenueWithCommission === 0 &&
      overlappingProtections.length === 0 &&
      !settings.payoutsEnabled,
    sourcedRevenueEvents,
    commissionLines,
    influencedRevenueWithCommission,
    overlappingProtections,
    payoutsEnabled: settings.payoutsEnabled,
    netRevenueCents: num(nets, "revenue"),
    netCommissionCents: num(nets, "commission"),
  };
}

export type Dashboard = {
  inReviewApplications: number;
  activePartners: number;
  sourcedPipelineCents: number;
  influencedPipelineCents: number;
  realizedRevenueCents: number;
  commissionCents: number;
  lifecycle: Record<Stage, number>;
  tiers: Record<Tier, number>;
};

export function dashboard(): Dashboard {
  refreshExpiredDeals();
  const db = getDb();
  const inReview = db
    .prepare("SELECT COUNT(*) AS count FROM applications WHERE status = 'in_review'")
    .get() as Row;
  const partners = db
    .prepare("SELECT COUNT(*) AS count FROM partner_orgs WHERE status = 'active'")
    .get() as Row;
  const pipeline = db
    .prepare(
      `SELECT attribution, COALESCE(SUM(estimated_value_cents), 0) AS total
       FROM deals WHERE status = 'approved' GROUP BY attribution`,
    )
    .all() as Row[];
  const revenue = db
    .prepare("SELECT COALESCE(SUM(amount_cents), 0) AS total FROM revenue_events")
    .get() as Row;
  const commission = db
    .prepare("SELECT COALESCE(SUM(amount_cents), 0) AS total FROM commission_lines")
    .get() as Row;
  const lifecycleRows = db
    .prepare("SELECT lifecycle, COUNT(*) AS count FROM partner_orgs GROUP BY lifecycle")
    .all() as Row[];
  const tierRows = db
    .prepare("SELECT tier, COUNT(*) AS count FROM partner_orgs GROUP BY tier")
    .all() as Row[];
  const lifecycle = Object.fromEntries(STAGES.map((stage) => [stage, 0])) as Record<Stage, number>;
  for (const row of lifecycleRows) lifecycle[str(row, "lifecycle") as Stage] = num(row, "count");
  const tiers = { registered: 0, preferred: 0, strategic: 0 };
  for (const row of tierRows) tiers[str(row, "tier") as Tier] = num(row, "count");
  const sourced = pipeline.find((row) => str(row, "attribution") === "sourced");
  const influenced = pipeline.find((row) => str(row, "attribution") === "influenced");
  return {
    inReviewApplications: num(inReview, "count"),
    activePartners: num(partners, "count"),
    sourcedPipelineCents: sourced ? num(sourced, "total") : 0,
    influencedPipelineCents: influenced ? num(influenced, "total") : 0,
    realizedRevenueCents: num(revenue, "total"),
    commissionCents: num(commission, "total"),
    lifecycle,
    tiers,
  };
}

export type ApplicationInput = {
  companyName: string;
  domain: string;
  contactName: string;
  contactEmail: string;
  partnerType: PartnerType;
  motion: Motion;
  country: string;
  useCase: string;
  expectedMonthlyReferrals: string;
};

function classifyApplication(input: ApplicationInput, ignoreApplicationId?: string) {
  const companyName = input.companyName.trim();
  const domain = normalizeDomain(input.domain);
  const contactName = input.contactName.trim();
  const contactEmail = input.contactEmail.trim().toLowerCase();
  const country = input.country.trim();
  const useCase = input.useCase.trim();
  const expectedRaw = input.expectedMonthlyReferrals.trim();
  const expected = expectedRaw === "" ? null : Number(expectedRaw);
  const missing: string[] = [];
  if (!companyName) missing.push("company name");
  if (!domain.includes(".")) missing.push("a valid company domain");
  if (!contactName) missing.push("contact name");
  if (!isEmail(contactEmail)) missing.push("a valid contact email");
  if (!country) missing.push("country");
  if (!useCase) missing.push("use case");
  if (expected == null || !Number.isInteger(expected) || expected <= 0) {
    missing.push("expected monthly referrals");
  }

  const db = getDb();
  const partner = domain.includes(".")
    ? db.prepare("SELECT id, name FROM partner_orgs WHERE domain = ?").get(domain) as Row | undefined
    : undefined;
  const openApp = domain.includes(".")
    ? db.prepare(
      `SELECT id FROM applications
       WHERE domain = ? AND id != ? AND status IN ('in_review', 'approved', 'coexistence_review', 'deferred')
       LIMIT 1`,
    ).get(domain, ignoreApplicationId ?? "") as Row | undefined
    : undefined;

  let status = "in_review";
  let reason: string | null = null;
  let duplicateOf: string | null = null;
  let action = "application_submitted";
  if (missing.length) {
    status = "incomplete";
    reason = `Missing ${missing.join(", ")}.`;
    action = "application_incomplete";
  } else if (partner || openApp) {
    status = "duplicate";
    duplicateOf = partner ? str(partner, "id") : null;
    reason = partner
      ? `Domain already belongs to ${str(partner, "name")}.`
      : "An open application already exists for this domain.";
    action = "application_duplicate";
  } else if (input.motion === "affiliate_link") {
    status = "coexistence_review";
    reason = "Link-based affiliates stay in PartnerStack. This submission is recorded for coexistence review and is not enrolled.";
    action = "application_coexistence";
  } else if (input.motion !== "non_link_referral") {
    status = "deferred";
    reason = "This motion is outside the initial non-link referral workflow.";
    action = "application_deferred";
  }
  return { companyName, domain, contactName, contactEmail, country, useCase, expected, status, reason, duplicateOf, action };
}

export function createApplication(input: ApplicationInput): Result<{ id: string; status: string; referenceCode: string }> {
  const classified = classifyApplication(input);
  const { companyName, domain, contactName, contactEmail, country, useCase, expected, status, reason, duplicateOf, action } = classified;

  const id = `app_${randomUUID().slice(0, 8)}`;
  const at = nowIso();
  const db = getDb();
  const referenceCode = mintReferenceCode(db);
  db.prepare(
    `INSERT INTO applications (
      id, reference_code, company_name, domain, contact_name, contact_email, partner_type, motion, country,
      use_case, expected_monthly_referrals, status, decision_reason, owner_user_id,
      agreement_status, partner_org_id, duplicate_of_partner_id, submitted_at, decided_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'none', NULL, ?, ?, NULL, ?)`,
  ).run(
    id,
    referenceCode,
    companyName || "Unknown company",
    domain || "invalid",
    contactName || "Unknown",
    contactEmail || "invalid@example.com",
    input.partnerType,
    input.motion,
    country,
    useCase,
    expected,
    status,
    reason,
    status === "in_review" ? "user_colby" : null,
    duplicateOf,
    at,
    at,
  );
  addEvent({
    entityType: "application",
    entityId: id,
    actorUserId: null,
    action,
    note: reason ?? "Queued for qualification.",
  });
  return { ok: true, data: { id, status, referenceCode } };
}

export function updateApplication(id: string, input: ApplicationInput, actor: SessionUser): Result<{ status: string }> {
  if (!isStaff(actor.role)) return { ok: false, error: "Only Partnerships can correct an application." };
  const current = getApplication(id);
  if (!current) return { ok: false, error: "Application not found." };
  if (["approved", "rejected", "closed"].includes(current.status)) {
    return { ok: false, error: "This application is final and cannot be rewritten." };
  }
  if (!PARTNER_TYPES.includes(input.partnerType) || !MOTIONS.includes(input.motion)) {
    return { ok: false, error: "Choose a valid partner type and motion." };
  }
  const next = classifyApplication(input, id);
  const at = nowIso();
  getDb()
    .prepare(
      `UPDATE applications
       SET company_name = ?, domain = ?, contact_name = ?, contact_email = ?, partner_type = ?, motion = ?,
           country = ?, use_case = ?, expected_monthly_referrals = ?, status = ?, decision_reason = ?,
           duplicate_of_partner_id = ?, owner_user_id = ?, submitted_at = COALESCE(submitted_at, ?)
       WHERE id = ?`,
    )
    .run(
      next.companyName || "Unknown company",
      next.domain || "invalid",
      next.contactName || "Unknown",
      next.contactEmail || "invalid@example.com",
      input.partnerType,
      input.motion,
      next.country,
      next.useCase,
      next.expected,
      next.status,
      next.reason,
      next.duplicateOf,
      next.status === "in_review" ? current.ownerUserId ?? actor.id : current.ownerUserId,
      at,
      id,
    );
  addEvent({
    entityType: "application",
    entityId: id,
    actorUserId: actor.id,
    action: "application_updated",
    note: `${current.status} → ${next.status}. ${next.reason ?? "Re-checked against the qualification rules."}`,
  });
  return { ok: true, data: { status: next.status } };
}

export function decideApplication(
  id: string,
  decision: "approved" | "rejected" | "closed",
  reason: string,
  actor: SessionUser,
): Result<{ partnerOrgId?: string }> {
  const application = getApplication(id);
  if (!application) return { ok: false, error: "Application not found." };
  if (decision === "closed") {
    if (!["deferred", "coexistence_review", "incomplete", "duplicate"].includes(application.status)) {
      return { ok: false, error: "Only parked applications can be closed this way." };
    }
  } else if (application.status !== "in_review") {
    return { ok: false, error: "Only applications in review can be approved or rejected." };
  }
  if ((decision === "rejected" || decision === "closed") && !reason.trim()) {
    return { ok: false, error: "A reason is required." };
  }
  const db = getDb();
  const at = nowIso();
  if (decision === "approved") {
    if (application.motion !== "non_link_referral") {
      return { ok: false, error: "Only non-link referral applications can create a partner in this MVP." };
    }
    const existingEmail = db.prepare("SELECT id FROM users WHERE email = ?").get(application.contactEmail) as
      | Row
      | undefined;
    if (existingEmail) return { ok: false, error: "A user with this contact email already exists." };
    const orgId = `org_${randomUUID().slice(0, 8)}`;
    const userId = `user_${randomUUID().slice(0, 8)}`;
    db.exec("BEGIN");
    try {
      db.prepare(
        `INSERT INTO partner_orgs (
          id, name, domain, partner_type, motion, lifecycle, status, tier, certification,
          agreement_status, agreement_review_on, owner_user_id, health, hubspot_company_id,
          partnerstack_affiliate_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'qualified', 'active', 'registered', 'none', 'sent', NULL, ?, 'watch', NULL, NULL, ?, ?)`,
      ).run(
        orgId,
        application.companyName,
        application.domain,
        application.partnerType,
        application.motion,
        actor.id,
        at,
        at,
      );
      db.prepare(
        `INSERT INTO users (id, name, email, role, partner_org_id, active, created_at)
         VALUES (?, ?, ?, 'partner_admin', ?, 1, ?)`,
      ).run(userId, application.contactName, application.contactEmail, orgId, at);
      db.prepare(
        `INSERT INTO contacts (id, partner_org_id, name, email, title) VALUES (?, ?, ?, ?, 'Primary contact')`,
      ).run(`con_${randomUUID().slice(0, 8)}`, orgId, application.contactName, application.contactEmail);
      createTasks(db, orgId);
      db.prepare(
        `UPDATE applications
         SET status = 'approved', decision_reason = ?, owner_user_id = ?, agreement_status = 'sent',
             partner_org_id = ?, decided_at = ?
         WHERE id = ?`,
      ).run(reason.trim() || "Qualified for the non-link referral motion.", actor.id, orgId, at, id);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    addEvent({
      entityType: "application",
      entityId: id,
      actorUserId: actor.id,
      action: "application_approved",
      note: reason.trim() || "Qualified for the non-link referral motion.",
    });
    addEvent({
      entityType: "partner",
      entityId: orgId,
      actorUserId: actor.id,
      action: "partner_created",
      note: `Created from application ${application.companyName}. Tier Registered and certification None were set independently.`,
    });
    return { ok: true, data: { partnerOrgId: orgId } };
  }

  db.prepare(
    `UPDATE applications SET status = ?, decision_reason = ?, owner_user_id = ?, decided_at = ? WHERE id = ?`,
  ).run(decision, reason.trim(), actor.id, at, id);
  addEvent({
    entityType: "application",
    entityId: id,
    actorUserId: actor.id,
    action: decision === "rejected" ? "application_rejected" : "application_closed",
    note: reason.trim(),
  });
  return { ok: true, data: {} };
}

function createTasks(db: ReturnType<typeof getDb>, orgId: string) {
  const insert = db.prepare(
    `INSERT INTO onboarding_tasks (id, partner_org_id, title, required, sort_order, completed_at, step_key, section, detail)
     VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
  );
  ONBOARDING_STEPS.forEach((step, index) => {
    insert.run(`task_${orgId}_${step.key}`, orgId, step.title, step.required ? 1 : 0, index + 1, step.key, step.section, step.detail);
  });
}

export function lifecycleGate(org: PartnerOrg, to: Stage): string | null {
  if (to === "onboarding" && org.agreementStatus !== "signed") {
    return "Agreement must be signed before onboarding.";
  }
  if (to === "activated") {
    const tasks = listTasks(org.id);
    const open = tasks.filter((task) => task.required && !task.completedAt);
    if (org.agreementStatus !== "signed") return "Agreement must be signed before activation.";
    if (open.length) return `Required onboarding still open: ${open.map((task) => task.title).join(", ")}.`;
  }
  if (to === "performing") {
    const evidence = getDb()
      .prepare(
        `SELECT COUNT(*) AS count FROM deals
         WHERE partner_org_id = ? AND status IN ('approved', 'won')`,
      )
      .get(org.id) as Row;
    if (num(evidence, "count") === 0) {
      return "Performing requires an approved or won deal as evidence.";
    }
  }
  return null;
}

export function advanceLifecycle(
  orgId: string,
  actor: SessionUser,
  overrideNote: string,
): Result {
  const org = getPartner(orgId);
  if (!org) return { ok: false, error: "Partner not found." };
  if (org.status === "offboarded") return { ok: false, error: "Offboarded partners cannot change lifecycle." };
  const to = nextStage(org.lifecycle);
  if (!to) return { ok: false, error: "This partner is already at the last lifecycle stage." };
  const gate = lifecycleGate(org, to);
  if (gate && !overrideNote.trim()) return { ok: false, error: gate };
  const at = nowIso();
  getDb()
    .prepare("UPDATE partner_orgs SET lifecycle = ?, updated_at = ? WHERE id = ?")
    .run(to, at, orgId);
  if (gate) {
    getDb()
      .prepare(
        `INSERT INTO lifecycle_overrides (
          id, partner_org_id, from_stage, to_stage, missing_gate, actor_user_id, note, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(randomUUID(), orgId, org.lifecycle, to, gate, actor.id, overrideNote.trim(), at);
    addEvent({
      entityType: "partner",
      entityId: orgId,
      actorUserId: actor.id,
      action: "lifecycle_override",
      note: `${labelStage(org.lifecycle)} → ${labelStage(to)}. Gate waived: ${gate} Note: ${overrideNote.trim()}`,
    });
  } else {
    addEvent({
      entityType: "partner",
      entityId: orgId,
      actorUserId: actor.id,
      action: "lifecycle_advanced",
      note: `${labelStage(org.lifecycle)} → ${labelStage(to)}.`,
    });
  }
  return { ok: true, data: undefined };
}

function labelStage(stage: Stage): string {
  return stage.charAt(0).toUpperCase() + stage.slice(1);
}

export function setTier(orgId: string, tier: Tier, actor: SessionUser): Result {
  const org = getPartner(orgId);
  if (!org) return { ok: false, error: "Partner not found." };
  if (org.tier === tier) return { ok: false, error: "Tier is already set to that value." };
  getDb()
    .prepare("UPDATE partner_orgs SET tier = ?, updated_at = ? WHERE id = ?")
    .run(tier, nowIso(), orgId);
  const after = getPartner(orgId);
  if (!after || after.certification !== org.certification || after.lifecycle !== org.lifecycle) {
    return { ok: false, error: "Tier update touched an unrelated field." };
  }
  addEvent({
    entityType: "partner",
    entityId: orgId,
    actorUserId: actor.id,
    action: "tier_changed",
    note: `${org.tier} → ${tier}. Lifecycle and certification were left unchanged.`,
  });
  return { ok: true, data: undefined };
}

export function setCertification(orgId: string, certification: Certification, actor: SessionUser): Result {
  const org = getPartner(orgId);
  if (!org) return { ok: false, error: "Partner not found." };
  if (org.certification === certification) return { ok: false, error: "Certification is already set to that value." };
  getDb()
    .prepare("UPDATE partner_orgs SET certification = ?, updated_at = ? WHERE id = ?")
    .run(certification, nowIso(), orgId);
  addEvent({
    entityType: "partner",
    entityId: orgId,
    actorUserId: actor.id,
    action: "certification_changed",
    note: `${org.certification} → ${certification}. Tier and lifecycle were left unchanged.`,
  });
  return { ok: true, data: undefined };
}

export function setPartnerStatus(orgId: string, status: PartnerStatus, actor: SessionUser): Result {
  const org = getPartner(orgId);
  if (!org) return { ok: false, error: "Partner not found." };
  if (org.status === status) return { ok: false, error: "Status is already set to that value." };
  const db = getDb();
  db.prepare("UPDATE partner_orgs SET status = ?, updated_at = ? WHERE id = ?").run(status, nowIso(), orgId);
  addEvent({
    entityType: "partner",
    entityId: orgId,
    actorUserId: actor.id,
    action: "status_changed",
    note: `${org.status} → ${status}.`,
  });
  if (status === "offboarded" || status === "suspended") {
    db.prepare("UPDATE users SET active = 0 WHERE partner_org_id = ?").run(orgId);
    addEvent({
      entityType: "partner",
      entityId: orgId,
      actorUserId: actor.id,
      action: "access_revoked",
      note: "Partner users can no longer sign in. Their records remain for history.",
    });
  }
  if ((org.status === "suspended" || org.status === "offboarded") && (status === "active" || status === "paused")) {
    db.prepare("UPDATE users SET active = 1 WHERE partner_org_id = ?").run(orgId);
    addEvent({
      entityType: "partner",
      entityId: orgId,
      actorUserId: actor.id,
      action: "status_changed",
      note: "Partner user access restored.",
    });
  }
  return { ok: true, data: undefined };
}

export function setAgreement(orgId: string, status: AgreementStatus, actor: SessionUser): Result {
  const org = getPartner(orgId);
  if (!org) return { ok: false, error: "Partner not found." };
  let review = org.agreementReviewOn;
  if (status === "signed" && !review) {
    const date = new Date();
    date.setUTCFullYear(date.getUTCFullYear() + 1);
    review = date.toISOString().slice(0, 10);
  }
  getDb()
    .prepare(
      "UPDATE partner_orgs SET agreement_status = ?, agreement_review_on = ?, updated_at = ? WHERE id = ?",
    )
    .run(status, review, nowIso(), orgId);
  addEvent({
    entityType: "partner",
    entityId: orgId,
    actorUserId: actor.id,
    action: "agreement_changed",
    note: `${org.agreementStatus} → ${status}. Review date ${review ?? "not set"}.`,
  });
  return { ok: true, data: undefined };
}

export function setHealth(orgId: string, health: Health, actor: SessionUser): Result {
  const org = getPartner(orgId);
  if (!org) return { ok: false, error: "Partner not found." };
  getDb().prepare("UPDATE partner_orgs SET health = ?, updated_at = ? WHERE id = ?").run(health, nowIso(), orgId);
  addEvent({
    entityType: "partner",
    entityId: orgId,
    actorUserId: actor.id,
    action: "health_changed",
    note: `${org.health} → ${health}.`,
  });
  return { ok: true, data: undefined };
}

export function setReferences(
  orgId: string,
  hubspotCompanyId: string,
  partnerstackAffiliateId: string,
  actor: SessionUser,
): Result {
  const org = getPartner(orgId);
  if (!org) return { ok: false, error: "Partner not found." };
  getDb()
    .prepare(
      `UPDATE partner_orgs
       SET hubspot_company_id = ?, partnerstack_affiliate_id = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(blank(hubspotCompanyId), blank(partnerstackAffiliateId), nowIso(), orgId);
  addEvent({
    entityType: "partner",
    entityId: orgId,
    actorUserId: actor.id,
    action: "references_updated",
    note: "Manual cross-references only. HubSpot sync is not connected, and PartnerStack remains the affiliate system of record.",
  });
  return { ok: true, data: undefined };
}

function blank(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function setTask(taskId: string, completed: boolean, actor: SessionUser): Result {
  const row = getDb().prepare("SELECT * FROM onboarding_tasks WHERE id = ?").get(taskId) as Row | undefined;
  if (!row) return { ok: false, error: "Task not found." };
  if (!canCompleteOnboarding(actor.role)) {
    return { ok: false, error: "Viewers can read the checklist. A company admin or member marks a step done." };
  }
  if (isPartner(actor.role) && actor.partnerOrgId !== str(row, "partner_org_id")) {
    return { ok: false, error: "That task belongs to another partner." };
  }
  getDb()
    .prepare("UPDATE onboarding_tasks SET completed_at = ? WHERE id = ?")
    .run(completed ? nowIso() : null, taskId);
  addEvent({
    entityType: "partner",
    entityId: str(row, "partner_org_id"),
    actorUserId: actor.id,
    action: completed ? "task_completed" : "task_reopened",
    note: str(row, "title"),
  });
  return { ok: true, data: undefined };
}

export type DealInput = {
  customerName: string;
  customerDomain: string;
  title: string;
  estimatedValue: string;
  note: string;
  customerContactName: string;
  customerContactEmail: string;
  country: string;
  useCase: string;
  expectedCloseOn: string;
  relationship: string;
  existingCustomer: string;
  productInterest: string;
  attribution: string;
  hubspotDealId?: string;
};

type ParsedDeal = {
  customerName: string;
  customerDomain: string;
  title: string;
  cents: number;
  contactName: string;
  contactEmail: string;
  country: string;
  useCase: string;
  closeOn: string;
  relationship: (typeof RELATIONSHIPS)[number];
  productInterest: (typeof PRODUCT_INTERESTS)[number];
  attribution: Attribution;
  alreadyCustomer: "yes" | "no";
};

function parseDealInput(input: DealInput, currentClose: string | null): Result<ParsedDeal> {
  const customerName = input.customerName.trim();
  const customerDomain = normalizeDomain(input.customerDomain);
  const title = input.title.trim();
  const cents = dollarsToCents(input.estimatedValue);
  const contactName = input.customerContactName.trim();
  const contactEmail = input.customerContactEmail.trim().toLowerCase();
  const country = input.country.trim();
  const useCase = input.useCase.trim();
  const submittedClose = input.expectedCloseOn.trim();
  const closeOn = currentClose && submittedClose === currentClose.slice(0, 10)
    ? submittedClose
    : futureCloseDate(submittedClose);
  const relationship = RELATIONSHIPS.find((item) => item === input.relationship);
  const productInterest = PRODUCT_INTERESTS.find((item) => item === input.productInterest);
  const attribution: Attribution | undefined = input.attribution === "sourced" || input.attribution === "influenced"
    ? input.attribution
    : undefined;
  const alreadyCustomer = input.existingCustomer === "yes" || input.existingCustomer === "no"
    ? input.existingCustomer
    : null;
  if (!customerName || !customerDomain.includes(".") || !title || cents == null) {
    return { ok: false, error: "Customer, domain, opportunity, and a positive estimated value are required." };
  }
  if (!contactName || !isEmail(contactEmail)) {
    return { ok: false, error: "A customer contact name and email are required." };
  }
  if (!country || useCase.length < 12 || !closeOn) {
    return { ok: false, error: "Country, a short use case, and an expected close date within 18 months are required." };
  }
  if (!relationship || !productInterest || !attribution || !alreadyCustomer) {
    return { ok: false, error: "Attribution, relationship, product interest, and existing-customer status are required." };
  }
  return {
    ok: true,
    data: {
      customerName,
      customerDomain,
      title,
      cents,
      contactName,
      contactEmail,
      country,
      useCase,
      closeOn,
      relationship,
      productInterest,
      attribution,
      alreadyCustomer,
    },
  };
}

function existingCustomer(value: string | null): "yes" | "no" | "unknown" {
  return value === "yes" || value === "no" ? value : "unknown";
}

function futureCloseDate(raw: string): string | null {
  const value = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const today = new Date().toISOString().slice(0, 10);
  if (value < today) return null;
  const limit = new Date();
  limit.setUTCMonth(limit.getUTCMonth() + 18);
  if (value > limit.toISOString().slice(0, 10)) return null;
  return value;
}

export function submitDeal(orgId: string, input: DealInput, actor: SessionUser): Result<{ id: string }> {
  const org = getPartner(orgId);
  if (!org) return { ok: false, error: "Partner not found." };
  if (!canRegisterDeals(actor.role)) {
    return { ok: false, error: "Viewers can follow deals. A company admin or member registers them." };
  }
  if (isPartner(actor.role) && actor.partnerOrgId !== orgId) {
    return { ok: false, error: "You can only register deals for your own organization." };
  }
  if (org.status !== "active") return { ok: false, error: "This partner cannot register deals in the current status." };
  const parsed = parseDealInput(input, null);
  if (!parsed.ok) return parsed;
  const {
    customerName,
    customerDomain,
    title,
    cents,
    contactName,
    contactEmail,
    country,
    useCase,
    closeOn,
    relationship,
    productInterest,
    attribution,
    alreadyCustomer,
  } = parsed.data;
  refreshExpiredDeals();
  const duplicate = getDb()
    .prepare(
      `SELECT id FROM deals
       WHERE partner_org_id = ? AND customer_domain = ? AND status IN ('submitted', 'in_review', 'approved')`,
    )
    .get(orgId, customerDomain) as Row | undefined;
  if (duplicate) {
    return { ok: false, error: "This partner already has an open registration for that customer domain." };
  }
  const id = `deal_${randomUUID().slice(0, 8)}`;
  const at = nowIso();
  getDb()
    .prepare(
      `INSERT INTO deals (
        id, partner_org_id, customer_name, customer_domain, title, estimated_value_cents, currency,
        attribution, status, protection_expires_at, owner_user_id, decision_reason, hubspot_deal_id,
        customer_contact_name, customer_contact_email, country, use_case, expected_close_on,
        relationship, existing_customer, product_interest,
        submitted_at, decided_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'USD', ?, 'in_review', NULL, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
    )
    .run(
      id,
      orgId,
      customerName,
      customerDomain,
      title,
      cents,
      attribution,
      isStaff(actor.role) ? actor.id : "user_colby",
      contactName,
      contactEmail,
      country,
      useCase,
      closeOn,
      relationship,
      alreadyCustomer,
      productInterest,
      at,
      at,
    );
  const deal = getDeal(id);
  const context = [
    attribution === "influenced" ? "Influenced. No referral commission if approved." : "Sourced.",
    alreadyCustomer === "yes" ? "Partner reports this may already be a Runpod customer." : "Partner reports this is not an existing Runpod customer.",
    input.note.trim(),
  ].filter(Boolean).join(" ");
  addEvent({
    entityType: "deal",
    entityId: id,
    actorUserId: actor.id,
    action: "deal_submitted",
    note: deal?.conflict
      ? `Customer domain matches active protection held by ${deal.conflict.partnerName}. ${context}`.trim()
      : context,
  });
  return { ok: true, data: { id } };
}

export function updateDeal(id: string, input: DealInput, actor: SessionUser): Result<{ changed: boolean }> {
  const deal = getDeal(id);
  if (!deal) return { ok: false, error: "Deal not found." };
  if (!canRegisterDeals(actor.role)) {
    return { ok: false, error: "Viewers can follow deals. A company admin or member updates a registration." };
  }
  if (isPartner(actor.role)) {
    if (actor.partnerOrgId !== deal.partnerOrgId) {
      return { ok: false, error: "You can only update deals for your own organization." };
    }
    if (!["in_review", "submitted"].includes(deal.status)) {
      return { ok: false, error: "Only a registration still in review can be updated from the partner portal." };
    }
  }
  const parsed = parseDealInput(input, deal.expectedCloseOn);
  if (!parsed.ok) return parsed;
  const fields = parsed.data;
  const identityLocked = deal.status === "approved" || deal.status === "won";
  if (identityLocked && (fields.customerDomain !== deal.customerDomain || fields.attribution !== deal.attribution)) {
    return { ok: false, error: "Domain and attribution stay fixed once a deal is approved or won." };
  }
  refreshExpiredDeals();
  const duplicate = getDb()
    .prepare(
      `SELECT id FROM deals
       WHERE partner_org_id = ? AND customer_domain = ? AND id != ?
         AND status IN ('submitted', 'in_review', 'approved')`,
    )
    .get(deal.partnerOrgId, fields.customerDomain, id) as Row | undefined;
  if (duplicate) {
    return { ok: false, error: "This partner already has an open registration for that customer domain." };
  }
  const hubspot = isStaff(actor.role) ? blank(input.hubspotDealId ?? "") : deal.hubspotDealId;
  const changes = [
    ["Customer", deal.customerName, fields.customerName],
    ["Domain", deal.customerDomain, fields.customerDomain],
    ["Opportunity", deal.title, fields.title],
    ["Value", String(deal.estimatedValueCents), String(fields.cents)],
    ["Contact", deal.customerContactName, fields.contactName],
    ["Email", deal.customerContactEmail, fields.contactEmail],
    ["Country", deal.country, fields.country],
    ["Close", deal.expectedCloseOn, fields.closeOn],
    ["Attribution", deal.attribution, fields.attribution],
    ["HubSpot", deal.hubspotDealId, hubspot],
  ].filter(([, before, after]) => (before ?? "") !== (after ?? ""));
  getDb()
    .prepare(
      `UPDATE deals
       SET customer_name = ?, customer_domain = ?, title = ?, estimated_value_cents = ?, attribution = ?,
           customer_contact_name = ?, customer_contact_email = ?, country = ?, use_case = ?, expected_close_on = ?,
           relationship = ?, existing_customer = ?, product_interest = ?, hubspot_deal_id = ?
       WHERE id = ?`,
    )
    .run(
      fields.customerName,
      fields.customerDomain,
      fields.title,
      fields.cents,
      fields.attribution,
      fields.contactName,
      fields.contactEmail,
      fields.country,
      fields.useCase,
      fields.closeOn,
      fields.relationship,
      fields.alreadyCustomer,
      fields.productInterest,
      hubspot,
      id,
    );
  if (!changes.length && (deal.useCase ?? "") === fields.useCase && (deal.relationship ?? "") === fields.relationship && deal.existingCustomer === fields.alreadyCustomer && (deal.productInterest ?? "") === fields.productInterest) {
    return { ok: true, data: { changed: false } };
  }
  addEvent({
    entityType: "deal",
    entityId: id,
    actorUserId: actor.id,
    action: "deal_updated",
    note: changes.length ? changes.map(([label, before, after]) => `${label}: ${before || "—"} → ${after || "—"}`).join("; ") : "Registration details saved.",
  });
  return { ok: true, data: { changed: true } };
}

export function decideDeal(
  id: string,
  decision: "approved" | "rejected" | "lost",
  reason: string,
  actor: SessionUser,
): Result {
  const deal = getDeal(id);
  if (!deal) return { ok: false, error: "Deal not found." };
  if (decision === "approved" && !["in_review", "submitted", "expired"].includes(deal.status)) {
    return { ok: false, error: "This deal cannot be approved from its current status." };
  }
  if (decision === "rejected" && deal.status !== "in_review" && deal.status !== "submitted") {
    return { ok: false, error: "Only deals in review can be rejected." };
  }
  if (decision === "lost" && !["in_review", "submitted", "approved"].includes(deal.status)) {
    return { ok: false, error: "This deal cannot be marked lost." };
  }
  if ((decision === "rejected" || decision === "lost") && !reason.trim()) {
    return { ok: false, error: "A reason is required." };
  }
  if (decision === "approved" && deal.conflict) {
    return {
      ok: false,
      error: `Protection is already held by ${deal.conflict.partnerName} until ${deal.conflict.protectionExpiresAt.slice(0, 10)}. Reject this claim or wait for that window to end.`,
    };
  }
  const partner = getPartner(deal.partnerOrgId);
  const rule = ruleForPartnerType(partner?.partnerType ?? "referral");
  const at = nowIso();
  let protection: string | null = null;
  if (decision === "approved" && rule.protectionApplies) {
    const end = new Date();
    end.setUTCDate(end.getUTCDate() + rule.protectionDays);
    protection = end.toISOString();
  }
  getDb()
    .prepare(
      `UPDATE deals
       SET status = ?, decision_reason = ?, owner_user_id = ?, protection_expires_at = ?, decided_at = ?
       WHERE id = ?`,
    )
    .run(
      decision,
      reason.trim() || (decision === "approved" ? (rule.protectionApplies ? "Eligible. Protection granted." : "Eligible. This partner type does not take customer-domain protection.") : null),
      actor.id,
      protection,
      at,
      id,
    );
  addEvent({
    entityType: "deal",
    entityId: id,
    actorUserId: actor.id,
    action: decision === "approved" ? "deal_approved" : decision === "rejected" ? "deal_rejected" : "deal_lost",
    note:
      decision === "approved"
        ? rule.protectionApplies
          ? `${rule.title}. Protection for ${rule.protectionDays} days.`
          : `${rule.title}. Approved without customer-domain protection.`
        : reason.trim(),
  });
  return { ok: true, data: undefined };
}

export function recordRevenue(dealId: string, amount: string, actor: SessionUser): Result {
  const deal = getDeal(dealId);
  if (!deal) return { ok: false, error: "Deal not found." };
  if (!["approved", "won"].includes(deal.status)) {
    return { ok: false, error: "Revenue can only be recorded on an approved or won deal." };
  }
  const cents = dollarsToCents(amount);
  if (cents == null) return { ok: false, error: "Enter a positive revenue amount." };
  const settings = getSettings();
  const rule = ruleForPartnerType(getPartner(deal.partnerOrgId)?.partnerType ?? "referral");
  if (settings.payoutsEnabled) return { ok: false, error: "Payouts are disabled in this MVP." };
  const at = nowIso();
  const eventId = `rev_${randomUUID().slice(0, 8)}`;
  const ref = `bill_${randomUUID().slice(0, 8)}`;
  const db = getDb();
  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO revenue_events (id, deal_id, partner_org_id, kind, amount_cents, occurred_at, external_ref, created_at)
       VALUES (?, ?, ?, 'revenue', ?, ?, ?, ?)`,
    ).run(eventId, deal.id, deal.partnerOrgId, cents, at, ref, at);
    db.prepare("UPDATE deals SET status = 'won', decided_at = COALESCE(decided_at, ?), protection_expires_at = NULL WHERE id = ?").run(
      at,
      deal.id,
    );
    if (earnsCommission(deal.attribution, rule)) {
      const commission = commissionCents(cents, rule.rateBps);
      db.prepare(
        `INSERT INTO commission_lines (
          id, revenue_event_id, deal_id, partner_org_id, rate_bps, amount_cents, status, note, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'pending_verification', ?, ?)`,
      ).run(
        `com_${randomUUID().slice(0, 8)}`,
        eventId,
        deal.id,
        deal.partnerOrgId,
        rule.rateBps,
        commission,
        rule.rateKind === "revenue_share"
          ? "Revenue share for verification. This is not a referral commission, and no payout was sent."
          : "Referral commission for verification. No payout was sent.",
        at,
      );
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  addEvent({
    entityType: "deal",
    entityId: deal.id,
    actorUserId: actor.id,
    action: "revenue_recorded",
    note: `${ref}. ${earnsCommission(deal.attribution, rule) ? "Commission calculated for verification from the partner type rule." : "This partner type or attribution does not earn commission."}`,
  });
  return { ok: true, data: undefined };
}

export function recordRefund(dealId: string, amount: string, actor: SessionUser): Result {
  const deal = getDeal(dealId);
  if (!deal) return { ok: false, error: "Deal not found." };
  if (deal.status !== "won") return { ok: false, error: "Refunds apply only to a won deal with recognized revenue." };
  const cents = dollarsToCents(amount);
  if (cents == null) return { ok: false, error: "Enter a positive refund amount." };
  const net = getDb()
    .prepare("SELECT COALESCE(SUM(amount_cents), 0) AS total FROM revenue_events WHERE deal_id = ?")
    .get(deal.id) as Row;
  if (cents > num(net, "total")) {
    return { ok: false, error: "Refund cannot exceed the net revenue recorded on this deal." };
  }
  const rule = ruleForPartnerType(getPartner(deal.partnerOrgId)?.partnerType ?? "referral");
  const at = nowIso();
  const eventId = `rev_${randomUUID().slice(0, 8)}`;
  const ref = `refund_${randomUUID().slice(0, 8)}`;
  const db = getDb();
  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO revenue_events (id, deal_id, partner_org_id, kind, amount_cents, occurred_at, external_ref, created_at)
       VALUES (?, ?, ?, 'refund', ?, ?, ?, ?)`,
    ).run(eventId, deal.id, deal.partnerOrgId, -cents, at, ref, at);
    if (earnsCommission(deal.attribution, rule)) {
      db.prepare(
        `INSERT INTO commission_lines (
          id, revenue_event_id, deal_id, partner_org_id, rate_bps, amount_cents, status, note, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'reversed', ?, ?)`,
      ).run(
        `com_${randomUUID().slice(0, 8)}`,
        eventId,
        deal.id,
        deal.partnerOrgId,
        rule.rateBps,
        -commissionCents(cents, rule.rateBps),
        "Refund reversed the unremitted commission. No payout was sent.",
        at,
      );
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  addEvent({
    entityType: "deal",
    entityId: deal.id,
    actorUserId: actor.id,
    action: "refund_recorded",
    note: ref,
  });
  return { ok: true, data: undefined };
}

export function publishResource(
  input: {
    id?: string;
    title: string;
    summary: string;
    body: string;
    minTier: Tier;
    minLifecycle: Stage;
  },
  actor: SessionUser,
): Result<{ id: string }> {
  if (!canManageProgram(actor.role)) return { ok: false, error: "Only a Partnerships admin can publish a resource." };
  const title = input.title.trim();
  const summary = input.summary.trim();
  const body = input.body.trim();
  if (!title || !summary || !body) return { ok: false, error: "Title, summary, and body are required." };
  const at = nowIso().slice(0, 10);
  if (input.id) {
    const current = getResource(input.id);
    if (!current) return { ok: false, error: "Resource not found." };
    getDb()
      .prepare(
        `UPDATE resources
         SET title = ?, summary = ?, body = ?, min_tier = ?, min_lifecycle = ?, version = ?, review_date = ?, owner_name = ?
         WHERE id = ?`,
      )
      .run(title, summary, body, input.minTier, input.minLifecycle, current.version + 1, at, actor.name, input.id);
    addEvent({
      entityType: "resource",
      entityId: input.id,
      actorUserId: actor.id,
      action: "resource_published",
      note: `Version ${current.version + 1}.`,
    });
    return { ok: true, data: { id: input.id } };
  }
  const id = `res_${randomUUID().slice(0, 8)}`;
  getDb()
    .prepare(
      `INSERT INTO resources (
        id, title, summary, body, partner_types, min_tier, min_lifecycle, version, owner_name, review_date, published
      ) VALUES (?, ?, ?, ?, 'referral', ?, ?, 1, ?, ?, 1)`,
    )
    .run(id, title, summary, body, input.minTier, input.minLifecycle, actor.name, at);
  addEvent({
    entityType: "resource",
    entityId: id,
    actorUserId: actor.id,
    action: "resource_published",
    note: "Version 1.",
  });
  return { ok: true, data: { id } };
}

export function addContact(
  orgId: string,
  input: { name: string; email: string; title: string },
  actor: SessionUser,
): Result {
  if (!isStaff(actor.role)) return { ok: false, error: "Only Partnerships can add contacts." };
  const org = getPartner(orgId);
  if (!org) return { ok: false, error: "Partner not found." };
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const title = input.title.trim();
  if (!name || !title) return { ok: false, error: "Name and title are required." };
  if (!isEmail(email)) return { ok: false, error: "Enter a valid email." };
  const id = `con_${randomUUID().slice(0, 8)}`;
  getDb()
    .prepare("INSERT INTO contacts (id, partner_org_id, name, email, title) VALUES (?, ?, ?, ?, ?)")
    .run(id, orgId, name, email, title);
  addEvent({
    entityType: "partner",
    entityId: orgId,
    actorUserId: actor.id,
    action: "contact_added",
    note: `${name} · ${title}. A contact is a directory record, not a portal login.`,
  });
  return { ok: true, data: undefined };
}

export function updateContact(
  contactId: string,
  input: { name: string; email: string; title: string },
  actor: SessionUser,
): Result {
  if (!isStaff(actor.role)) return { ok: false, error: "Only Partnerships can update contacts." };
  const row = getDb().prepare("SELECT * FROM contacts WHERE id = ?").get(contactId) as Row | undefined;
  if (!row) return { ok: false, error: "Contact not found." };
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const title = input.title.trim();
  if (!name || !title) return { ok: false, error: "Name and title are required." };
  if (!isEmail(email)) return { ok: false, error: "Enter a valid email." };
  getDb().prepare("UPDATE contacts SET name = ?, email = ?, title = ? WHERE id = ?").run(name, email, title, contactId);
  addEvent({
    entityType: "partner",
    entityId: str(row, "partner_org_id"),
    actorUserId: actor.id,
    action: "contact_updated",
    note: `${str(row, "name")} → ${name} · ${title}. A contact is still not a portal login.`,
  });
  return { ok: true, data: undefined };
}

export function removeContact(contactId: string, actor: SessionUser): Result {
  if (!isStaff(actor.role)) return { ok: false, error: "Only Partnerships can remove contacts." };
  const row = getDb().prepare("SELECT * FROM contacts WHERE id = ?").get(contactId) as Row | undefined;
  if (!row) return { ok: false, error: "Contact not found." };
  getDb().prepare("DELETE FROM contacts WHERE id = ?").run(contactId);
  addEvent({
    entityType: "partner",
    entityId: str(row, "partner_org_id"),
    actorUserId: actor.id,
    action: "contact_removed",
    note: `${str(row, "name")} · ${str(row, "email")}`,
  });
  return { ok: true, data: undefined };
}

export function updatePartnerIdentity(orgId: string, name: string, domain: string, actor: SessionUser): Result {
  if (!isStaff(actor.role)) return { ok: false, error: "Only Partnerships can update a partner profile." };
  const org = getPartner(orgId);
  if (!org) return { ok: false, error: "Partner not found." };
  const nextName = name.trim();
  const nextDomain = normalizeDomain(domain);
  if (!nextName || !nextDomain.includes(".")) return { ok: false, error: "A company name and valid domain are required." };
  const taken = getDb()
    .prepare("SELECT id FROM partner_orgs WHERE domain = ? AND id != ?")
    .get(nextDomain, orgId) as Row | undefined;
  if (taken) return { ok: false, error: "Another partner already uses that domain." };
  getDb()
    .prepare("UPDATE partner_orgs SET name = ?, domain = ?, updated_at = ? WHERE id = ?")
    .run(nextName, nextDomain, nowIso(), orgId);
  addEvent({
    entityType: "partner",
    entityId: orgId,
    actorUserId: actor.id,
    action: "partner_profile_updated",
    note: `${org.name} → ${nextName}. ${org.domain} → ${nextDomain}.`,
  });
  return { ok: true, data: undefined };
}

export function setReviewDate(orgId: string, day: string, actor: SessionUser): Result {
  if (!isStaff(actor.role)) return { ok: false, error: "Only Partnerships can set the agreement review date." };
  const org = getPartner(orgId);
  if (!org) return { ok: false, error: "Partner not found." };
  const value = day.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return { ok: false, error: "Enter a review date." };
  getDb()
    .prepare("UPDATE partner_orgs SET agreement_review_on = ?, updated_at = ? WHERE id = ?")
    .run(value, nowIso(), orgId);
  addEvent({
    entityType: "partner",
    entityId: orgId,
    actorUserId: actor.id,
    action: "agreement_review_updated",
    note: `${org.agreementReviewOn ?? "unset"} → ${value}. No reminder is sent.`,
  });
  return { ok: true, data: undefined };
}

export function listOrgUsers(orgId: string): SessionUser[] {
  return listUsers().filter((user) => user.partnerOrgId === orgId);
}

export function listAdmins(): SessionUser[] {
  return listUsers().filter((user) => isStaff(user.role));
}

function canGrant(actor: SessionUser, role: Role, partnerOrgId: string | null): boolean {
  const side = isStaff(role) ? "staff" : "partner";
  if (!rolesActorCanAssign(actor.role, side).includes(role)) return false;
  if (isStaff(role)) return partnerOrgId == null;
  return Boolean(partnerOrgId) && (actor.role !== "partner_admin" || partnerOrgId === actor.partnerOrgId);
}

function canChangeAccess(actor: SessionUser, target: SessionUser): boolean {
  if (actor.role === "partnerships_admin") return true;
  if (actor.role === "partnerships_reviewer" || actor.role === "partner_admin") {
    const sameCompany = actor.role !== "partner_admin" || target.partnerOrgId === actor.partnerOrgId;
    return sameCompany && (target.role === "partner_member" || target.role === "partner_viewer");
  }
  return false;
}

function canEditProfile(actor: SessionUser, target: SessionUser): boolean {
  if (actor.id === target.id) return true;
  if (actor.role === "partnerships_admin") return true;
  if (actor.role === "partnerships_reviewer") return isPartner(target.role);
  if (actor.role === "partner_admin") return target.partnerOrgId === actor.partnerOrgId;
  return false;
}

function activeRoleCount(role: Role, partnerOrgId: string | null, exceptId: string): number {
  const people = partnerOrgId ? listOrgUsers(partnerOrgId) : listUsers();
  return people.filter((user) => user.role === role && user.active && user.id !== exceptId).length;
}

export function createPortalUser(
  input: { name: string; email: string; role: Role; partnerOrgId: string | null; title: string },
  actor: SessionUser,
): Result<{ id: string }> {
  if (!isRole(input.role) || !canGrant(actor, input.role, input.partnerOrgId)) {
    return { ok: false, error: "You cannot grant that role." };
  }
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const title = input.title.trim();
  if (!name || name.length > 80) return { ok: false, error: "Enter a name." };
  if (!isEmail(email)) return { ok: false, error: "Enter a valid email." };
  if (findUserByEmail(email)) return { ok: false, error: "That email already has a sign-in." };
  if (isStaff(input.role)) {
    const id = `user_${randomUUID().slice(0, 8)}`;
    getDb()
      .prepare(
        `INSERT INTO users (id, name, email, role, partner_org_id, active, created_at)
         VALUES (?, ?, ?, ?, NULL, 1, ?)`,
      )
      .run(id, name, email, input.role, nowIso());
    addEvent({
      entityType: "user",
      entityId: id,
      actorUserId: actor.id,
      action: "user_added",
      note: `${name} · ${email}. ${input.role === "partnerships_admin" ? "Partnerships admin" : "Partnerships reviewer"}. No password is stored.`,
    });
    return { ok: true, data: { id } };
  }
  if (!input.partnerOrgId) return { ok: false, error: "Choose a partner organization." };
  const org = getPartner(input.partnerOrgId);
  if (!org) return { ok: false, error: "Partner not found." };
  if (org.status === "offboarded") return { ok: false, error: "Offboarded organizations cannot gain a new sign-in." };
  if (!title) return { ok: false, error: "Enter a title. It is stored on the contact, not as a separate login role." };
  const active = org.status === "suspended" ? 0 : 1;
  const id = `user_${randomUUID().slice(0, 8)}`;
  const db = getDb();
  db.prepare(
    `INSERT INTO users (id, name, email, role, partner_org_id, active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, name, email, input.role, org.id, active, nowIso());
  db.prepare("INSERT INTO contacts (id, partner_org_id, name, email, title) VALUES (?, ?, ?, ?, ?)").run(
    `con_${randomUUID().slice(0, 8)}`,
    org.id,
    name,
    email,
    title,
  );
  addEvent({
    entityType: "partner",
    entityId: org.id,
    actorUserId: actor.id,
    action: "user_added",
    note: `${name} · ${email} can sign in for ${org.name} as ${input.role.replaceAll("_", " ")}. ${active ? "Access is on." : "Access stays off until the organization is restored."}`,
  });
  return { ok: true, data: { id } };
}

export function setUserRole(userId: string, role: Role, actor: SessionUser): Result {
  const target = findUser(userId);
  if (!target) return { ok: false, error: "User not found." };
  if (!isRole(role)) return { ok: false, error: "Choose a role." };
  if (target.id === actor.id) return { ok: false, error: "You cannot change your own role." };
  if (isStaff(role) !== isStaff(target.role)) {
    return { ok: false, error: "A Partnerships sign-in stays with Runpod, and a company sign-in stays with that company." };
  }
  if (!canGrant(actor, role, target.partnerOrgId)) return { ok: false, error: "You cannot grant that role." };
  if (role === target.role) return { ok: false, error: "That role is already set." };
  if (target.role === "partnerships_admin" && activeRoleCount("partnerships_admin", null, target.id) === 0) {
    return { ok: false, error: "Keep at least one Partnerships admin." };
  }
  if (target.role === "partner_admin" && activeRoleCount("partner_admin", target.partnerOrgId, target.id) === 0) {
    return { ok: false, error: "Keep at least one company admin." };
  }
  getDb().prepare("UPDATE users SET role = ? WHERE id = ?").run(role, target.id);
  addEvent({
    entityType: target.partnerOrgId ? "partner" : "user",
    entityId: target.partnerOrgId ?? target.id,
    actorUserId: actor.id,
    action: "role_changed",
    note: `${target.name} · ${target.role.replaceAll("_", " ")} → ${role.replaceAll("_", " ")}.`,
  });
  return { ok: true, data: undefined };
}

export function setUserActive(userId: string, active: boolean, actor: SessionUser): Result {
  const target = findUser(userId);
  if (!target) return { ok: false, error: "User not found." };
  if (!canChangeAccess(actor, target)) return { ok: false, error: "You cannot change access for that role." };
  if (!active && target.id === actor.id) return { ok: false, error: "You cannot turn off your own sign-in." };
  if (!active && target.role === "partnerships_admin" && activeRoleCount("partnerships_admin", null, target.id) === 0) {
    return { ok: false, error: "Keep at least one Partnerships admin." };
  }
  if (!active && target.role === "partner_admin" && activeRoleCount("partner_admin", target.partnerOrgId, target.id) === 0) {
    return { ok: false, error: "Keep at least one company admin who can sign in." };
  }
  if (active && isPartner(target.role)) {
    const org = target.partnerOrgId ? getPartner(target.partnerOrgId) : null;
    if (!org || org.status === "suspended" || org.status === "offboarded") {
      return { ok: false, error: "Restore the organization before turning this sign-in on." };
    }
  }
  if (target.active === active) return { ok: false, error: active ? "Sign-in is already on." : "Sign-in is already off." };
  getDb().prepare("UPDATE users SET active = ? WHERE id = ?").run(active ? 1 : 0, target.id);
  addEvent({
    entityType: target.partnerOrgId ? "partner" : "user",
    entityId: target.partnerOrgId ?? target.id,
    actorUserId: actor.id,
    action: active ? "access_enabled" : "access_disabled",
    note: `${target.name} · ${target.email}`,
  });
  return { ok: true, data: undefined };
}

export function setRecordOwner(
  entity: "partner" | "deal" | "application",
  id: string,
  ownerUserId: string,
  actor: SessionUser,
): Result {
  if (!isStaff(actor.role)) return { ok: false, error: "Only Partnerships can reassign an owner." };
  const owner = findUser(ownerUserId);
  if (!owner || !isStaff(owner.role) || !owner.active) {
    return { ok: false, error: "The owner must be an active Partnerships sign-in." };
  }
  if (entity === "partner") {
    const org = getPartner(id);
    if (!org) return { ok: false, error: "Partner not found." };
    getDb().prepare("UPDATE partner_orgs SET owner_user_id = ?, updated_at = ? WHERE id = ?").run(owner.id, nowIso(), id);
    addEvent({
      entityType: "partner",
      entityId: id,
      actorUserId: actor.id,
      action: "owner_reassigned",
      note: `${org.ownerName} → ${owner.name}.`,
    });
    return { ok: true, data: undefined };
  }
  if (entity === "deal") {
    const deal = getDeal(id);
    if (!deal) return { ok: false, error: "Deal not found." };
    getDb().prepare("UPDATE deals SET owner_user_id = ? WHERE id = ?").run(owner.id, id);
    addEvent({
      entityType: "deal",
      entityId: id,
      actorUserId: actor.id,
      action: "owner_reassigned",
      note: `${deal.ownerName ?? "Unassigned"} → ${owner.name}.`,
    });
    return { ok: true, data: undefined };
  }
  const application = getApplication(id);
  if (!application) return { ok: false, error: "Application not found." };
  getDb().prepare("UPDATE applications SET owner_user_id = ? WHERE id = ?").run(owner.id, id);
  addEvent({
    entityType: "application",
    entityId: id,
    actorUserId: actor.id,
    action: "owner_reassigned",
    note: `${application.ownerName ?? "Unassigned"} → ${owner.name}.`,
  });
  return { ok: true, data: undefined };
}

export function updateUserProfile(
  userId: string,
  input: { name: string; email: string },
  actor: SessionUser,
): Result<{ changed: boolean }> {
  const target = findUser(userId);
  if (!target) return { ok: false, error: "User not found." };
  if (!canEditProfile(actor, target)) return { ok: false, error: "You can only update your own name." };
  const name = input.name.trim();
  if (!name || name.length > 80) return { ok: false, error: "Enter a name under 80 characters." };
  const email = (input.email.trim() || target.email).toLowerCase();
  if (email !== target.email.toLowerCase() && actor.role !== "partnerships_admin" && actor.id === target.id) {
    return { ok: false, error: "A Partnerships admin updates your sign-in email." };
  }
  if (email !== target.email.toLowerCase() && !canEditProfile(actor, target)) {
    return { ok: false, error: "You cannot change that sign-in email." };
  }
  if (!isEmail(email)) return { ok: false, error: "Enter a valid email." };
  const existing = findUserByEmail(email);
  if (existing && existing.id !== target.id) return { ok: false, error: "That email is already used." };
  if (name === target.name && email === target.email.toLowerCase()) return { ok: true, data: { changed: false } };
  getDb().prepare("UPDATE users SET name = ?, email = ? WHERE id = ?").run(name, email, target.id);
  addEvent({
    entityType: target.partnerOrgId ? "partner" : "user",
    entityId: target.partnerOrgId ?? target.id,
    actorUserId: actor.id,
    action: email === target.email.toLowerCase() ? "name_updated" : "email_updated",
    note: `${target.name} → ${name}. ${target.email} → ${email}.`,
  });
  return { ok: true, data: { changed: true } };
}

export function addOnboardingTask(
  orgId: string,
  input: { title: string; required: boolean },
  actor: SessionUser,
): Result {
  if (!isStaff(actor.role)) return { ok: false, error: "Only Partnerships can add onboarding tasks." };
  const org = getPartner(orgId);
  if (!org) return { ok: false, error: "Partner not found." };
  const title = input.title.trim();
  if (!title || title.length > 160) return { ok: false, error: "Enter a task title." };
  const row = getDb()
    .prepare("SELECT COALESCE(MAX(sort_order), 0) AS next FROM onboarding_tasks WHERE partner_org_id = ?")
    .get(orgId) as Row;
  const id = `task_${randomUUID().slice(0, 8)}`;
  getDb()
    .prepare(
      `INSERT INTO onboarding_tasks (id, partner_org_id, title, required, sort_order, completed_at)
       VALUES (?, ?, ?, ?, ?, NULL)`,
    )
    .run(id, orgId, title, input.required ? 1 : 0, num(row, "next") + 1);
  addEvent({
    entityType: "partner",
    entityId: orgId,
    actorUserId: actor.id,
    action: "task_added",
    note: `${title}${input.required ? "" : " · optional"}`,
  });
  return { ok: true, data: undefined };
}

export function listNotes(
  entityType: "partner" | "deal",
  entityId: string,
  audience: "admin" | "partner",
): Note[] {
  const rows = getDb()
    .prepare(
      `SELECT n.*, u.name AS author_name
       FROM notes n
       LEFT JOIN users u ON u.id = n.author_user_id
       WHERE n.entity_type = ? AND n.entity_id = ?
         AND (? = 'admin' OR n.visibility = 'shared')
       ORDER BY n.created_at DESC`,
    )
    .all(entityType, entityId, audience) as Row[];
  return rows.map(mapNote);
}

export function addNote(
  input: { entityType: "partner" | "deal"; entityId: string; visibility: "internal" | "shared"; body: string },
  actor: SessionUser,
): Result {
  const body = input.body.trim();
  if (!body || body.length > 2000) return { ok: false, error: "Write a note under 2,000 characters." };
  const owner = noteOwner(input.entityType, input.entityId);
  if (!owner) return { ok: false, error: "That record was not found." };
  if (!canWriteNotes(actor.role)) {
    return { ok: false, error: "Viewers can read shared notes. A company admin or member writes them." };
  }
  if (isPartner(actor.role) && actor.partnerOrgId !== owner) {
    return { ok: false, error: "You can only write notes on your own organization." };
  }
  const visibility = isPartner(actor.role) ? "shared" : input.visibility;
  if (visibility !== "internal" && visibility !== "shared") {
    return { ok: false, error: "Choose who can see the note." };
  }
  const id = `note_${randomUUID().slice(0, 8)}`;
  getDb()
    .prepare(
      `INSERT INTO notes (id, entity_type, entity_id, partner_org_id, visibility, body, author_user_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(id, input.entityType, input.entityId, owner, visibility, body, actor.id, nowIso());
  addEvent({
    entityType: input.entityType,
    entityId: input.entityId,
    actorUserId: actor.id,
    action: visibility === "internal" ? "note_internal" : "note_shared",
    note: body,
  });
  return { ok: true, data: undefined };
}

export function updateNote(
  noteId: string,
  input: { body: string; visibility?: string },
  actor: SessionUser,
): Result {
  const row = getDb().prepare("SELECT * FROM notes WHERE id = ?").get(noteId) as Row | undefined;
  if (!row) return { ok: false, error: "Note not found." };
  const authorId = str(row, "author_user_id");
  const orgId = str(row, "partner_org_id");
  const currentVisibility = str(row, "visibility");
  if (!canWriteNotes(actor.role)) {
    return { ok: false, error: "Viewers can read shared notes. A company admin or member edits them." };
  }
  if (isPartner(actor.role)) {
    if (actor.partnerOrgId !== orgId || authorId !== actor.id || currentVisibility !== "shared") {
      return { ok: false, error: "You can only edit shared notes you wrote." };
    }
  }
  const body = input.body.trim();
  if (!body || body.length > 2000) return { ok: false, error: "Write a note under 2,000 characters." };
  const visibility = isStaff(actor.role) && (input.visibility === "internal" || input.visibility === "shared")
    ? input.visibility
    : currentVisibility;
  getDb().prepare("UPDATE notes SET body = ?, visibility = ? WHERE id = ?").run(body, visibility, noteId);
  addEvent({
    entityType: str(row, "entity_type"),
    entityId: str(row, "entity_id"),
    actorUserId: actor.id,
    action: "note_updated",
    note: visibility === "internal" ? "Internal note revised." : body,
  });
  return { ok: true, data: undefined };
}

function noteOwner(entityType: "partner" | "deal", entityId: string): string | null {
  if (entityType === "partner") return getPartner(entityId)?.id ?? null;
  return getDeal(entityId)?.partnerOrgId ?? null;
}

function mapNote(row: Row): Note {
  return {
    id: str(row, "id"),
    entityType: str(row, "entity_type") as Note["entityType"],
    entityId: str(row, "entity_id"),
    partnerOrgId: str(row, "partner_org_id"),
    visibility: str(row, "visibility") as Note["visibility"],
    body: str(row, "body"),
    authorUserId: str(row, "author_user_id"),
    authorName: maybe(row, "author_name") ?? "Unknown",
    createdAt: str(row, "created_at"),
  };
}

export function listOrgActivity(partnerOrgId: string, audience: "admin" | "partner"): AuditEvent[] {
  const rows = getDb()
    .prepare(
      `SELECT e.*, u.name AS actor_name
       FROM events e
       LEFT JOIN users u ON u.id = e.actor_user_id
       WHERE (
         (e.entity_type = 'partner' AND e.entity_id = ?)
         OR (e.entity_type = 'deal' AND e.entity_id IN (SELECT id FROM deals WHERE partner_org_id = ?))
       )
         AND (? = 'admin' OR e.action != 'note_internal')
       ORDER BY e.created_at DESC
       LIMIT 20`,
    )
    .all(partnerOrgId, partnerOrgId, audience) as Row[];
  return rows.map(mapEvent);
}

const PARTNER_UPDATE_ACTIONS = [
  "deal_approved",
  "deal_rejected",
  "deal_lost",
  "protection_expired",
  "revenue_recorded",
  "refund_recorded",
  "commission_calculated",
  "commission_reversed",
  "lifecycle_advanced",
  "lifecycle_override",
  "tier_changed",
  "certification_changed",
  "status_changed",
  "access_revoked",
  "access_disabled",
  "access_enabled",
  "agreement_changed",
  "partner_created",
  "task_reopened",
  "user_added",
  "application_approved",
  "application_rejected",
];

export function listPartnerUpdates(partnerOrgId: string): PartnerUpdate[] {
  const partner = getPartner(partnerOrgId);
  const updates: PartnerUpdate[] = [];
  if (partner) {
    const urgency = reviewUrgency(partner.agreementReviewOn);
    if (urgency === "soon" || urgency === "overdue") {
      updates.push({
        id: `agreement:${partner.id}`,
        title: urgency === "overdue" ? "Agreement review is overdue" : "Agreement review is coming up",
        detail: "Partnerships records the renewal or exit on the company record.",
        href: "/portal/company",
        createdAt: partner.agreementReviewOn ?? new Date().toISOString(),
        tone: urgency === "overdue" ? "bad" : "warn",
      });
    }
  }
  for (const deal of listDeals({ partnerOrgId })) {
    if (deal.status !== "approved") continue;
    const days = daysUntil(deal.protectionExpiresAt);
    if (days === null || days < 0 || days > 30) continue;
    updates.push({
      id: `protection:${deal.id}`,
      title: `${deal.customerName} protection is ending`,
      detail: days === 0 ? "The window ends today." : `${days} days left. Partnerships decides whether it can be extended.`,
      href: `/portal/deals/${deal.id}`,
      createdAt: deal.protectionExpiresAt ?? new Date().toISOString(),
      tone: days <= 7 ? "bad" : "warn",
    });
  }

  const notes = getDb()
    .prepare(
      `SELECT n.id, n.entity_type, n.entity_id, n.body, n.created_at, d.customer_name
       FROM notes n
       LEFT JOIN deals d ON n.entity_type = 'deal' AND d.id = n.entity_id
       WHERE n.partner_org_id = ? AND n.visibility = 'shared'
       ORDER BY n.created_at DESC
       LIMIT 6`,
    )
    .all(partnerOrgId) as Row[];
  const history: PartnerUpdate[] = notes.map((row) => {
    const customer = maybe(row, "customer_name");
    const dealId = str(row, "entity_type") === "deal" ? str(row, "entity_id") : null;
    return {
      id: str(row, "id"),
      title: customer ? `Note shared on ${customer}` : "Note shared on your company",
      detail: clip(str(row, "body")),
      href: dealId ? `/portal/deals/${dealId}` : "/portal/company",
      createdAt: str(row, "created_at"),
      tone: "info" as const,
    };
  });

  const placeholders = PARTNER_UPDATE_ACTIONS.map(() => "?").join(", ");
  const events = getDb()
    .prepare(
      `SELECT e.id, e.action, e.note, e.created_at, e.entity_type, e.entity_id, d.customer_name
       FROM events e
       LEFT JOIN deals d ON e.entity_type = 'deal' AND d.id = e.entity_id
       WHERE e.action IN (${placeholders})
         AND (
           (e.entity_type = 'partner' AND e.entity_id = ?)
           OR (e.entity_type = 'deal' AND d.partner_org_id = ?)
           OR (e.entity_type = 'application' AND e.entity_id IN (SELECT id FROM applications WHERE partner_org_id = ?))
         )
       ORDER BY e.created_at DESC
       LIMIT 12`,
    )
    .all(...PARTNER_UPDATE_ACTIONS, partnerOrgId, partnerOrgId, partnerOrgId) as Row[];
  for (const row of events) {
    const action = str(row, "action");
    const customer = maybe(row, "customer_name");
    const entityType = str(row, "entity_type");
    const entityId = str(row, "entity_id");
    history.push({
      id: str(row, "id"),
      title: partnerUpdateTitle(action, customer),
      detail: clip(maybe(row, "note") ?? ""),
      href: entityType === "deal" ? `/portal/deals/${entityId}` : "/portal/company",
      createdAt: str(row, "created_at"),
      tone: partnerUpdateTone(action),
    });
  }
  history.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return [...updates, ...history].slice(0, 8);
}

function partnerUpdateTitle(action: string, customer: string | null): string {
  const who = customer ?? "Your organization";
  const titles: Record<string, string> = {
    deal_approved: `${who} was approved`,
    deal_rejected: `${who} was rejected`,
    deal_lost: `${who} was marked lost`,
    protection_expired: `${who} protection ended`,
    revenue_recorded: `Revenue recorded for ${who}`,
    refund_recorded: `Refund recorded for ${who}`,
    commission_calculated: `Commission calculated for ${who}`,
    commission_reversed: `Commission reversed for ${who}`,
    lifecycle_advanced: "Lifecycle moved forward",
    lifecycle_override: "Lifecycle gate was overridden",
    tier_changed: "Tier changed",
    certification_changed: "Certification changed",
    status_changed: "Organization status changed",
    access_revoked: "Sign-in access changed",
    access_disabled: "A sign-in was turned off",
    access_enabled: "A sign-in was turned on",
    agreement_changed: "Agreement status changed",
    partner_created: "Your organization was created",
    task_reopened: "An onboarding task was reopened",
    user_added: "A sign-in was added",
    application_approved: "Application approved",
    application_rejected: "Application rejected",
  };
  return titles[action] ?? action.replaceAll("_", " ");
}

function partnerUpdateTone(action: string): PartnerUpdate["tone"] {
  if (["deal_rejected", "deal_lost", "protection_expired", "refund_recorded", "commission_reversed", "access_revoked", "access_disabled", "application_rejected"].includes(action)) {
    return "bad";
  }
  if (["task_reopened", "lifecycle_override", "status_changed"].includes(action)) return "warn";
  if (["deal_approved", "revenue_recorded", "application_approved", "partner_created", "access_enabled"].includes(action)) return "good";
  return "info";
}

function clip(value: string): string {
  const text = value.trim();
  if (text.length <= 140) return text;
  return `${text.slice(0, 137)}...`;
}

export function nextQueueItem(skipHref: string): { href: string; title: string } | null {
  const applications = getDb()
    .prepare("SELECT id, company_name FROM applications WHERE status = 'in_review' ORDER BY submitted_at ASC")
    .all() as Row[];
  for (const row of applications) {
    const href = `/admin/applications/${str(row, "id")}`;
    if (href !== skipHref) return { href, title: str(row, "company_name") };
  }
  const deals = listDeals({ status: "in_review" }).slice().sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  for (const deal of deals) {
    const href = `/admin/deals/${deal.id}`;
    if (href !== skipHref) return { href, title: deal.customerName };
  }
  for (const item of attentionItems()) {
    if (item.href !== skipHref) return { href: item.href, title: item.title };
  }
  return null;
}

export function attentionItems(): AttentionItem[] {
  refreshExpiredDeals();
  const items: AttentionItem[] = [];
  for (const deal of listDeals()) {
    if (deal.status === "approved") {
      const days = daysUntil(deal.protectionExpiresAt);
      if (days !== null && days >= 0 && days <= 30) {
        items.push({
          id: `protection:${deal.id}`,
          kind: "protection",
          title: `${deal.customerName} protection ends ${days === 0 ? "today" : `in ${days} days`}`,
          detail: `${deal.partnerName} · ${deal.customerDomain}`,
          href: `/admin/deals/${deal.id}`,
          tone: days <= 7 ? "bad" : "warn",
        });
      }
    }
    if (deal.status === "in_review" && deal.conflict) {
      items.push({
        id: `conflict:${deal.id}`,
        kind: "conflict",
        title: `Competing claim on ${deal.customerDomain}`,
        detail: `${deal.partnerName} cannot be approved while ${deal.conflict.partnerName} holds protection.`,
        href: `/admin/deals/${deal.id}`,
        tone: "bad",
      });
    }
  }
  for (const partner of listPartners()) {
    const urgency = reviewUrgency(partner.agreementReviewOn);
    if (urgency === "soon" || urgency === "overdue") {
      items.push({
        id: `agreement:${partner.id}`,
        kind: "agreement",
        title: urgency === "overdue" ? `${partner.name} agreement review is overdue` : `${partner.name} agreement review is inside 30 days`,
        detail: `Owner ${partner.ownerName}. Reminder email is not sent from this portal.`,
        href: `/admin/partners/${partner.id}`,
        tone: urgency === "overdue" ? "bad" : "warn",
      });
    }
    if (partner.health === "watch" || partner.health === "at_risk") {
      items.push({
        id: `health:${partner.id}`,
        kind: "health",
        title: `${partner.name} is ${partner.health === "at_risk" ? "at risk" : "on watch"}`,
        detail: `${partner.lifecycle} · ${partner.tier}`,
        href: `/admin/partners/${partner.id}`,
        tone: partner.health === "at_risk" ? "bad" : "warn",
      });
    }
    if (partner.lifecycle === "onboarding" || partner.lifecycle === "agreement") {
      const open = listTasks(partner.id).filter((task) => task.required && !task.completedAt);
      if (open.length) {
        items.push({
          id: `onboarding:${partner.id}`,
          kind: "onboarding",
          title: `${partner.name} has ${open.length} required onboarding task${open.length === 1 ? "" : "s"} open`,
          detail: open.map((task) => task.title).join(" · "),
          href: `/admin/partners/${partner.id}`,
          tone: "info",
        });
      }
    }
  }
  return items;
}

export function searchWorkspace(query: string, actor: SessionUser): SearchHit[] {
  const term = query.trim().toLowerCase();
  if (term.length < 2) return [];
  const like = `%${term}%`;
  const hits: SearchHit[] = [];
  const staff = isStaff(actor.role);
  const partnerScope = isPartner(actor.role) ? actor.partnerOrgId : null;

  if (staff) {
    const partners = getDb()
      .prepare(
        `SELECT id, name, domain FROM partner_orgs
         WHERE lower(name) LIKE ? OR lower(domain) LIKE ?
         ORDER BY name LIMIT 8`,
      )
      .all(like, like) as Row[];
    for (const row of partners) {
      hits.push({
        kind: "partner",
        title: str(row, "name"),
        detail: str(row, "domain"),
        href: `/admin/partners/${str(row, "id")}`,
      });
    }
    const applications = getDb()
      .prepare(
        `SELECT id, company_name, domain, status FROM applications
         WHERE lower(company_name) LIKE ? OR lower(domain) LIKE ? OR lower(contact_email) LIKE ?
         ORDER BY created_at DESC LIMIT 8`,
      )
      .all(like, like, like) as Row[];
    for (const row of applications) {
      hits.push({
        kind: "application",
        title: str(row, "company_name"),
        detail: `${str(row, "domain")} · ${str(row, "status").replaceAll("_", " ")}`,
        href: `/admin/applications/${str(row, "id")}`,
      });
    }
  }

  const deals = getDb()
    .prepare(
      `SELECT id, partner_org_id, customer_name, customer_domain, title
       FROM deals
       WHERE (lower(customer_name) LIKE ? OR lower(customer_domain) LIKE ? OR lower(title) LIKE ?)
         AND (? IS NULL OR partner_org_id = ?)
       ORDER BY created_at DESC LIMIT 8`,
    )
    .all(like, like, like, partnerScope, partnerScope) as Row[];
  const dealBase = staff ? "/admin/deals" : "/portal/deals";
  for (const row of deals) {
    hits.push({
      kind: "deal",
      title: str(row, "customer_name"),
      detail: `${str(row, "customer_domain")} · ${str(row, "title")}`,
      href: `${dealBase}/${str(row, "id")}`,
    });
  }

  const resources = staff
    ? listResources()
    : visibleResources(getPartner(actor.partnerOrgId!)!);
  for (const resource of resources) {
    const haystack = `${resource.title} ${resource.summary}`.toLowerCase();
    if (haystack.includes(term)) {
      hits.push({
        kind: "resource",
        title: resource.title,
        detail: resource.summary,
        href: staff ? `/admin/resources/${resource.id}` : `/portal/resources/${resource.id}`,
      });
    }
  }

  const notes = getDb()
    .prepare(
      `SELECT entity_type, entity_id, partner_org_id, visibility, body
       FROM notes
       WHERE lower(body) LIKE ?
         AND (? IS NULL OR partner_org_id = ?)
         AND (? = 'admin' OR visibility = 'shared')
       ORDER BY created_at DESC LIMIT 8`,
    )
    .all(like, partnerScope, partnerScope, staff ? "admin" : "partner") as Row[];
  for (const row of notes) {
    const entityType = str(row, "entity_type");
    const entityId = str(row, "entity_id");
    const href = entityType === "deal"
      ? `${dealBase}/${entityId}`
      : staff
        ? `/admin/partners/${entityId}`
        : "/portal/company";
    hits.push({
      kind: "note",
      title: str(row, "visibility") === "internal" ? "Internal note" : "Shared note",
      detail: str(row, "body"),
      href,
    });
  }
  return hits;
}

function earnsCommission(attribution: string, rule: TypeRule): boolean {
  return attribution === "sourced" && rule.rateKind !== "none" && rule.rateBps > 0;
}

export function updateTypeRule(
  typeId: string,
  input: { rateKind: string; rateBps: number; protectionDays: number; protectionApplies: boolean; context: string },
  actor: SessionUser,
): Result {
  if (!canManageProgram(actor.role)) return { ok: false, error: "Only a Partnerships admin can change program rules." };
  const known = TYPE_RULE_DEFAULTS.find((rule) => rule.id === typeId);
  if (!known) return { ok: false, error: "Choose a partner type." };
  const rateKind = input.rateKind === "referral" || input.rateKind === "revenue_share" || input.rateKind === "none"
    ? input.rateKind
    : "";
  if (!rateKind) return { ok: false, error: "Choose how this type is compensated." };
  const rateBps = rateKind === "none" ? 0 : input.rateBps;
  if (!Number.isInteger(rateBps) || rateBps < 0 || rateBps > 2500) {
    return { ok: false, error: "The rate must stay between 0% and 25%." };
  }
  if (!Number.isInteger(input.protectionDays) || input.protectionDays < 30 || input.protectionDays > 180) {
    return { ok: false, error: "Protection must stay between 30 and 180 days." };
  }
  const context = input.context.trim();
  if (context.length < 12 || context.length > 500) {
    return { ok: false, error: "Describe what this partner type needs, in 500 characters or less." };
  }
  const db = getDb();
  db.prepare(
    `UPDATE type_rules
     SET rate_kind = ?, rate_bps = ?, protection_days = ?, protection_applies = ?, context = ?
     WHERE type_id = ?`,
  ).run(rateKind, rateBps, input.protectionDays, input.protectionApplies ? 1 : 0, context, typeId);
  if (typeId === "reseller") {
    db.prepare("UPDATE program_settings SET referral_rate_bps = ?, protection_days = ? WHERE id = 1").run(
      rateBps,
      input.protectionDays,
    );
  }
  const title = PARTNER_TYPE_GUIDE.find((type) => type.id === typeId)?.title ?? typeId;
  addEvent({
    entityType: "program",
    entityId: "settings",
    actorUserId: actor.id,
    action: "program_updated",
    note: `${title}. ${rateKind === "none" ? "No standard rate." : `${(rateBps / 100).toFixed(rateBps % 100 === 0 ? 0 : 2)}% ${rateKind === "revenue_share" ? "revenue share" : "referral"}.`} ${input.protectionApplies ? `Protection ${input.protectionDays} days.` : "No domain protection."} Payouts remain off.`,
  });
  return { ok: true, data: undefined };
}

export function updateProgramSettings(
  input: { referralRateBps: number; protectionDays: number },
  actor: SessionUser,
): Result {
  const current = listTypeRules().find((rule) => rule.typeId === "reseller");
  return updateTypeRule(
    "reseller",
    {
      rateKind: "referral",
      rateBps: input.referralRateBps,
      protectionDays: input.protectionDays,
      protectionApplies: current?.protectionApplies ?? true,
      context: current?.context ?? TYPE_RULE_DEFAULTS[0].context,
    },
    actor,
  );
}

export function partnerDealRevenue(dealId: string): { revenueCents: number; commissionCents: number } {
  const revenue = getDb()
    .prepare("SELECT COALESCE(SUM(amount_cents), 0) AS total FROM revenue_events WHERE deal_id = ?")
    .get(dealId) as Row;
  const commission = getDb()
    .prepare("SELECT COALESCE(SUM(amount_cents), 0) AS total FROM commission_lines WHERE deal_id = ?")
    .get(dealId) as Row;
  return { revenueCents: num(revenue, "total"), commissionCents: num(commission, "total") };
}
