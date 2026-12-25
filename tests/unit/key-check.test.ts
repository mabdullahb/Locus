import { describe, expect, it, vi } from "vitest";
import { checkKey, checkKeys, TEST_SEARCH, type KeyCheckDeps } from "@/lib/providers/key-check";
import type { SearchResultItem } from "@/lib/search-utils";

const place = (over: Partial<SearchResultItem> = {}): SearchResultItem => ({
  title: "Cafe", address: "1 Main St", phone: "+1 206 555 0100", website: null, rating: null, reviews: null,
  lat: 47.6, lng: -122.3, placeId: null, categories: ["Coffee shop"], ...over,
});

function deps(over: Partial<KeyCheckDeps> = {}): KeyCheckDeps {
  return {
    search: vi.fn().mockResolvedValue(Array.from({ length: 20 }, () => place())),
    enrich: vi.fn().mockResolvedValue({ email: "hello@locus-test-bakery.example", phone: null, confidence: 0.9, source: "website" }),
    hunterAccount: vi.fn().mockResolvedValue({ ok: true, status: 200 }),
    ...over,
  };
}

describe("checkKey: search providers", () => {
  it("passes a normal response and reports what came back", async () => {
    const d = deps();
    const r = await checkKey({ provider: "serper", apiKey: "serper-key-123" }, d);
    expect(r).toMatchObject({ provider: "serper", label: "Serper.dev", status: "ok" });
    expect(r.message).toContain("20 businesses, 20 with phone numbers");
    expect(d.search).toHaveBeenCalledWith("serper", "serper-key-123", TEST_SEARCH.query, TEST_SEARCH.location);
  });

  it("warns when the provider dropped a field it used to send", async () => {
    const d = deps({ search: vi.fn().mockResolvedValue(Array.from({ length: 20 }, () => place({ phone: null }))) });
    const r = await checkKey({ provider: "serper", apiKey: "k-123456" }, d);
    expect(r.status).toBe("warning");
    expect(r.message).toContain("without a single phone number");
  });

  it("doesn't expect categories from Google Places", async () => {
    const d = deps({ search: vi.fn().mockResolvedValue([place({ categories: null })]) });
    expect((await checkKey({ provider: "google_places", apiKey: "k-123456" }, d)).status).toBe("ok");
  });
});

describe("checkKey: AI providers", () => {
  it("passes when the AI finds the test email (case-insensitive)", async () => {
    const d = deps({ enrich: vi.fn().mockResolvedValue({ email: "Hello@Locus-Test-Bakery.example ", phone: null, confidence: 1, source: "website" }) });
    const r = await checkKey({ provider: "anthropic", apiKey: "k-123456", model: "m1" }, d);
    expect(r.status).toBe("ok");
    expect(d.enrich).toHaveBeenCalledWith("anthropic", "k-123456", "Locus Test Bakery", expect.stringContaining("hello@locus-test-bakery.example"), "m1");
  });

  it("warns when the AI answers but misses or invents the email", async () => {
    const miss = deps({ enrich: vi.fn().mockResolvedValue({ email: null, phone: null, confidence: null, source: "none" }) });
    expect((await checkKey({ provider: "openai", apiKey: "k-123456" }, miss)).message).toContain("got nothing");
    const wrong = deps({ enrich: vi.fn().mockResolvedValue({ email: "info@other.example", phone: null, confidence: 0.4, source: "website" }) });
    expect((await checkKey({ provider: "openai", apiKey: "k-123456" }, wrong)).message).toContain('"info@other.example"');
  });
});

describe("checkKey: Hunter", () => {
  it("passes an accepted key and explains a rejected one", async () => {
    expect((await checkKey({ provider: "hunter", apiKey: "k-123456" }, deps())).status).toBe("ok");
    const bad = await checkKey({ provider: "hunter", apiKey: "k-123456" }, deps({ hunterAccount: vi.fn().mockResolvedValue({ ok: false, status: 401 }) }));
    expect(bad).toMatchObject({ status: "failed", message: expect.stringContaining("rejected") });
    const other = await checkKey({ provider: "hunter", apiKey: "k-123456" }, deps({ hunterAccount: vi.fn().mockResolvedValue({ ok: false, status: 503 }) }));
    expect(other.message).toContain("HTTP 503");
  });
});

describe("checkKey: failures", () => {
  it("reports a thrown error without leaking the key", async () => {
    const key = "AIza" + "SyD-secret-test-key-0000000000000000";
    const d = deps({ enrich: vi.fn().mockRejectedValue(new Error(`Gemini (Google): 400 for https://example.test/v1?key=${key}`)) });
    const r = await checkKey({ provider: "gemini", apiKey: key }, d);
    expect(r.status).toBe("failed");
    expect(r.message).toContain("Gemini");
    expect(r.message).not.toContain(key);
  });

  it("handles an unknown provider without throwing", async () => {
    expect((await checkKey({ provider: "mystery", apiKey: "k-123456" }, deps())).status).toBe("warning");
  });

  it("checks every key, and one failure doesn't stop the others", async () => {
    const d = deps({ search: vi.fn().mockRejectedValue(new Error("Serper.dev HTTP 403: Unauthorized")) });
    const out = await checkKeys([{ provider: "serper", apiKey: "k-123456" }, { provider: "hunter", apiKey: "h-123456" }], d);
    expect(out.map((r) => [r.provider, r.status])).toEqual([["serper", "failed"], ["hunter", "ok"]]);
  });
});
