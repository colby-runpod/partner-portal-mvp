export type OnboardingStep = {
  key: string;
  section: string;
  title: string;
  detail: string;
  required: boolean;
};

export const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    key: "profile",
    section: "Company",
    title: "Confirm company profile",
    detail: "Check the company name, domain, and people on the company record before you register a customer.",
    required: true,
  },
  {
    key: "terms",
    section: "Company",
    title: "Acknowledge demo terms",
    detail: "This evaluation uses one referral path and a 90-day customer-domain protection window. There is no live commission rate.",
    required: true,
  },
  {
    key: "walkthrough",
    section: "First referral",
    title: "Review how to register a deal",
    detail: "A registration needs the customer, contact, use case, and whether Runpod already has the account.",
    required: true,
  },
  {
    key: "first",
    section: "First referral",
    title: "Submit first eligible referral",
    detail: "Protection starts only after Partnerships approves the customer domain.",
    required: true,
  },
];

export const PARTNER_TYPE_GUIDE: Array<{ id: string; title: string; body: string; matches: string[] }> = [
  {
    id: "referral",
    title: "Referral",
    body: "Referral partners introduce a named customer. Runpod qualifies the opportunity and decides the registration.",
    matches: ["referral"],
  },
  {
    id: "reseller",
    title: "Reseller",
    body: "Reseller motions are outside this evaluation. The walkthrough uses the referral path only.",
    matches: ["reseller"],
  },
  {
    id: "technology",
    title: "Technology partners",
    body: "Technology partnerships are outside this evaluation.",
    matches: ["technology"],
  },
  {
    id: "si",
    title: "Systems integrators",
    body: "Systems integrator motions are outside this evaluation.",
    matches: ["si"],
  },
  {
    id: "strategic",
    title: "Strategic alliances",
    body: "Strategic alliances are outside this evaluation.",
    matches: ["strategic_alliance"],
  },
  {
    id: "model",
    title: "Model / AI partners",
    body: "Model and AI partnerships are outside this evaluation.",
    matches: ["model"],
  },
  {
    id: "cloud",
    title: "Cloud and marketplace",
    body: "Cloud and marketplace motions are outside this evaluation.",
    matches: ["cloud"],
  },
];

export type TypeRuleDefault = {
  id: string;
  rateKind: "referral" | "revenue_share" | "none";
  rateBps: number;
  protectionDays: number;
  protectionApplies: boolean;
  context: string;
};

export const TYPE_RULE_DEFAULTS: TypeRuleDefault[] = [
  {
    id: "referral",
    rateKind: "none",
    rateBps: 0,
    protectionDays: 90,
    protectionApplies: true,
    context: "Demo referral path. Approval holds the customer domain for 90 days. This evaluation has no live commission rate.",
  },
  {
    id: "reseller",
    rateKind: "none",
    rateBps: 0,
    protectionDays: 90,
    protectionApplies: true,
    context: "Reseller rules are parked for this evaluation.",
  },
  {
    id: "technology",
    rateKind: "none",
    rateBps: 0,
    protectionDays: 90,
    protectionApplies: true,
    context: "Technology rules are parked for this evaluation.",
  },
  {
    id: "si",
    rateKind: "none",
    rateBps: 0,
    protectionDays: 90,
    protectionApplies: true,
    context: "Systems integrator rules are parked for this evaluation.",
  },
  {
    id: "strategic",
    rateKind: "none",
    rateBps: 0,
    protectionDays: 90,
    protectionApplies: false,
    context: "Strategic alliance rules are parked for this evaluation.",
  },
  {
    id: "model",
    rateKind: "none",
    rateBps: 0,
    protectionDays: 90,
    protectionApplies: false,
    context: "Model partner rules are parked for this evaluation.",
  },
  {
    id: "cloud",
    rateKind: "none",
    rateBps: 0,
    protectionDays: 90,
    protectionApplies: false,
    context: "Cloud and marketplace rules are parked for this evaluation.",
  },
];
