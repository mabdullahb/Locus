import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";

// The app container must reach the worker by service name. A value taken from
// .env (often http://localhost:4000 for local dev) would point at the app
// container itself and every extraction would fail with "service unavailable".
describe("docker-compose app service", () => {
  it("pins WORKER_URL to the worker service, not an .env-interpolated value", () => {
    const compose = readFileSync("docker-compose.yml", "utf8");
    expect(compose).toMatch(/^\s+WORKER_URL: "http:\/\/worker:4000"$/m);
  });
});
