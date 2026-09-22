import { PageHeader } from "@/components/ui";

export default function PortalNotFound() {
  return (
    <PageHeader
      kicker="Not available"
      title="That record is not in your organization."
      lede="This workspace only shows your deals, tasks, outcomes, and eligible resources."
    />
  );
}
