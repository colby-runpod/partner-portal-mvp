export const EVAL_BANNER =
  "Evaluation build. Demo data only — not live partners, and not connected to Fours, HubSpot, or payouts.";

export function EvalBanner() {
  return <div className="banner">{EVAL_BANNER}</div>;
}
