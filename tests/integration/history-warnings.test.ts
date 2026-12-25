import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth-helpers", () => ({
  requireUserId: vi.fn().mockResolvedValue("user-1"),
  unauthorized: () => new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 }),
}));
vi.mock("@/lib/db", () => ({
  prisma: {
    scrapeSession: { findUnique: vi.fn() },
    businessLead: { groupBy: vi.fn().mockResolvedValue([]), count: vi.fn().mockResolvedValue(0) },
    enrichmentLog: { count: vi.fn().mockResolvedValue(0) },
  },
}));

import { prisma } from "@/lib/db";
import { GET } from "@/app/api/history/[id]/route";

const findUnique = prisma.scrapeSession.findUnique as ReturnType<typeof vi.fn>;
const session = (config: unknown) => ({
  id: "s1", userId: "user-1", query: "school", location: "ambajogai", status: "completed", totalYield: 5,
  radius: "25", concurrency: 8, proxyType: "residential", config, startedAt: new Date(), completedAt: new Date(),
  duration: 10, errorLog: null,
});
async function warningsFor(config: unknown) {
  findUnique.mockResolvedValue(session(config));
  const res = await GET(new NextRequest("http://localhost/api/history/s1"), { params: Promise.resolve({ id: "s1" }) });
  return (await res.json()).warnings;
}

// The dashboard's fallback path (no WebSocket "complete") reads provider
// warnings from here, so they must survive the round trip.
describe("GET /api/history/[id] warnings", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns the warnings saved with the search", async () => {
    expect(await warningsFor({ warnings: ["Serper.dev returned no map coordinates."] })).toEqual(["Serper.dev returned no map coordinates."]);
  });

  it("returns an empty list for older searches and drops anything that isn't text", async () => {
    expect(await warningsFor({})).toEqual([]);
    expect(await warningsFor(null)).toEqual([]);
    expect(await warningsFor({ warnings: "not a list" })).toEqual([]);
    expect(await warningsFor({ warnings: ["ok", 3, null] })).toEqual(["ok"]);
  });
});
