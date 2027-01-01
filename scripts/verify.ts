import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

async function main() {
const file = path.join(os.tmpdir(), `prm-verify-${process.pid}.db`);
for (const suffix of ["", "-shm", "-wal"]) {
  fs.rmSync(file + suffix, { force: true });
}
process.env.PRM_DB_PATH = file;

const domain = await import("../lib/domain");
const { findUser } = domain;

function admin() {
  const user = findUser("user_colby");
  assert.ok(user);
  return user;
}

function closeDate() {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 60);
  return date.toISOString().slice(0, 10);
}

function registration(overrides: Record<string, string> = {}) {
  return {
    customerName: "Nope",
    customerDomain: "nope.example",
    title: "Nope",
    estimatedValue: "10",
    note: "",
    customerContactName: "Pat Example",
    customerContactEmail: "pat@nope.example",
    country: "United States",
    useCase: "Training a vision model that outgrew their own machines.",
    expectedCloseOn: closeDate(),
    relationship: "new_introduction",
    existingCustomer: "no",
    productInterest: "gpu_cloud",
    attribution: "sourced",
    ...overrides,
  };
}

const failures: string[] = [];
function check(name: string, fn: () => void) {
  try {
    fn();
    console.log(`ok  ${name}`);
  } catch (error) {
    failures.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
    console.error(`fail ${name}`);
    console.error(error);
  }
}

check("seeded queue and duplicate", () => {
  const apps = domain.listApplications();
  assert.equal(apps.find((item) => item.id === "app_harbor")?.status, "in_review");
  assert.equal(apps.find((item) => item.id === "app_harbor")?.referenceCode, "HARB-7K2M");
  assert.equal(apps.find((item) => item.id === "app_incomplete")?.status, "incomplete");
  assert.equal(apps.find((item) => item.id === "app_duplicate")?.status, "duplicate");
  assert.equal(apps.find((item) => item.id === "app_duplicate")?.duplicateOfPartnerId, "org_lumen");
});

check("current conflict and existing customer", () => {
  const conflict = domain.getDeal("deal_conflict");
  const existing = domain.getDeal("deal_existing");
  const acme = domain.getDeal("deal_acme");
  assert.equal(acme?.status, "approved");
  assert.ok(acme?.protectionExpiresAt && acme.protectionExpiresAt > new Date().toISOString());
  assert.ok(conflict?.conflict);
  assert.equal(conflict?.conflict?.partnerName, "Northstar Compute");
  assert.equal(conflict?.customerContactName, "Avery Quinn");
  assert.ok(conflict?.useCase);
  assert.equal(existing?.existingCustomer, "yes");
  assert.equal(existing?.status, "in_review");
  const blocked = domain.decideDeal("deal_conflict", "approved", "", admin());
  assert.equal(blocked.ok, false);
});

check("partner isolation", () => {
  assert.equal(domain.getDeal("deal_acme", "org_lumen"), null);
  assert.ok(domain.getDeal("deal_acme", "org_northstar"));
  const lumen = domain.findUser("user_lumen");
  assert.ok(lumen);
  const stolen = domain.submitDeal("org_northstar", registration(), lumen);
  assert.equal(stolen.ok, false);
});

check("ask for more information", () => {
  const asked = domain.decideApplication("app_harbor", "needs_info", "Please add the expected monthly referrals.", admin());
  assert.equal(asked.ok, true);
  assert.equal(domain.getApplication("app_harbor")?.status, "needs_info");
  const receipt = domain.lookupApplication("riley@harbor.example", "HARB-7K2M");
  assert.equal(receipt?.status, "needs_info");
  assert.match(receipt?.reason ?? "", /monthly referrals/);
});

check("approve application creates an isolated partner", () => {
  const created = domain.decideApplication("app_harbor", "approved", "Qualified.", admin());
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const orgId = created.data.partnerOrgId;
  assert.ok(orgId);
  const org = domain.getPartner(orgId);
  assert.equal(org?.partnerType, "referral");
  const user = domain.listUsers().find((item) => item.partnerOrgId === orgId);
  assert.equal(user?.email, "riley@harbor.example");
  const tasks = domain.listTasks(orgId);
  assert.equal(tasks.length, 4);
  assert.equal(domain.ruleForPartnerType("referral").title, "Referral");
});

