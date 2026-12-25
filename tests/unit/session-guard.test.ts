import { describe, expect, it, vi } from "vitest";
import { isSessionStillRunning } from "@/lib/scrape/session-guard";

function db(status: string | null) {
  return { scrapeSession: { findUnique: vi.fn().mockResolvedValue(status ? { status } : null) } };
}

describe("isSessionStillRunning", () => {
  // Regression: a search cancelled mid-fetch still saved 46 leads.
  it("is false once the session was cancelled", async () => {
    expect(await isSessionStillRunning(db("aborted"), "s1")).toBe(false);
  });

  it("is true while the session is running", async () => {
    expect(await isSessionStillRunning(db("running"), "s1")).toBe(true);
  });

  it("is false for a finished, failed or deleted session", async () => {
    expect(await isSessionStillRunning(db("completed"), "s1")).toBe(false);
    expect(await isSessionStillRunning(db("failed"), "s1")).toBe(false);
    expect(await isSessionStillRunning(db(null), "s1")).toBe(false);
  });

  it("reads the session it was asked about", async () => {
    const d = db("running");
    await isSessionStillRunning(d, "abc");
    expect(d.scrapeSession.findUnique).toHaveBeenCalledWith({ where: { id: "abc" }, select: { status: true } });
  });
});
