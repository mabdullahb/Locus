import { afterEach, describe, expect, it, vi } from "vitest";
import { getWorkerUrl } from "@/lib/worker-url";

describe("getWorkerUrl", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("prefers WORKER_URL over a local-dev NEXT_PUBLIC_SERVER_URL (Docker case)", () => {
    vi.stubEnv("WORKER_URL", "http://worker:4000");
    vi.stubEnv("NEXT_PUBLIC_SERVER_URL", "http://localhost:4000");
    expect(getWorkerUrl()).toBe("http://worker:4000");
  });

  it("falls back to NEXT_PUBLIC_SERVER_URL when WORKER_URL is unset", () => {
    vi.stubEnv("WORKER_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SERVER_URL", "http://example.test:4000");
    expect(getWorkerUrl()).toBe("http://example.test:4000");
  });

  it("defaults to localhost:4000 when neither is set", () => {
    vi.stubEnv("WORKER_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SERVER_URL", "");
    expect(getWorkerUrl()).toBe("http://localhost:4000");
  });
});