check("incomplete and duplicate applications do not enroll", () => {
  const incomplete = domain.createApplication({
    companyName: "Missing Co",
    domain: "missing.example",
    contactName: "Pat",
    contactEmail: "pat@missing.example",
    partnerType: "referral",
    motion: "non_link_referral",
    country: "",
    useCase: "",
    expectedMonthlyReferrals: "",
  });
  assert.equal(incomplete.ok, true);
  if (incomplete.ok) assert.equal(incomplete.data.status, "incomplete");
  const duplicate = domain.createApplication({
    companyName: "Lumen Referral Co",
    domain: "lumen.example",
    contactName: "Avery Quinn",
    contactEmail: "again@lumen.example",
    partnerType: "referral",
    motion: "non_link_referral",
    country: "United States",
    useCase: "Second submission for an existing partner domain.",
    expectedMonthlyReferrals: "4",
  });
  assert.equal(duplicate.ok, true);
  if (duplicate.ok) assert.equal(duplicate.data.status, "duplicate");
  assert.equal(domain.listPartners().some((partner) => partner.domain === "missing.example"), false);
});

check("notes stay inside the organization", () => {
  const lumen = domain.findUser("user_lumen");
  const northstar = domain.findUser("user_northstar");
  assert.ok(lumen && northstar);
  const hidden = domain.listNotes("deal", "deal_conflict", "partner").map((note) => note.id);
  assert.equal(hidden.includes("note_conflict_internal"), false);
  assert.equal(domain.listNotes("deal", "deal_conflict", "admin").some((note) => note.id === "note_conflict_internal"), true);
  const stolen = domain.addNote(
    { entityType: "deal", entityId: "deal_acme", visibility: "shared", body: "Not our deal." },
    lumen,
  );
  assert.equal(stolen.ok, false);
  assert.equal(domain.searchWorkspace("Do not approve", lumen).length, 0);
  assert.equal(domain.searchWorkspace("capacity plan", lumen).length, 0);
  assert.ok(domain.searchWorkspace("capacity plan", northstar).some((hit) => hit.kind === "note"));
});

check("viewer cannot register and reviewer cannot be required for isolation", () => {
  const viewer = domain.findUser("user_devon");
  const reviewer = domain.findUser("user_morgan");
  assert.ok(viewer && reviewer);
  assert.equal(viewer.role, "partner_viewer");
  const viewerDeal = domain.submitDeal("org_lumen", registration({ customerDomain: "viewer-block.example", customerName: "Viewer Block" }), viewer);
  assert.equal(viewerDeal.ok, false);
});

check("deal registration captures review fields", () => {
  const thin = domain.submitDeal("org_lumen", registration({ customerContactEmail: "not-an-email", customerDomain: "thin.example" }), admin());
  assert.equal(thin.ok, false);
  const submitted = domain.submitDeal(
    "org_lumen",
    registration({
      customerName: "Capture Labs",
      customerDomain: "capture-labs.example",
      customerContactEmail: "ada@capture-labs.example",
    }),
    admin(),
  );
  assert.equal(submitted.ok, true);
  if (!submitted.ok) return;
  const deal = domain.getDeal(submitted.data.id);
  assert.equal(deal?.country, "United States");
  assert.ok(deal?.useCase);
  const decision = domain.decideDeal(submitted.data.id, "approved", "Eligible.", admin());
  assert.equal(decision.ok, true);
  assert.equal(domain.getDeal(submitted.data.id)?.status, "approved");
});

check("attention queue shows the live conflict", () => {
  const items = domain.attentionItems().map((item) => item.id);
  assert.equal(items.includes("conflict:deal_conflict"), true);
});

if (failures.length) {
  console.error(`\n${failures.length} failed`);
  process.exit(1);
}
console.log("\nAll evaluation checks passed");
}

main();
