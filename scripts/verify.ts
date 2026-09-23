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
  assert.equal(apps.find((item) => item.id === "app_incomplete")?.status, "incomplete");
  assert.equal(apps.find((item) => item.id === "app_duplicate")?.status, "duplicate");
  assert.equal(apps.find((item) => item.id === "app_duplicate")?.duplicateOfPartnerId, "org_lumen");
});

check("protection expiry and conflict", () => {
  const kite = domain.getDeal("deal_kite");
  const conflict = domain.getDeal("deal_conflict");
  assert.equal(kite?.status, "expired");
  assert.ok(conflict?.conflict);
  assert.equal(conflict?.conflict?.partnerName, "Northstar Compute");
  const blocked = domain.decideDeal("deal_conflict", "approved", "", admin());
  assert.equal(blocked.ok, false);
});

check("partner isolation", () => {
  assert.equal(domain.getDeal("deal_brightline", "org_lumen"), null);
  assert.ok(domain.getDeal("deal_brightline", "org_northstar"));
  const lumen = domain.findUser("user_lumen");
  assert.ok(lumen);
  const stolen = domain.submitDeal("org_northstar", registration(), lumen);
  assert.equal(stolen.ok, false);
});

check("resource audience", () => {
  const lumen = domain.getPartner("org_lumen");
  const northstar = domain.getPartner("org_northstar");
  assert.ok(lumen && northstar);
  const lumenTitles = domain.visibleResources(lumen).map((resource) => resource.id);
  const northstarTitles = domain.visibleResources(northstar).map((resource) => resource.id);
  assert.equal(lumenTitles.includes("res_preferred"), false);
  assert.equal(northstarTitles.includes("res_preferred"), true);
  assert.equal(lumenTitles.includes("res_guide"), true);
});

check("tier does not move certification", () => {
  const before = domain.getPartner("org_lumen");
  assert.ok(before);
  const result = domain.setTier("org_lumen", "preferred", admin());
  assert.equal(result.ok, true);
  const after = domain.getPartner("org_lumen");
  assert.equal(after?.tier, "preferred");
  assert.equal(after?.certification, before.certification);
  assert.equal(after?.lifecycle, before.lifecycle);
  domain.setTier("org_lumen", "registered", admin());
});

check("lifecycle gate and override", () => {
  const blocked = domain.advanceLifecycle("org_lumen", admin(), "");
  assert.equal(blocked.ok, false);
  const overridden = domain.advanceLifecycle("org_lumen", admin(), "Evidence reviewed outside the checklist.");
  assert.equal(overridden.ok, true);
  assert.equal(domain.getPartner("org_lumen")?.lifecycle, "activated");
});

check("commission verification and refund cap", () => {
  const check = domain.reconcile();
  assert.equal(check.ok, true);
  assert.equal(check.netRevenueCents, 1_600_000);
  assert.equal(check.netCommissionCents, 160_000);
  assert.equal(check.payoutsEnabled, false);
  const tooMuch = domain.recordRefund("deal_brightline", "20000", admin());
  assert.equal(tooMuch.ok, false);
  const refund = domain.recordRefund("deal_brightline", "100", admin());
  assert.equal(refund.ok, true);
  const lines = domain.listCommissions("org_northstar");
  assert.ok(lines.every((line) => line.status === "pending_verification" || line.status === "reversed"));
  const again = domain.reconcile();
  assert.equal(again.netCommissionCents, 159_000);
});

check("duplicate deal and influenced commission", () => {
  const duplicate = domain.submitDeal(
    "org_northstar",
    registration({ customerName: "Acme Robotics", customerDomain: "acme.example", title: "Again", estimatedValue: "1000" }),
    admin(),
  );
  assert.equal(duplicate.ok, false);
  const revenue = domain.recordRevenue("deal_orbit", "1000", admin());
  assert.equal(revenue.ok, true);
  const leak = domain.listCommissions().filter((line) => line.dealId === "deal_orbit");
  assert.equal(leak.length, 0);
});

check("approve application creates an isolated partner", () => {
  const created = domain.decideApplication("app_harbor", "approved", "Qualified.", admin());
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const orgId = created.data.partnerOrgId;
  assert.ok(orgId);
  const org = domain.getPartner(orgId);
  assert.equal(org?.tier, "registered");
  assert.equal(org?.certification, "none");
  assert.equal(org?.lifecycle, "qualified");
  const tasks = domain.listTasks(orgId);
  assert.equal(tasks.length, 7);
  assert.ok(tasks.some((task) => task.stepKey === "type"));
  assert.ok(tasks.some((task) => task.stepKey === "qualified"));
  const offboard = domain.setPartnerStatus(orgId, "offboarded", admin());
  assert.equal(offboard.ok, true);
  const user = domain.listUsers().find((item) => item.partnerOrgId === orgId);
  assert.equal(user?.active, false);
});

