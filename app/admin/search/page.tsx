import { requireAdmin } from "@/lib/auth";
import { searchWorkspace } from "@/lib/domain";
import { SearchResults } from "@/components/search-results";

export const metadata = { title: "Search" };

export default async function AdminSearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const user = await requireAdmin();
  const { q } = await searchParams;
  const query = q ?? "";
  return <SearchResults query={query} hits={searchWorkspace(query, user)} />;
}
