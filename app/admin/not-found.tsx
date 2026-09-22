import { PageHeader } from "@/components/ui";

export default function AdminNotFound() {
  return (
    <PageHeader
      kicker="Not available"
      title="That record is not in the workspace."
      lede="Check the link, or return to the review queue."
    />
  );
}