check("incomplete and affiliate applications do not enroll", () => {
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
  const affiliate = domain.createApplication({
    companyName: "Link Co",
    domain: "linkco.example",
    contactName: "Pat Link",
    contactEmail: "pat@linkco.example",
    partnerType: "referral",
    motion: "affiliate_link",
    country: "United States",
    useCase: "Existing affiliate",
    expectedMonthlyReferrals: "4",
  });
  assert.equal(affiliate.ok, true);
  if (affiliate.ok) assert.equal(affiliate.data.status, "coexistence_review");
  assert.equal(domain.listPartners().some((partner) => partner.domain === "linkco.example"), false);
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
  const shared = domain.listNotes("deal", "deal_acme", "partner").map((note) => note.body);
  assert.equal(shared.includes("Customer asked for a capacity plan before the protection window ends."), true);
  assert.equal(domain.listNotes("partner", "org_lumen", "partner").some((note) => note.visibility === "internal"), false);
});

check("search does not cross organizations", () => {
  const lumen = domain.findUser("user_lumen");
  const northstar = domain.findUser("user_northstar");
  assert.ok(lumen && northstar);
  const lumenAcme = domain.searchWorkspace("acme", lumen).map((hit) => hit.href);
  assert.equal(lumenAcme.includes("/portal/deals/deal_acme"), false);
  assert.equal(lumenAcme.includes("/portal/deals/deal_conflict"), true);
  assert.equal(domain.searchWorkspace("capacity plan", lumen).length, 0);
  assert.equal(domain.searchWorkspace("Do not approve", lumen).length, 0);
  assert.ok(domain.searchWorkspace("capacity plan", northstar).some((hit) => hit.kind === "note"));
  assert.equal(domain.searchWorkspace("Preferred partner", lumen).some((hit) => hit.href.includes("res_preferred")), false);
  assert.equal(domain.searchWorkspace("Preferred partner", northstar).some((hit) => hit.href.includes("res_preferred")), true);
  const adminHits = domain.searchWorkspace("harbor", admin()).map((hit) => hit.kind);
  assert.equal(adminHits.includes("application"), true);
});

check("portal people cannot cross organizations or own records", () => {
  const lumen = domain.findUser("user_lumen");
  assert.ok(lumen);
  const denied = domain.createPortalUser(
    { name: "Nope", email: "nope-people@lumen.example", role: "partnerships_admin", partnerOrgId: null, title: "" },
    lumen,
  );
  assert.equal(denied.ok, false);
  const cross = domain.createPortalUser(
    { name: "Nope", email: "nope-people@northstar.example", role: "partner_member", partnerOrgId: "org_northstar", title: "Ops" },
    lumen,
  );
  assert.equal(cross.ok, false);
  const duplicate = domain.createPortalUser(
    { name: "Avery Two", email: "avery@lumen.example", role: "partner_member", partnerOrgId: "org_lumen", title: "Ops" },
    admin(),
  );
  assert.equal(duplicate.ok, false);
  const created = domain.createPortalUser(
    { name: "Casey Ng", email: "casey.ng@lumen.example", role: "partner_member", partnerOrgId: "org_lumen", title: "Ops" },
    admin(),
  );
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(domain.findUser(created.data.id)?.partnerOrgId, "org_lumen");
  assert.equal(domain.getDeal("deal_acme", "org_lumen"), null);
  assert.equal(domain.setUserActive("user_colby", false, admin()).ok, false);
  assert.equal(domain.setRecordOwner("deal", "deal_acme", created.data.id, admin()).ok, false);
  assert.equal(domain.setRecordOwner("partner", "org_lumen", "user_colby", admin()).ok, true);
  assert.equal(domain.getPartner("org_lumen")?.ownerName, "Colby");
});

