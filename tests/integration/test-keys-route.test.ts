import { beforeEach, describe, expect, it, vi } from "vitest";

const requireUserId = vi.fn();
vi.mock("@/lib/auth-helpers", () => ({
  requireUserId: () => requireUserId(),
  unauthorized: () => new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 }),
}));
vi.mock("@/lib/internal-auth", () => ({ internalSecretHeaders: () => ({ "x-internal-secret": "s" }) }));

async function load() {
  vi.resetModules();
  return (await import("@/app/api/settings/test-keys/route")).POST;
}

describe("POST /api/settings/test-keys", () => {
  beforeEach(() => {
    requireUserId.mockReset().mockResolvedValue("user-1");
    vi.stubEnv("WORKER_URL", "http://worker.test:4000");
  });

  it("rejects a signed-out request", async () => {
    requireUserId.mockRejectedValue(new Error("no session"));
    expect((await (await load())()).status).toBe(401);
  });

  it("asks the worker to test only the signed-in user's keys and returns the results", async () => {
    const results = [{ provider: "serper", label: "Serper.dev", status: "ok", message: "Working." }];
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({ results }) });
    vi.stubGlobal("fetch", fetchMock);
    const res = await (await load())();
    expect(await res.json()).toEqual({ results });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://worker.test:4000/api/providers/check");
    expect(JSON.parse(init.body)).toEqual({ userId: "user-1" });
    expect(init.headers["x-internal-secret"]).toBe("s");
  });

  it("limits repeated tests, since each one spends provider credits", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({ results: [] }) }));
    const POST = await load();
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await POST()).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
  });

  it("explains a worker error or an unreachable worker", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: () => Promise.resolve({ error: "Key check failed" }) }));
    const bad = await (await load())();
    expect(bad.status).toBe(502);
    expect((await bad.json()).error).toBe("Key check failed");

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(Object.assign(new Error("fetch failed"), { cause: { code: "ECONNREFUSED" } })));
    const down = await (await load())();
    expect(down.status).toBe(503);
  });
});
