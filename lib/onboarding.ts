export type OnboardingStep = {
  key: string;
  section: string;
  title: string;
  detail: string;
  required: boolean;
};

export const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    key: "type",
    section: "Partner type",
    title: "Confirm your partner type",
    detail: "Read the six types. Your record highlights the one Partnerships stored. Motions can overlap.",
    required: true,
  },
  {
    key: "motions",
    section: "Partner type",
    title: "Confirm how motions overlap",
    detail: "Referral, reseller, marketplace, co-sell, co-marketing, integration, alliance, launch, and revenue share can combine. This portal enrolls non-link referral. Other motions are recorded and are not enrolled here.",
    required: true,
  },
  {
    key: "qualified",
    section: "Standing",
    title: "Qualified is not signed or active",
    detail: "Lifecycle, agreement, tier, certification, and status stay separate. Qualified does not mean the agreement is signed or the organization is active.",
    required: true,
  },
  {
    key: "profile",
    section: "Standing",
    title: "Confirm company profile",
    detail: "Check the company name, domain, and people on the company record before you register a customer.",
    required: true,
  },
  {
    key: "terms",
    section: "Standing",
    title: "Acknowledge program terms",
    detail: "Commission and customer-domain protection follow your partner type. Influenced work does not earn a referral fee. Payouts are off.",
    required: true,
  },
  {
    key: "walkthrough",
    section: "First referral",
    title: "Complete deal registration walkthrough",
    detail: "A registration needs the customer contact, country, use case, close date, relationship, product, and whether the customer already buys from Runpod.",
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
    id: "reseller",
    title: "Reseller / Channel",
    body: "Partners that source, influence, transact, or manage customer deals through referral, reseller, or MSP motions.",
    matches: ["referral", "reseller"],
  },
  {
    id: "technology",
    title: "Technology partners",
    body: "Platforms, tools, and infrastructure partners that improve workflows, interoperability, deployment paths, or customer outcomes.",
    matches: ["technology"],
  },
  {
    id: "si",
    title: "Systems integrators",
    body: "Enterprise consulting and implementation partners: referral, resale, implementation services, and account access.",
    matches: ["si"],
  },
  {
    id: "strategic",
    title: "Strategic alliances",
    body: "High-impact ecosystem relationships with executive alignment, joint go-to-market, long-term collaboration, or market-level leverage.",
    matches: ["strategic_alliance"],
  },
  {
    id: "model",
    title: "Model / AI partners",
    body: "Model builders and AI companies using Runpod infrastructure for hosting, launch partnerships, revenue share, or co-marketing.",
    matches: ["model"],
  },
  {
    id: "cloud",
    title: "Cloud and marketplace",
    body: "Hyperscalers and marketplace channels: marketplace listing, commit drawdown, co-sell, and cloud go-to-market.",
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
    id: "reseller",
    rateKind: "referral",
    rateBps: 1000,
    protectionDays: 90,
    protectionApplies: true,
    context: "Sourced referral, reseller, and MSP introductions can hold the customer domain and earn referral commission for verification. Influenced deals earn none.",
  },
  {
    id: "technology",
    rateKind: "referral",
    rateBps: 0,
    protectionDays: 90,
    protectionApplies: true,
    context: "The partnership is integration and design. A sourced customer introduction can be protected. There is no standard referral rate until Partnerships sets one. Integration work itself is not commission.",
  },
  {
    id: "si",
    rateKind: "referral",
    rateBps: 1000,
    protectionDays: 90,
    protectionApplies: true,
    context: "Referral and resale of a customer deal can be protected and verified. Implementation services and account access are not referral commission.",
  },
  {
    id: "strategic",
    rateKind: "none",
    rateBps: 0,
    protectionDays: 90,
    protectionApplies: false,
    context: "Joint go-to-market and executive alignment. No standard referral rate. Customer-domain protection stays off unless Partnerships turns it on for this type.",
  },
  {
    id: "model",
    rateKind: "revenue_share",
    rateBps: 0,
    protectionDays: 90,
    protectionApplies: false,
    context: "Hosting, launch partnerships, and co-marketing. A revenue-share rate verifies usage share. It is not a referral commission. Domain protection stays off unless turned on.",
  },
  {
    id: "cloud",
    rateKind: "none",
    rateBps: 0,
    protectionDays: 90,
    protectionApplies: false,
    context: "Marketplace listing, commit drawdown, and co-sell. Co-sell does not earn referral commission. This portal does not calculate commit drawdown or marketplace fees.",
  },
];