check("updates stay inside role and organization", () => {
  const lumen = domain.findUser("user_lumen");
  assert.ok(lumen);
  const stolen = domain.updateDeal("deal_acme", registration({ customerDomain: "acme.example", customerName: "Acme Robotics" }), lumen);
  assert.equal(stolen.ok, false);
  const approved = domain.updateDeal("deal_cedar", registration({ customerDomain: "cedar.example", customerName: "Cedar Imaging", estimatedValue: "9000" }), lumen);
  assert.equal(approved.ok, false);
  const locked = domain.updateDeal(
    "deal_cedar",
    registration({ customerDomain: "moved.example", customerName: "Cedar Imaging", estimatedValue: "9000" }),
    admin(),
  );
  assert.equal(locked.ok, false);
  const corrected = domain.updateDeal(
    "deal_conflict",
    registration({
      customerName: "Acme Robotics",
      customerDomain: "acme.example",
      title: "Competing registration for Acme Robotics",
      estimatedValue: "36000",
      customerContactName: "Avery Quinn",
      customerContactEmail: "avery@lumen.example",
    }),
    lumen,
  );
  assert.equal(corrected.ok, true);
  assert.equal(domain.getDeal("deal_conflict")?.customerContactEmail, "avery@lumen.example");
  const filled = domain.updateApplication("app_incomplete", {
    companyName: "Incomplete Labs",
    domain: "incomplete.example",
    contactName: "Sam Ortiz",
    contactEmail: "sam@incomplete.example",
    partnerType: "referral",
    motion: "non_link_referral",
    country: "United States",
    useCase: "Refer labs that need burst GPU capacity.",
    expectedMonthlyReferrals: "4",
  }, admin());
  assert.equal(filled.ok, true);
  if (filled.ok) assert.equal(filled.data.status, "in_review");
  const frozen = domain.updateApplication("app_lumen", {
    companyName: "Lumen Referral Co",
    domain: "lumen.example",
    contactName: "Avery Quinn",
    contactEmail: "avery@lumen.example",
    partnerType: "referral",
    motion: "non_link_referral",
    country: "United States",
    useCase: "Introduce GPU workloads.",
    expectedMonthlyReferrals: "8",
  }, admin());
  assert.equal(frozen.ok, false);
  const email = domain.updateUserProfile("user_lumen", { name: "Avery Quinn", email: "other@lumen.example" }, lumen);
  assert.equal(email.ok, false);
  const note = domain.updateNote("note_conflict_internal", { body: "Should stay internal." }, lumen);
  assert.equal(note.ok, false);
  const contact = domain.updateContact("con_lumen", { name: "Avery Quinn", email: "avery@lumen.example", title: "Partner manager" }, lumen);
  assert.equal(contact.ok, false);
});

check("deal registration captures review fields", () => {
  const thin = domain.submitDeal("org_lumen", registration({ customerContactEmail: "not-an-email", customerDomain: "thin.example" }), admin());
  assert.equal(thin.ok, false);
  const influenced = domain.submitDeal(
    "org_lumen",
    registration({
      customerName: "Capture Labs",
      customerDomain: "capture-labs.example",
      customerContactEmail: "ada@capture-labs.example",
      attribution: "influenced",
      existingCustomer: "yes",
      productInterest: "serverless",
    }),
    admin(),
  );
  assert.equal(influenced.ok, true);
  if (!influenced.ok) return;
  const deal = domain.getDeal(influenced.data.id);
  assert.equal(deal?.attribution, "influenced");
  assert.equal(deal?.existingCustomer, "yes");
  assert.equal(deal?.productInterest, "serverless");
  assert.equal(deal?.country, "United States");
  assert.ok(deal?.useCase);
});

check("attention queue and program settings", () => {
  const items = domain.attentionItems().map((item) => item.id);
  assert.equal(items.includes("conflict:deal_conflict"), true);
  assert.equal(items.includes("health:org_lumen"), true);
  assert.equal(items.includes("onboarding:org_lumen"), false);
  assert.equal(domain.getPartner("org_lumen")?.lifecycle, "activated");
  const cedar = domain.getDeal("deal_cedar");
  assert.equal(cedar?.partnerOrgId, "org_lumen");
  assert.equal(cedar?.status, "approved");
  const tooHigh = domain.updateProgramSettings({ referralRateBps: 3000, protectionDays: 90 }, admin());
  assert.equal(tooHigh.ok, false);
  const updated = domain.updateProgramSettings({ referralRateBps: 800, protectionDays: 60 }, admin());
  assert.equal(updated.ok, true);
  assert.equal(domain.getSettings().payoutsEnabled, false);
  assert.equal(domain.getSettings().referralRateBps, 800);
  domain.updateProgramSettings({ referralRateBps: 1000, protectionDays: 90 }, admin());
  const rules = domain.listTypeRules();
  assert.equal(rules.length, 6);
  assert.equal(rules.every((rule) => rule.context.length >= 12), true);
  assert.equal(rules.find((rule) => rule.typeId === "cloud")?.rateKind, "none");
  assert.equal(rules.find((rule) => rule.typeId === "cloud")?.protectionApplies, false);
  assert.equal(rules.find((rule) => rule.typeId === "model")?.rateKind, "revenue_share");
  assert.equal(rules.find((rule) => rule.typeId === "strategic")?.protectionApplies, false);
  assert.equal(domain.ruleForPartnerType("referral").typeId, "reseller");
  assert.equal(domain.ruleForPartnerType("strategic_alliance").typeId, "strategic");
  const contact = domain.addContact("org_lumen", { name: "Casey Ng", email: "not-an-email", title: "Ops" }, admin());
  assert.equal(contact.ok, false);
});

