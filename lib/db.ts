import { DatabaseSync } from "node:sqlite";
import { ONBOARDING_STEPS, TYPE_RULE_DEFAULTS } from "./onboarding";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

type GlobalDb = { prmDb?: DatabaseSync; prmDbPath?: string };

const globalForDb = globalThis as typeof globalThis & GlobalDb;

export function dbFilePath(): string {
  return process.env.PRM_DB_PATH ?? path.join(process.cwd(), "data", "prm.db");
}

export function getDb(): DatabaseSync {
  const file = dbFilePath();
  if (globalForDb.prmDb && globalForDb.prmDbPath === file) {
    ensureDealColumns(globalForDb.prmDb);
    ensureApplicationCodes(globalForDb.prmDb);
    ensureOnboardingCatalog(globalForDb.prmDb);
    ensureTypeRules(globalForDb.prmDb);
    ensureAccessRoles(globalForDb.prmDb);
    return globalForDb.prmDb;
  }
  if (globalForDb.prmDb) {
    globalForDb.prmDb.close();
    globalForDb.prmDb = undefined;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  migrate(db);
  ensureDealColumns(db);
  ensureApplicationCodes(db);
  ensureOnboardingCatalog(db);
  ensureTypeRules(db);
  ensureAccessRoles(db);
  globalForDb.prmDb = db;
  globalForDb.prmDbPath = file;
  return db;
}

function migrate(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL,
      partner_org_id TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS partner_orgs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      domain TEXT NOT NULL,
      partner_type TEXT NOT NULL,
      motion TEXT NOT NULL,
      lifecycle TEXT NOT NULL,
      status TEXT NOT NULL,
      tier TEXT NOT NULL,
      certification TEXT NOT NULL,
      agreement_status TEXT NOT NULL,
      agreement_review_on TEXT,
      owner_user_id TEXT NOT NULL,
      health TEXT NOT NULL,
      hubspot_company_id TEXT,
      partnerstack_affiliate_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS contacts (
      id TEXT PRIMARY KEY,
      partner_org_id TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      title TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS applications (
      id TEXT PRIMARY KEY,
      company_name TEXT NOT NULL,
      domain TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      contact_email TEXT NOT NULL,
      partner_type TEXT NOT NULL,
      motion TEXT NOT NULL,
      country TEXT NOT NULL DEFAULT '',
      use_case TEXT NOT NULL DEFAULT '',
      expected_monthly_referrals INTEGER,
      status TEXT NOT NULL,
      decision_reason TEXT,
      owner_user_id TEXT,
      agreement_status TEXT NOT NULL DEFAULT 'none',
      partner_org_id TEXT,
      duplicate_of_partner_id TEXT,
      submitted_at TEXT,
      decided_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS deals (
      id TEXT PRIMARY KEY,
      partner_org_id TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_domain TEXT NOT NULL,
      title TEXT NOT NULL,
      estimated_value_cents INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      attribution TEXT NOT NULL,
      status TEXT NOT NULL,
      protection_expires_at TEXT,
      owner_user_id TEXT,
      decision_reason TEXT,
      hubspot_deal_id TEXT,
      customer_contact_name TEXT,
      customer_contact_email TEXT,
      country TEXT,
      use_case TEXT,
      expected_close_on TEXT,
      relationship TEXT,
      existing_customer TEXT NOT NULL DEFAULT 'unknown',
      product_interest TEXT,
      submitted_at TEXT NOT NULL,
      decided_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS revenue_events (
      id TEXT PRIMARY KEY,
      deal_id TEXT NOT NULL,
      partner_org_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      occurred_at TEXT NOT NULL,
      external_ref TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS commission_lines (
      id TEXT PRIMARY KEY,
      revenue_event_id TEXT NOT NULL,
      deal_id TEXT NOT NULL,
      partner_org_id TEXT NOT NULL,
      rate_bps INTEGER NOT NULL,
      amount_cents INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending_verification', 'reversed')),
      note TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS resources (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      body TEXT NOT NULL,
      partner_types TEXT NOT NULL,
      min_tier TEXT NOT NULL,
      min_lifecycle TEXT NOT NULL,
      version INTEGER NOT NULL,
      owner_name TEXT NOT NULL,
      review_date TEXT NOT NULL,
      published INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS resource_views (
      id TEXT PRIMARY KEY,
      resource_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      partner_org_id TEXT NOT NULL,
      viewed_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS onboarding_tasks (
      id TEXT PRIMARY KEY,
      partner_org_id TEXT NOT NULL,
      title TEXT NOT NULL,
      required INTEGER NOT NULL,
      sort_order INTEGER NOT NULL,
      completed_at TEXT
    );
    CREATE TABLE IF NOT EXISTS lifecycle_overrides (
      id TEXT PRIMARY KEY,
      partner_org_id TEXT NOT NULL,
      from_stage TEXT NOT NULL,
      to_stage TEXT NOT NULL,
      missing_gate TEXT NOT NULL,
      actor_user_id TEXT NOT NULL,
      note TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      actor_user_id TEXT,
      action TEXT NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS program_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      referral_rate_bps INTEGER NOT NULL,
      protection_days INTEGER NOT NULL,
      payouts_enabled INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_applications_domain ON applications(domain);
    CREATE INDEX IF NOT EXISTS idx_deals_domain ON deals(customer_domain);
    CREATE INDEX IF NOT EXISTS idx_deals_partner ON deals(partner_org_id);
    CREATE INDEX IF NOT EXISTS idx_events_entity ON events(entity_type, entity_id);
    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      partner_org_id TEXT NOT NULL,
      visibility TEXT NOT NULL CHECK (visibility IN ('internal', 'shared')),
      body TEXT NOT NULL,
      author_user_id TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_notes_entity ON notes(entity_type, entity_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_resource_view_once ON resource_views(resource_id, user_id);
  `);

  const users = db.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number };
  if (users.count === 0) seed(db);
  ensureDemoRecords(db);
}

export function addEvent(input: {
  entityType: string;
  entityId: string;
  actorUserId: string | null;
  action: string;
  note: string | null;
  at?: string;
}) {
  getDb()
    .prepare(
      `INSERT INTO events (id, entity_type, entity_id, actor_user_id, action, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      randomUUID(),
      input.entityType,
      input.entityId,
      input.actorUserId,
      input.action,
      input.note,
      input.at ?? new Date().toISOString(),
    );
}

function ensureDealColumns(db: DatabaseSync) {
  const names = new Set(
    (db.prepare("PRAGMA table_info(deals)").all() as Array<{ name: string }>).map((column) => column.name),
  );
  const add = (name: string, definition: string) => {
    if (!names.has(name)) db.exec(`ALTER TABLE deals ADD COLUMN ${name} ${definition}`);
  };
  add("customer_contact_name", "TEXT");
  add("customer_contact_email", "TEXT");
  add("country", "TEXT");
  add("use_case", "TEXT");
  add("expected_close_on", "TEXT");
  add("relationship", "TEXT");
  add("existing_customer", "TEXT NOT NULL DEFAULT 'unknown'");
  add("product_interest", "TEXT");
}

const REFERENCE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function mintReferenceCode(db: DatabaseSync): string {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    let raw = "";
    for (let i = 0; i < 8; i += 1) raw += REFERENCE_ALPHABET[Math.floor(Math.random() * REFERENCE_ALPHABET.length)];
    const code = `${raw.slice(0, 4)}-${raw.slice(4)}`;
    const existing = db.prepare("SELECT id FROM applications WHERE reference_code = ?").get(code);
    if (!existing) return code;
  }
  const fallback = randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase();
  return `${fallback.slice(0, 4)}-${fallback.slice(4)}`;
}

function ensureApplicationCodes(db: DatabaseSync) {
  const names = new Set(
    (db.prepare("PRAGMA table_info(applications)").all() as Array<{ name: string }>).map((column) => column.name),
  );
  if (!names.has("reference_code")) db.exec("ALTER TABLE applications ADD COLUMN reference_code TEXT");
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_applications_reference ON applications(reference_code)");
  const missing = db.prepare("SELECT id FROM applications WHERE reference_code IS NULL OR reference_code = ''").all() as Array<{ id: string }>;
  const assign = db.prepare("UPDATE applications SET reference_code = ? WHERE id = ?");
  for (const row of missing) assign.run(mintReferenceCode(db), row.id);
}

function ensureAccessRoles(db: DatabaseSync) {
  db.prepare("UPDATE users SET role = 'partnerships_admin' WHERE role = 'admin'").run();
  db.prepare("UPDATE users SET role = 'partner_admin' WHERE role = 'partner'").run();
  const insertUser = db.prepare(
    `INSERT OR IGNORE INTO users (id, name, email, role, partner_org_id, active, created_at)
     VALUES (?, ?, ?, ?, ?, 1, ?)`,
  );
  const at = "2026-09-20T15:00:00.000Z";
  insertUser.run("user_morgan", "Morgan Ellis", "morgan@runpod.example", "partnerships_reviewer", null, at);
  insertUser.run("user_nia", "Nia Brooks", "nia@lumen.example", "partner_member", "org_lumen", at);
  insertUser.run("user_devon", "Devon Cho", "devon@lumen.example", "partner_viewer", "org_lumen", at);
  const insertContact = db.prepare(
    `INSERT OR IGNORE INTO contacts (id, partner_org_id, name, email, title) VALUES (?, ?, ?, ?, ?)`,
  );
  insertContact.run("con_nia", "org_lumen", "Nia Brooks", "nia@lumen.example", "Partner manager");
  insertContact.run("con_devon", "org_lumen", "Devon Cho", "devon@lumen.example", "Finance");
}

function ensureTypeRules(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS type_rules (
      type_id TEXT PRIMARY KEY,
      rate_kind TEXT NOT NULL,
      rate_bps INTEGER NOT NULL,
      protection_days INTEGER NOT NULL,
      protection_applies INTEGER NOT NULL,
      context TEXT NOT NULL
    );
  `);
  const global = db.prepare("SELECT referral_rate_bps, protection_days FROM program_settings WHERE id = 1").get() as
    | { referral_rate_bps: number; protection_days: number }
    | undefined;
  const insert = db.prepare(
    `INSERT OR IGNORE INTO type_rules (type_id, rate_kind, rate_bps, protection_days, protection_applies, context)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  for (const rule of TYPE_RULE_DEFAULTS) {
    const rate = rule.id === "reseller" && global ? global.referral_rate_bps : rule.rateBps;
    const days = rule.id === "reseller" && global ? global.protection_days : rule.protectionDays;
    insert.run(rule.id, rule.rateKind, rate, days, rule.protectionApplies ? 1 : 0, rule.context);
  }
  db.prepare("UPDATE resources SET body = ? WHERE id = 'res_deals' AND body LIKE '%90 days%'").run(
    "Register the customer domain before active selling. Protection length and commission follow the partner type rule. A second partner cannot receive protection on the same domain while that window is open. Types with domain protection off do not hold the domain. Expired protection can be registered again. Existing Runpod direct customers are not eligible.",
  );
}

function ensureOnboardingCatalog(db: DatabaseSync) {
  const names = new Set(
    (db.prepare("PRAGMA table_info(onboarding_tasks)").all() as Array<{ name: string }>).map((column) => column.name),
  );
  const add = (name: string, definition: string) => {
    if (!names.has(name)) db.exec(`ALTER TABLE onboarding_tasks ADD COLUMN ${name} ${definition}`);
  };
  add("step_key", "TEXT");
  add("section", "TEXT");
  add("detail", "TEXT");
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_onboarding_step ON onboarding_tasks(partner_org_id, step_key)");
  const orgs = db.prepare("SELECT id FROM partner_orgs").all() as Array<{ id: string }>;
  const list = db.prepare("SELECT id, title, step_key FROM onboarding_tasks WHERE partner_org_id = ?");
  const assign = db.prepare("UPDATE onboarding_tasks SET step_key = ?, section = ?, detail = ?, sort_order = ? WHERE id = ? AND (step_key IS NULL OR step_key = '')");
  const insert = db.prepare(
    `INSERT INTO onboarding_tasks (id, partner_org_id, title, required, sort_order, completed_at, step_key, section, detail)
     VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
  );
  for (const org of orgs) {
    const tasks = list.all(org.id) as Array<{ id: string; title: string; step_key: string | null }>;
    const used = new Set(tasks.map((task) => task.step_key).filter(Boolean));
    for (const task of tasks) {
      if (task.step_key) continue;
      const match = ONBOARDING_STEPS.find((step) => step.title === task.title);
      if (!match || used.has(match.key)) continue;
      const index = ONBOARDING_STEPS.findIndex((step) => step.key === match.key);
      assign.run(match.key, match.section, match.detail, index + 1, task.id);
      used.add(match.key);
    }
    const keys = new Set(
      (list.all(org.id) as Array<{ step_key: string | null }>).map((task) => task.step_key).filter(Boolean),
    );
    ONBOARDING_STEPS.forEach((step, index) => {
      if (keys.has(step.key)) return;
      insert.run(`task_${org.id}_${step.key}`, org.id, step.title, step.required ? 1 : 0, index + 1, step.key, step.section, step.detail);
    });
  }
  const refresh = db.prepare("UPDATE onboarding_tasks SET section = ?, title = ?, detail = ? WHERE step_key = ?");
  for (const step of ONBOARDING_STEPS) refresh.run(step.section, step.title, step.detail, step.key);
}

function ensureDemoRecords(db: DatabaseSync) {
  db.prepare(
    `INSERT OR IGNORE INTO deals (
      id, partner_org_id, customer_name, customer_domain, title, estimated_value_cents,
      currency, attribution, status, protection_expires_at, owner_user_id, decision_reason,
      hubspot_deal_id, submitted_at, decided_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'USD', 'sourced', 'approved', ?, 'user_colby', ?, NULL, ?, ?, ?)`,
  ).run(
    "deal_cedar",
    "org_lumen",
    "Cedar Imaging",
    "cedar.example",
    "Render farm expansion",
    900_000,
    "2026-10-05T00:00:00.000Z",
    "Protection granted. Window closes Oct 5, 2026.",
    "2026-09-14T15:00:00.000Z",
    "2026-09-15T15:00:00.000Z",
    "2026-09-14T15:00:00.000Z",
  );
  const insertNote = db.prepare(
    `INSERT OR IGNORE INTO notes (
      id, entity_type, entity_id, partner_org_id, visibility, body, author_user_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  insertNote.run(
    "note_lumen_health",
    "partner",
    "org_lumen",
    "org_lumen",
    "internal",
    "Health is Watch because two required onboarding tasks are still open and the agreement review is Oct 6.",
    "user_colby",
    "2026-09-18T16:00:00.000Z",
  );
  insertNote.run(
    "note_acme_shared",
    "deal",
    "deal_acme",
    "org_northstar",
    "shared",
    "Customer asked for a capacity plan before the protection window ends.",
    "user_colby",
    "2026-09-17T16:00:00.000Z",
  );
  insertNote.run(
    "note_conflict_internal",
    "deal",
    "deal_conflict",
    "org_lumen",
    "internal",
    "Do not approve while Northstar holds acme.example.",
    "user_colby",
    "2026-09-18T16:30:00.000Z",
  );
}

function seed(db: DatabaseSync) {
  const at = "2026-09-01T15:00:00.000Z";
  const insertUser = db.prepare(
    `INSERT INTO users (id, name, email, role, partner_org_id, active, created_at)
     VALUES (?, ?, ?, ?, ?, 1, ?)`,
  );
  insertUser.run("user_colby", "Colby", "colby@runpod.example", "partnerships_admin", null, at);
  insertUser.run("user_lumen", "Avery Quinn", "avery@lumen.example", "partner_admin", "org_lumen", at);
  insertUser.run(
    "user_northstar",
    "Jordan Hale",
    "jordan@northstar.example",
    "partner_admin",
    "org_northstar",
    at,
  );

  const insertOrg = db.prepare(
    `INSERT INTO partner_orgs (
      id, name, domain, partner_type, motion, lifecycle, status, tier, certification,
      agreement_status, agreement_review_on, owner_user_id, health, hubspot_company_id,
      partnerstack_affiliate_id, created_at, updated_at
    ) VALUES (?, ?, ?, 'referral', 'non_link_referral', ?, 'active', ?, ?, ?, ?, 'user_colby', ?, ?, NULL, ?, ?)`,
  );
  insertOrg.run(
    "org_lumen",
    "Lumen Referral Co",
    "lumen.example",
    "onboarding",
    "registered",
    "none",
    "signed",
    "2026-10-06",
    "watch",
    null,
    "2026-08-12T15:00:00.000Z",
    "2026-09-18T15:00:00.000Z",
  );
  insertOrg.run(
    "org_northstar",
    "Northstar Compute",
    "northstar.example",
    "performing",
    "preferred",
    "referral_certified",
    "signed",
    "2027-03-01",
    "healthy",
    "HS-10442",
    "2026-06-02T15:00:00.000Z",
    "2026-09-04T15:00:00.000Z",
  );

  const insertContact = db.prepare(
    `INSERT INTO contacts (id, partner_org_id, name, email, title) VALUES (?, ?, ?, ?, ?)`,
  );
  insertContact.run("con_lumen", "org_lumen", "Avery Quinn", "avery@lumen.example", "Partner manager");
  insertContact.run(
    "con_northstar",
    "org_northstar",
    "Jordan Hale",
    "jordan@northstar.example",
    "Alliances lead",
  );

  const insertApp = db.prepare(
    `INSERT INTO applications (
      id, company_name, domain, contact_name, contact_email, partner_type, motion, country,
      use_case, expected_monthly_referrals, status, decision_reason, owner_user_id,
      agreement_status, partner_org_id, duplicate_of_partner_id, submitted_at, decided_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  insertApp.run(
    "app_lumen",
    "Lumen Referral Co",
    "lumen.example",
    "Avery Quinn",
    "avery@lumen.example",
    "referral",
    "non_link_referral",
    "United States",
    "Introduce GPU workloads from independent software consultants.",
    8,
    "approved",
    "Qualified for the non-link referral motion.",
    "user_colby",
    "signed",
    "org_lumen",
    null,
    "2026-08-10T15:00:00.000Z",
    "2026-08-12T15:00:00.000Z",
    "2026-08-10T15:00:00.000Z",
  );
  insertApp.run(
    "app_northstar",
    "Northstar Compute",
    "northstar.example",
    "Jordan Hale",
    "jordan@northstar.example",
    "referral",
    "non_link_referral",
    "Canada",
    "Refer ML platform teams that need on-demand GPU capacity.",
    15,
    "approved",
    "Qualified. Preferred tier was applied later from performance evidence.",
    "user_colby",
    "signed",
    "org_northstar",
    null,
    "2026-05-28T15:00:00.000Z",
    "2026-06-02T15:00:00.000Z",
    "2026-05-28T15:00:00.000Z",
  );
  insertApp.run(
    "app_harbor",
    "Harbor ML",
    "harbor.example",
    "Riley Cho",
    "riley@harbor.example",
    "referral",
    "non_link_referral",
    "United States",
    "Refer research labs that outgrow reserved GPU contracts.",
    6,
    "in_review",
    null,
    "user_colby",
    "none",
    null,
    null,
    "2026-09-20T15:00:00.000Z",
    null,
    "2026-09-20T15:00:00.000Z",
  );
  insertApp.run(
    "app_incomplete",
    "Incomplete Labs",
    "incomplete.example",
    "Sam Ortiz",
    "sam@incomplete.example",
    "referral",
    "non_link_referral",
    "United States",
    "",
    null,
    "incomplete",
    "Missing use case and expected monthly referrals.",
    null,
    "none",
    null,
    null,
    "2026-09-19T15:00:00.000Z",
    null,
    "2026-09-19T15:00:00.000Z",
  );
  insertApp.run(
    "app_duplicate",
    "Lumen Referral Co",
    "lumen.example",
    "Avery Quinn",
    "avery@lumen.example",
    "referral",
    "non_link_referral",
    "United States",
    "Second submission for an existing partner domain.",
    8,
    "duplicate",
    "Domain already belongs to Lumen Referral Co.",
    "user_colby",
    "none",
    null,
    "org_lumen",
    "2026-09-21T15:00:00.000Z",
    "2026-09-21T15:00:00.000Z",
    "2026-09-21T15:00:00.000Z",
  );

  const insertDeal = db.prepare(
    `INSERT INTO deals (
      id, partner_org_id, customer_name, customer_domain, title, estimated_value_cents,
      currency, attribution, status, protection_expires_at, owner_user_id, decision_reason,
      hubspot_deal_id, submitted_at, decided_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  insertDeal.run(
    "deal_acme",
    "org_northstar",
    "Acme Robotics",
    "acme.example",
    "GPU capacity for simulation training",
    4_000_000,
    "sourced",
    "approved",
    "2026-12-15T00:00:00.000Z",
    "user_colby",
    "Eligible new logo. Protection granted.",
    "HS-D-8831",
    "2026-09-10T15:00:00.000Z",
    "2026-09-16T15:00:00.000Z",
    "2026-09-10T15:00:00.000Z",
  );
  insertDeal.run(
    "deal_brightline",
    "org_northstar",
    "Brightline Health",
    "brightline.example",
    "Inference expansion",
    1_840_000,
    "sourced",
    "won",
    null,
    "user_colby",
    "Closed won. Revenue recognized in billing reference bill_8f21.",
    "HS-D-7702",
    "2026-07-08T15:00:00.000Z",
    "2026-08-02T15:00:00.000Z",
    "2026-07-08T15:00:00.000Z",
  );
  insertDeal.run(
    "deal_orbit",
    "org_northstar",
    "Orbit Labs",
    "orbit.example",
    "Influenced expansion of an existing account",
    1_500_000,
    "influenced",
    "approved",
    "2026-11-30T00:00:00.000Z",
    "user_colby",
    "Partner influenced an opportunity owned by Runpod direct. No referral commission.",
    null,
    "2026-09-05T15:00:00.000Z",
    "2026-09-08T15:00:00.000Z",
    "2026-09-05T15:00:00.000Z",
  );
  insertDeal.run(
    "deal_kite",
    "org_northstar",
    "Kite Analytics",
    "kite.example",
    "Batch training pilot",
    2_200_000,
    "sourced",
    "approved",
    "2026-07-30T00:00:00.000Z",
    "user_colby",
    "Protection window has ended.",
    null,
    "2026-04-20T15:00:00.000Z",
    "2026-05-01T15:00:00.000Z",
    "2026-04-20T15:00:00.000Z",
  );
  insertDeal.run(
    "deal_conflict",
    "org_lumen",
    "Acme Robotics",
    "acme.example",
    "Competing registration for Acme Robotics",
    3_600_000,
    "sourced",
    "in_review",
    null,
    "user_colby",
    null,
    null,
    "2026-09-18T15:00:00.000Z",
    null,
    "2026-09-18T15:00:00.000Z",
  );
  insertDeal.run(
    "deal_rejected",
    "org_lumen",
    "Runpod Direct Sample",
    "direct.example",
    "Registration of an existing direct customer",
    500_000,
    "sourced",
    "rejected",
    null,
    "user_colby",
    "Customer is an existing Runpod direct account and is not eligible for partner protection.",
    null,
    "2026-09-12T15:00:00.000Z",
    "2026-09-13T15:00:00.000Z",
    "2026-09-12T15:00:00.000Z",
  );

  db.prepare(
    `INSERT INTO revenue_events (id, deal_id, partner_org_id, kind, amount_cents, occurred_at, external_ref, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    "rev_brightline",
    "deal_brightline",
    "org_northstar",
    "revenue",
    1_840_000,
    "2026-08-02T00:00:00.000Z",
    "bill_8f21",
    "2026-08-02T15:00:00.000Z",
  );
  db.prepare(
    `INSERT INTO revenue_events (id, deal_id, partner_org_id, kind, amount_cents, occurred_at, external_ref, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    "rev_brightline_refund",
    "deal_brightline",
    "org_northstar",
    "refund",
    -240_000,
    "2026-09-04T00:00:00.000Z",
    "refund_8f21",
    "2026-09-04T15:00:00.000Z",
  );
  const insertCommission = db.prepare(
    `INSERT INTO commission_lines (
      id, revenue_event_id, deal_id, partner_org_id, rate_bps, amount_cents, status, note, created_at
    ) VALUES (?, ?, ?, ?, 1000, ?, ?, ?, ?)`,
  );
  insertCommission.run(
    "com_brightline",
    "rev_brightline",
    "deal_brightline",
    "org_northstar",
    184_000,
    "pending_verification",
    "Verification only. Live payout is excluded from this MVP.",
    "2026-08-02T15:00:00.000Z",
  );
  insertCommission.run(
    "com_brightline_refund",
    "rev_brightline_refund",
    "deal_brightline",
    "org_northstar",
    -24_000,
    "reversed",
    "Refund reversed the unremitted commission. No payout was sent.",
    "2026-09-04T15:00:00.000Z",
  );

  const insertTask = db.prepare(
    `INSERT INTO onboarding_tasks (id, partner_org_id, title, required, sort_order, completed_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const lumenTasks: Array<[string, string, number, string | null]> = [
    ["task_lumen_1", "Confirm company profile", 1, "2026-08-14T15:00:00.000Z"],
    ["task_lumen_2", "Acknowledge program terms", 1, "2026-08-18T15:00:00.000Z"],
    ["task_lumen_3", "Complete deal registration walkthrough", 1, null],
    ["task_lumen_4", "Submit first eligible referral", 1, null],
  ];
  lumenTasks.forEach(([id, title, required, completed], index) => {
    insertTask.run(id, "org_lumen", title, required, index + 1, completed);
  });
  const northstarTasks = [
    "Confirm company profile",
    "Acknowledge program terms",
    "Complete deal registration walkthrough",
    "Submit first eligible referral",
  ];
  northstarTasks.forEach((title, index) => {
    insertTask.run(
      `task_northstar_${index + 1}`,
      "org_northstar",
      title,
      1,
      index + 1,
      "2026-06-20T15:00:00.000Z",
    );
  });

  const insertResource = db.prepare(
    `INSERT INTO resources (
      id, title, summary, body, partner_types, min_tier, min_lifecycle, version, owner_name, review_date, published
    ) VALUES (?, ?, ?, ?, 'referral', ?, ?, 1, 'Colby', '2026-12-01', 1)`,
  );
  insertResource.run(
    "res_guide",
    "Non-link referral program guide",
    "Who the motion is for, what Runpod owns, and what the partner owns.",
    "Partners introduce customers without a tracked affiliate link. Runpod qualifies the customer, owns the commercial close, and attributes sourced pipeline back to the partner. Link-based affiliates stay in PartnerStack and are not enrolled here.",
    "registered",
    "qualified",
  );
  insertResource.run(
    "res_deals",
    "Deal registration rules",
    "How protection, conflicts, and expiry work for a non-link referral.",
    "Register the customer domain before active selling. Protection length and commission follow the partner type rule. A second partner cannot receive protection on the same domain while that window is open. Types with domain protection off do not hold the domain. Expired protection can be registered again. Existing Runpod direct customers are not eligible.",
    "registered",
    "onboarding",
  );
  insertResource.run(
    "res_preferred",
    "Preferred partner brief",
    "Additional visibility for Preferred and Strategic partners.",
    "Preferred partners receive earlier roadmap notes and a named partnerships owner for quarterly reviews. This resource is not part of the Registered onboarding path. Tier does not change certification status.",
    "preferred",
    "activated",
  );
  insertResource.run(
    "res_onboarding",
    "Onboarding checklist",
    "The four required steps before a partner is activated.",
    "Activation requires a signed agreement and every required checklist item. Certification is recorded separately and is not granted by finishing this list.",
    "registered",
    "agreement",
  );

  db.prepare(
    `INSERT INTO program_settings (id, referral_rate_bps, protection_days, payouts_enabled)
     VALUES (1, 1000, 90, 0)`,
  ).run();

  const insertEvent = db.prepare(
    `INSERT INTO events (id, entity_type, entity_id, actor_user_id, action, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  const events: Array<[string, string, string, string | null, string, string, string]> = [
    ["ev1", "application", "app_harbor", "user_colby", "application_submitted", "Queued for qualification.", "2026-09-20T15:00:00.000Z"],
    ["ev2", "application", "app_duplicate", "user_colby", "application_duplicate", "Matched existing partner Lumen Referral Co.", "2026-09-21T15:04:00.000Z"],
    ["ev3", "application", "app_incomplete", null, "application_incomplete", "Missing use case and expected monthly referrals.", "2026-09-19T15:00:00.000Z"],
    ["ev4", "deal", "deal_conflict", "user_lumen", "deal_submitted", "Customer domain matches an active protection held by Northstar Compute.", "2026-09-18T15:00:00.000Z"],
    ["ev5", "deal", "deal_acme", "user_colby", "deal_approved", "Protection through Dec 15, 2026.", "2026-09-16T15:00:00.000Z"],
    ["ev6", "deal", "deal_rejected", "user_colby", "deal_rejected", "Existing Runpod direct account.", "2026-09-13T15:00:00.000Z"],
    ["ev7", "deal", "deal_brightline", "user_colby", "revenue_recorded", "bill_8f21 · $18,400.00", "2026-08-02T15:00:00.000Z"],
    ["ev8", "deal", "deal_brightline", "user_colby", "refund_recorded", "refund_8f21 · $2,400.00", "2026-09-04T15:00:00.000Z"],
    ["ev9", "partner", "org_lumen", "user_colby", "partner_created", "Created from an approved non-link referral application.", "2026-08-12T15:00:00.000Z"],
    ["ev10", "partner", "org_northstar", "user_colby", "tier_changed", "Registered → Preferred. Certification was updated in a separate action.", "2026-08-01T15:00:00.000Z"],
  ];
  for (const [id, entityType, entityId, actor, action, note, created] of events) {
    insertEvent.run(id, entityType, entityId, actor, action, note, created);
  }
}
