import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const requireUserId = vi.fn();
vi.mock("@/lib/auth-helpers", () => ({
  requireUserId: () => requireUserId(),
  unauthorized: () => new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 }),
}));

const userApiKey = {
  deleteMany: vi.fn(),
  updateMany: vi.fn(),
  upsert: vi.fn(),
};
vi.mock("@/lib/db", () => ({ prisma: { userApiKey, user: { findUnique: vi.fn() } } }));
vi.mock("@/lib/enrichment", async (orig) => ({
  ...(await orig<typeof import("@/lib/enrichment")>()),
  encryptApiKey: (k: string) => `enc(${k.length})`,
}));

async function route() {
  vi.resetModules();
  return import("@/app/api/settings/ai-key/route");
}

beforeEach(() => {
  requireUserId.mockReset().mockResolvedValue("user-1");
  Object.values(userApiKey).forEach((m) => m.mockReset().mockResolvedValue({ count: 1 }));
});

describe("removing and replacing API keys", () => {
  it("Remove deletes the stored key instead of only switching it off", async () => {
    const { DELETE } = await route();
    const res = await DELETE(new NextRequest("http://x/api/settings/ai-key?provider=serper", { method: "DELETE" }));
    expect(res.status).toBe(200);
    expect(userApiKey.deleteMany).toHaveBeenCalledWith({ where: { userId: "user-1", provider: "serper" } });
    expect(userApiKey.updateMany).not.toHaveBeenCalled();
  });

  it("saving a new search provider deletes the one it replaces, which the page could no longer show", async () => {
    const { POST } = await route();
    const res = await POST(
      new NextRequest("http://x/api/settings/ai-key", {
        method: "POST",
        body: JSON.stringify({ provider: "serper", apiKey: "a-long-enough-key" }),
      }),
    );
    expect(res.status).toBe(200);
    const where = userApiKey.deleteMany.mock.calls[0][0].where;
    expect(where.userId).toBe("user-1");
    expect(where.provider.in).toEqual(expect.arrayContaining(["serpapi", "google_places"]));
    expect(where.provider.in).not.toContain("serper");
    expect(userApiKey.updateMany).not.toHaveBeenCalled();
  });

  it("rejects a signed-out removal", async () => {
    requireUserId.mockRejectedValue(new Error("no session"));
    const { DELETE } = await route();
    const res = await DELETE(new NextRequest("http://x/api/settings/ai-key?provider=serper", { method: "DELETE" }));
    expect(res.status).toBe(401);
    expect(userApiKey.deleteMany).not.toHaveBeenCalled();
  });
});
