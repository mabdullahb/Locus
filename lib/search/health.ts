import type { SearchResultItem } from "@/lib/search-utils";

// Providers change their responses without notice. Serper's /places dropped
// phone numbers in Nov 2026 and every lead was saved without one, and its
// /maps results later filled up with unrelated places. Neither raised an
// error, so nobody noticed until the data was already bad. These checks
// look at what a provider actually returned and say so plainly when it
// doesn't look like a normal response. Used after every search batch and by
// the "Test keys" button in Settings.

export interface ProviderWarning {
  code: "no_results" | "no_phones" | "no_coordinates" | "no_categories" | "mostly_filtered";
  message: string;
}

// Below this many results, an all-missing field is plausibly just a small,
// sparse result set rather than a changed response format.
const MIN_RESULTS_FOR_FIELD_CHECKS = 10;
const MOSTLY_FILTERED_RATIO = 0.4;

const SETTINGS_HINT = "Use Test keys in Settings > API Keys to check it.";

export function assessSearchResults(input: {
  providerLabel: string;
  raw: SearchResultItem[];
  // How many survived the radius/relevance/address filters. Omit when no
  // filtering happened (the Settings key test).
  kept?: number;
  query?: string;
  // Only Serper and SerpApi send categories. Google Places uses a different
  // format that Locus doesn't read.
  expectCategories: boolean;
}): ProviderWarning[] {
  const { providerLabel: p, raw, kept, query, expectCategories } = input;
  const warnings: ProviderWarning[] = [];

  if (raw.length === 0) {
    warnings.push({
      code: "no_results",
      message: `${p} returned no results. If searches that used to work now come back empty, the provider or your key may have a problem. ${SETTINGS_HINT}`,
    });
    return warnings;
  }

  if (raw.length >= MIN_RESULTS_FOR_FIELD_CHECKS) {
    if (!raw.some((r) => r.phone)) {
      warnings.push({
        code: "no_phones",
        message: `${p} returned ${raw.length} results without a single phone number. Its response format may have changed. ${SETTINGS_HINT}`,
      });
    }
    if (!raw.some((r) => r.lat != null && r.lng != null)) {
      warnings.push({
        code: "no_coordinates",
        message: `${p} returned no map coordinates, so the search radius couldn't be applied and results may come from far away. ${SETTINGS_HINT}`,
      });
    }
    if (expectCategories && !raw.some((r) => r.categories && r.categories.length > 0)) {
      warnings.push({
        code: "no_categories",
        message: `${p} returned no business categories, so unrelated places couldn't be filtered out. ${SETTINGS_HINT}`,
      });
    }
    if (kept != null && kept / raw.length < MOSTLY_FILTERED_RATIO) {
      warnings.push({
        code: "mostly_filtered",
        message: `Only ${kept} of ${raw.length} results from ${p} matched${query ? ` "${query}"` : ""} within your radius. Try a larger radius. If that doesn't help, ${p}'s results may have changed.`,
      });
    }
  }

  return warnings;
}