check("applicant reference and partner updates", () => {
  const created = domain.createApplication({
    companyName: "Status Check Co",
    domain: "status-check.example",
    contactName: "Ada Status",
    contactEmail: "ada@status-check.example",
    partnerType: "referral",
    motion: "non_link_referral",
    country: "United States",
    useCase: "Checking the public status page.",
    expectedMonthlyReferrals: "3",
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.match(created.data.referenceCode, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  const found = domain.lookupApplication("ada@status-check.example", created.data.referenceCode.toLowerCase());
  assert.equal(found?.status, "in_review");
  assert.equal(found?.companyName, "Status Check Co");
  assert.equal(domain.lookupApplication("other@status-check.example", created.data.referenceCode), null);
  assert.equal(domain.lookupApplication("ada@status-check.example", "ZZZZ-9999"), null);
  const updates = domain.listPartnerUpdates("org_lumen");
  assert.ok(updates.some((item) => item.href === "/portal/deals/deal_cedar"));
  assert.equal(updates.some((item) => item.detail.includes("Do not approve")), false);
  const northstar = domain.listPartnerUpdates("org_northstar");
  assert.ok(northstar.some((item) => item.href === "/portal/deals/deal_acme"));
  const next = domain.nextQueueItem("/admin/deals/deal_conflict");
  assert.ok(next);
  assert.notEqual(next?.href, "/admin/deals/deal_conflict");
});

check("partner type rules drive protection and commission", () => {
  const cloudApp = domain.createApplication({
    companyName: "Nimbus Cloud",
    domain: "nimbus-cloud.example",
    contactName: "Noor Cloud",
    contactEmail: "noor@nimbus-cloud.example",
    partnerType: "cloud",
    motion: "non_link_referral",
    country: "United States",
    useCase: "Marketplace listing for GPU capacity.",
    expectedMonthlyReferrals: "2",
  });
  assert.equal(cloudApp.ok, true);
  if (!cloudApp.ok) return;
  const approved = domain.decideApplication(cloudApp.data.id, "approved", "Qualified cloud channel.", admin());
  assert.equal(approved.ok, true);
  if (!approved.ok || !approved.data.partnerOrgId) return;
  const before = domain.listCommissions().length;
  const submitted = domain.submitDeal(
    approved.data.partnerOrgId,
    registration({
      customerName: "Harbor Grid",
      customerDomain: "harbor-grid.example",
      title: "Marketplace capacity",
      estimatedValue: "5000",
      customerContactEmail: "buyer@harbor-grid.example",
    }),
    admin(),
  );
  assert.equal(submitted.ok, true);
  if (!submitted.ok) return;
  const decision = domain.decideDeal(submitted.data.id, "approved", "", admin());
  assert.equal(decision.ok, true);
  const deal = domain.getDeal(submitted.data.id);
  assert.equal(deal?.status, "approved");
  assert.equal(deal?.protectionExpiresAt, null);
  const revenue = domain.recordRevenue(submitted.data.id, "1000", admin());
  assert.equal(revenue.ok, true);
  assert.equal(domain.listCommissions().length, before);
  const model = domain.updateTypeRule(
    "model",
    {
      rateKind: "revenue_share",
      rateBps: 500,
      protectionDays: 90,
      protectionApplies: false,
      context: "Hosting share for verification. This is not a referral commission.",
    },
    admin(),
  );
  assert.equal(model.ok, true);
  assert.equal(domain.getSettings().referralRateBps, 1000);
  assert.equal(domain.getSettings().payoutsEnabled, false);
  const reviewer = domain.findUser("user_morgan");
  const viewer = domain.findUser("user_devon");
  assert.ok(reviewer && viewer);
  assert.equal(reviewer.role, "partnerships_reviewer");
  assert.equal(viewer.role, "partner_viewer");
  assert.equal(domain.updateProgramSettings({ referralRateBps: 1000, protectionDays: 90 }, reviewer).ok, false);
  const viewerDeal = domain.submitDeal("org_lumen", registration({ customerDomain: "viewer-block.example", customerName: "Viewer Block" }), viewer);
  assert.equal(viewerDeal.ok, false);
  const member = domain.findUser("user_nia");
  assert.equal(member?.role, "partner_member");
  assert.equal(domain.createPortalUser(
    { name: "Blocked", email: "blocked-role@lumen.example", role: "partner_viewer", partnerOrgId: "org_lumen", title: "Ops" },
    member!,
  ).ok, false);
  assert.equal(domain.setUserRole("user_colby", "partnerships_reviewer", admin()).ok, false);
});

if (failures.length) {
  console.error(`\n${failures.length} failed`);
  process.exit(1);
}
console.log("\nAll MVP checks passed");
}

main();
