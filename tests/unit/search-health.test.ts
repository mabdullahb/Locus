import { describe, expect, it } from "vitest";
import { assessSearchResults } from "@/lib/search/health";
import type { SearchResultItem } from "@/lib/search-utils";

function item(over: Partial<SearchResultItem> = {}): SearchResultItem {
  return {
    title: "Cafe", address: "1 Main St", phone: "+1 555 0100", website: null, rating: null, reviews: null,
    lat: 47.6, lng: -122.3, placeId: null, categories: ["Coffee shop"], ...over,
  };
}
const many = (n: number, over: Partial<SearchResultItem> = {}) => Array.from({ length: n }, () => item(over));
const codes = (w: { code: string }[]) => w.map((x) => x.code);

describe("assessSearchResults", () => {
  it("says nothing about a normal response", () => {
    expect(assessSearchResults({ providerLabel: "Serper.dev", raw: many(20), kept: 18, expectCategories: true })).toEqual([]);
  });

  it("flags an empty response", () => {
    const w = assessSearchResults({ providerLabel: "Serper.dev", raw: [], expectCategories: true });
    expect(codes(w)).toEqual(["no_results"]);
    expect(w[0].message).toContain("Serper.dev");
    expect(w[0].message).toContain("Settings > API Keys");
  });

  // Regression: Serper's /places dropped phone numbers in Nov 2026 and no
  // one was told. Every lead was saved without a phone.
  it("flags a full page with no phone numbers at all", () => {
    expect(codes(assessSearchResults({ providerLabel: "Serper.dev", raw: many(20, { phone: null }), expectCategories: true }))).toEqual(["no_phones"]);
  });

  it("flags missing coordinates (radius can't be applied)", () => {
    expect(codes(assessSearchResults({ providerLabel: "SerpApi", raw: many(12, { lat: null, lng: null }), expectCategories: true }))).toEqual(["no_coordinates"]);
  });

  it("flags missing categories only for providers that normally send them", () => {
    const raw = many(15, { categories: null });
    expect(codes(assessSearchResults({ providerLabel: "Serper.dev", raw, expectCategories: true }))).toEqual(["no_categories"]);
    expect(assessSearchResults({ providerLabel: "Google Maps Places API", raw, expectCategories: false })).toEqual([]);
  });

  it("flags when most results were filtered out, naming the search", () => {
    const w = assessSearchResults({ providerLabel: "Serper.dev", raw: many(100), kept: 39, query: "school", expectCategories: true });
    expect(codes(w)).toEqual(["mostly_filtered"]);
    expect(w[0].message).toContain('"school"');
    expect(assessSearchResults({ providerLabel: "Serper.dev", raw: many(100), kept: 40, expectCategories: true })).toEqual([]);
  });

  it("doesn't judge fields on a small result set, which can be sparse for real", () => {
    expect(assessSearchResults({ providerLabel: "Serper.dev", raw: many(9, { phone: null, lat: null, lng: null, categories: null }), kept: 1, expectCategories: true })).toEqual([]);
  });

  it("one phone is enough to pass", () => {
    const raw = [...many(19, { phone: null }), item()];
    expect(assessSearchResults({ providerLabel: "Serper.dev", raw, expectCategories: true })).toEqual([]);
  });
});
