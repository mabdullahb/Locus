import { assessSearchResults } from "@/lib/search/health";
import type { SearchResultItem } from "@/lib/search-utils";
import { getProviderCategory, getProviderLabel } from "@/lib/enrichment/provider-registry";
import type { EnrichmentProviderType, EnrichmentResult } from "@/lib/enrichment/types";
import { sanitizeLog } from "@/lib/enrichment/log-sanitizer";

// The "Test keys" button in Settings > API Keys. Each saved key gets one
// small live call, checked for what Locus actually depends on, not just
// "did the request succeed". A provider can keep answering 200 while
// silently dropping a field (Serper's phone numbers, Nov 2026).

export type KeyCheckStatus = "ok" | "warning" | "failed";

export interface KeyCheckResult {
  provider: string;
  label: string;
  status: KeyCheckStatus;
  message: string;
}

export interface KeyCheckDeps {
  // One small search through the same code path real extractions use.
  search(provider: string, apiKey: string, query: string, location: string): Promise<SearchResultItem[]>;
  enrich(provider: EnrichmentProviderType, apiKey: string, businessName: string, page: string, model?: string): Promise<EnrichmentResult>;
  hunterAccount(apiKey: string): Promise<{ ok: boolean; status: number }>;
}

// A generic query that returns plenty of phones and categories anywhere.
export const TEST_SEARCH = { query: "coffee shop", location: "Seattle, WA" };

// A fake contact page. The AI passes if it pulls out exactly this email.
const TEST_BUSINESS = "Locus Test Bakery";
const TEST_EMAIL = "hello@locus-test-bakery.example";
const TEST_PAGE = [
  `${TEST_BUSINESS} | Fresh bread daily`,
  "Visit us at 12 Main Street. Open 7am to 3pm.",
  `Questions or orders: email ${TEST_EMAIL} or call +1 555 0100.`,
].join("\n");

// Errors go back to the browser, and some carry the key (Gemini puts it in
// the request URL), so they're redacted first.
function shortError(err: unknown, apiKey: string): string {
  const raw = sanitizeLog(err instanceof Error ? err.message : String(err));
  const message = apiKey.length >= 6 ? raw.split(apiKey).join("***") : raw;
  return message.length > 300 ? `${message.slice(0, 300)}...` : message;
}

export async function checkKey(
  key: { provider: string; apiKey: string; model?: string | null },
  deps: KeyCheckDeps,
): Promise<KeyCheckResult> {
  const { provider, apiKey } = key;
  const label = getProviderLabel(provider);
  const result = (status: KeyCheckStatus, message: string): KeyCheckResult => ({ provider, label, status, message });

  try {
    switch (getProviderCategory(provider)) {
      case "business-search": {
        const raw = await deps.search(provider, apiKey, TEST_SEARCH.query, TEST_SEARCH.location);
        const warnings = assessSearchResults({
          providerLabel: label,
          raw,
          expectCategories: provider === "serper" || provider === "serpapi",
        });
        if (warnings.length > 0) return result("warning", warnings.map((w) => w.message).join(" "));
        const phones = raw.filter((r) => r.phone).length;
        return result("ok", `Working. A test search returned ${raw.length} businesses, ${phones} with phone numbers.`);
      }
      case "ai-enrichment": {
        const out = await deps.enrich(provider as EnrichmentProviderType, apiKey, TEST_BUSINESS, TEST_PAGE, key.model ?? undefined);
        if (out.email?.trim().toLowerCase() === TEST_EMAIL) {
          return result("ok", "Working. It found the email on a test contact page.");
        }
        return result(
          "warning",
          `${label} answered but didn't find the email on a test contact page (got ${out.email ? `"${out.email}"` : "nothing"}). Emails may be missed until this is fixed. Its response format or the selected model may have changed.`,
        );
      }
      case "email-finder": {
        const { ok, status } = await deps.hunterAccount(apiKey);
        if (ok) return result("ok", "Working. The key was accepted.");
        return result("failed", status === 401 ? "The key was rejected. Check it or create a new one." : `${label} answered with HTTP ${status}.`);
      }
      default:
        return result("warning", "Locus doesn't know how to test this provider.");
    }
  } catch (err) {
    return result("failed", shortError(err, apiKey));
  }
}

export async function checkKeys(
  keys: Array<{ provider: string; apiKey: string; model?: string | null }>,
  deps: KeyCheckDeps,
): Promise<KeyCheckResult[]> {
  // In parallel: each call is independent and some take 10s+.
  return Promise.all(keys.map((k) => checkKey(k, deps)));
}
