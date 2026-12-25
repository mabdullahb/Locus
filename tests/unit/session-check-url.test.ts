import { describe, expect, it } from "vitest";
import { sessionCheckUrls } from "@/lib/session-check-url";

describe("sessionCheckUrls", () => {
  it("calls the app on its own port first, not the address the browser used", () => {
    // Docker on host port 3100: localhost:3100 doesn't exist inside the container.
    expect(sessionCheckUrls("http://localhost:3100/dashboard", "3000")).toEqual([
      "http://127.0.0.1:3000/api/account/session-check",
      "http://localhost:3100/api/account/session-check",
    ]);
  });

  it("does the same behind a reverse proxy with a real domain", () => {
    expect(sessionCheckUrls("https://locus.example.com/history", "3000")[0]).toBe(
      "http://127.0.0.1:3000/api/account/session-check",
    );
  });

  it("defaults to port 3000 and doesn't repeat an identical address", () => {
    expect(sessionCheckUrls("http://127.0.0.1:3000/dashboard", undefined)).toEqual([
      "http://127.0.0.1:3000/api/account/session-check",
    ]);
  });
});
