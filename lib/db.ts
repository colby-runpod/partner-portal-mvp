import { DatabaseSync } from "node:sqlite";
import { ONBOARDING_STEPS, TYPE_RULE_DEFAULTS } from "./onboarding";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

type GlobalDb = { prmDb?: DatabaseSync; prmDbPath?: string };

const globalForDb = globalThis as typeof globalThis & GlobalDb;
const EVAL_SEED = "2027-01-01-eval-3";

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
  seedIfEmpty(db);
  ensureAccessRoles(db);
  ensureOnboardingCatalog(db);
  ensureEvalSeed(db);
  ensureApplicationCodes(db);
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
      created_at TEXT NOT NULL,
      reference_code TEXT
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
      completed_at TEXT,
      step_key TEXT,
      section TEXT,
      detail TEXT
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

}

function seedIfEmpty(db: DatabaseSync) {
  const users = db.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number };
  if (users.count === 0) seed(db);
}

function ensureEvalSeed(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  const row = db.prepare("SELECT value FROM meta WHERE key = 'seed_version'").get() as { value: string } | undefined;
  if (row?.value === EVAL_SEED) return;
  db.exec("PRAGMA foreign_keys = OFF;");
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as Array<{ name: string }>;
  for (const table of tables) db.exec(`DROP TABLE IF EXISTS ${table.name}`);
  db.exec("PRAGMA foreign_keys = ON;");
  migrate(db);
  ensureDealColumns(db);
  ensureApplicationCodes(db);
  ensureOnboardingCatalog(db);
  ensureTypeRules(db);
  seedIfEmpty(db);
  ensureAccessRoles(db);
  ensureOnboardingCatalog(db);
  db.exec(`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  db.prepare("INSERT INTO meta (key, value) VALUES ('seed_version', ?)").run(EVAL_SEED);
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
  const at = new Date().toISOString();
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
    const rate = rule.id === "referral" && global ? global.referral_rate_bps : rule.rateBps;
    const days = rule.id === "referral" && global ? global.protection_days : rule.protectionDays;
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

function daysFromNow(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString();
}

function dayFromNow(days: number): string {
  return daysFromNow(days).slice(0, 10);
}

function seed(db: DatabaseSync) {
  const at = daysFromNow(-20);
  const insertUser = db.prepare(
    `INSERT INTO users (id, name, email, role, partner_org_id, active, created_at)
     VALUES (?, ?, ?, ?, ?, 1, ?)`,
  );
  insertUser.run("user_colby", "Colby", "colby@runpod.example", "partnerships_admin", null, at);
  insertUser.run("user_morgan", "Morgan Ellis", "morgan@runpod.example", "partnerships_reviewer", null, at);
  insertUser.run("user_lumen", "Avery Quinn", "avery@lumen.example", "partner_admin", "org_lumen", at);
  insertUser.run("user_nia", "Nia Brooks", "nia@lumen.example", "partner_member", "org_lumen", at);
  insertUser.run("user_devon", "Devon Cho", "devon@lumen.example", "partner_viewer", "org_lumen", at);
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
    dayFromNow(120),
    "healthy",
    null,
    daysFromNow(-18),
    daysFromNow(-2),
  );
  insertOrg.run(
    "org_northstar",
    "Northstar Compute",
    "northstar.example",
    "performing",
    "registered",
    "none",
    "signed",
    dayFromNow(180),
    "healthy",
    null,
    daysFromNow(-40),
    daysFromNow(-4),
  );

  const insertContact = db.prepare(
    `INSERT INTO contacts (id, partner_org_id, name, email, title) VALUES (?, ?, ?, ?, ?)`,
  );
  insertContact.run("con_lumen", "org_lumen", "Avery Quinn", "avery@lumen.example", "Partner manager");
  insertContact.run("con_nia", "org_lumen", "Nia Brooks", "nia@lumen.example", "Partner manager");
  insertContact.run("con_devon", "org_lumen", "Devon Cho", "devon@lumen.example", "Finance");
  insertContact.run(
    "con_northstar",
    "org_northstar",
    "Jordan Hale",
    "jordan@northstar.example",
    "Alliances lead",
  );

  const insertApp = db.prepare(
    `INSERT INTO applications (
      id, reference_code, company_name, domain, contact_name, contact_email, partner_type, motion, country,
      use_case, expected_monthly_referrals, status, decision_reason, owner_user_id,
      agreement_status, partner_org_id, duplicate_of_partner_id, submitted_at, decided_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  insertApp.run(
    "app_lumen",
    "LUMN-4K2P",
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
    "Qualified for the referral path.",
    "user_colby",
    "signed",
    "org_lumen",
    null,
    daysFromNow(-18),
    daysFromNow(-16),
    daysFromNow(-18),
  );
  insertApp.run(
    "app_northstar",
    "NRTH-8M3Q",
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
    "Qualified for the referral path.",
    "user_colby",
    "signed",
    "org_northstar",
    null,
    daysFromNow(-40),
    daysFromNow(-38),
    daysFromNow(-40),
  );
  insertApp.run(
    "app_harbor",
    "HARB-7K2M",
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
    daysFromNow(-1),
    null,
    daysFromNow(-1),
  );
  insertApp.run(
    "app_incomplete",
    "INC0-9Q4T",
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
    daysFromNow(-2),
    null,
    daysFromNow(-2),
  );
  insertApp.run(
    "app_duplicate",
    "DUPL-3N8R",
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
    daysFromNow(-1),
    daysFromNow(-1),
    daysFromNow(-1),
  );

  const insertDeal = db.prepare(
    `INSERT INTO deals (
      id, partner_org_id, customer_name, customer_domain, title, estimated_value_cents,
      currency, attribution, status, protection_expires_at, owner_user_id, decision_reason,
      hubspot_deal_id, customer_contact_name, customer_contact_email, country, use_case,
      expected_close_on, relationship, existing_customer, product_interest,
      submitted_at, decided_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
    daysFromNow(80),
    "user_colby",
    "Eligible new logo. Protection granted.",
    "Priya Shah",
    "priya@acme.example",
    "United States",
    "Simulation training that needs a short GPU burst before a customer demo.",
    dayFromNow(45),
    "new_introduction",
    "no",
    "gpu_cloud",
    daysFromNow(-10),
    daysFromNow(-8),
    daysFromNow(-10),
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
    "Avery Quinn",
    "avery@lumen.example",
    "United States",
    "Lumen introduced Acme for a second simulation cluster and needs a registration decision.",
    dayFromNow(40),
    "new_introduction",
    "no",
    "gpu_cloud",
    daysFromNow(-2),
    null,
    daysFromNow(-2),
  );
  insertDeal.run(
    "deal_existing",
    "org_lumen",
    "Ridge Analytics",
    "ridge.example",
    "Registration of an existing Runpod customer",
    1_200_000,
    "influenced",
    "in_review",
    null,
    "user_colby",
    null,
    "Morgan Blake",
    "morgan@ridge.example",
    "United States",
    "Ridge already buys GPU cloud from Runpod and asked Lumen to help expand the account.",
    dayFromNow(30),
    "existing_customer_of_partner",
    "yes",
    "gpu_cloud",
    daysFromNow(-1),
    null,
    daysFromNow(-1),
  );

  const insertTask = db.prepare(
    `INSERT INTO onboarding_tasks (id, partner_org_id, title, required, sort_order, completed_at, step_key, section, detail)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  ONBOARDING_STEPS.forEach((step, index) => {
    insertTask.run(
      `task_lumen_${step.key}`,
      "org_lumen",
      step.title,
      step.required ? 1 : 0,
      index + 1,
      index === 0 ? daysFromNow(-12) : null,
      step.key,
      step.section,
      step.detail,
    );
    insertTask.run(
      `task_northstar_${step.key}`,
      "org_northstar",
      step.title,
      step.required ? 1 : 0,
      index + 1,
      daysFromNow(-30),
      step.key,
      step.section,
      step.detail,
    );
  });

  db.prepare(
    `INSERT INTO program_settings (id, referral_rate_bps, protection_days, payouts_enabled)
     VALUES (1, 0, 90, 0)`,
  ).run();

  const insertNote = db.prepare(
    `INSERT INTO notes (
      id, entity_type, entity_id, partner_org_id, visibility, body, author_user_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  insertNote.run(
    "note_acme_shared",
    "deal",
    "deal_acme",
    "org_northstar",
    "shared",
    "Customer asked for a capacity plan before the protection window ends.",
    "user_colby",
    daysFromNow(-6),
  );
  insertNote.run(
    "note_conflict_internal",
    "deal",
    "deal_conflict",
    "org_lumen",
    "internal",
    "Do not approve while Northstar Compute holds acme.example.",
    "user_colby",
    daysFromNow(-2),
  );
  insertNote.run(
    "note_existing_internal",
    "deal",
    "deal_existing",
    "org_lumen",
    "internal",
    "Ridge Analytics is an existing Runpod customer. Decline partner protection and keep the Sales owner.",
    "user_colby",
    daysFromNow(-1),
  );

  const insertEvent = db.prepare(
    `INSERT INTO events (id, entity_type, entity_id, actor_user_id, action, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  const events: Array<[string, string, string, string | null, string, string, string]> = [
    ["ev1", "application", "app_harbor", "user_colby", "application_submitted", "Queued for qualification.", daysFromNow(-1)],
    ["ev2", "application", "app_duplicate", "user_colby", "application_duplicate", "Matched existing partner Lumen Referral Co.", daysFromNow(-1)],
    ["ev3", "application", "app_incomplete", null, "application_incomplete", "Missing use case and expected monthly referrals.", daysFromNow(-2)],
    ["ev4", "deal", "deal_conflict", "user_lumen", "deal_submitted", "Customer domain matches an active protection held by Northstar Compute.", daysFromNow(-2)],
    ["ev5", "deal", "deal_acme", "user_colby", "deal_approved", `Protection through ${dayFromNow(80)}.`, daysFromNow(-8)],
    ["ev6", "deal", "deal_existing", "user_lumen", "deal_submitted", "Partner reports this may already be a Runpod customer.", daysFromNow(-1)],
    ["ev7", "partner", "org_lumen", "user_colby", "partner_created", "Created from an approved referral application.", daysFromNow(-16)],
    ["ev8", "partner", "org_northstar", "user_colby", "partner_created", "Created from an approved referral application.", daysFromNow(-38)],
  ];
  for (const [id, entityType, entityId, actor, action, note, created] of events) {
    insertEvent.run(id, entityType, entityId, actor, action, note, created);
  }
}
