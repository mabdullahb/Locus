import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { SetupKeysBanner } from "@/components/dashboard/setup-keys-banner";

function keysResponse(body: unknown, ok = true) {
  globalThis.fetch = vi.fn(() => Promise.resolve({ ok, json: () => Promise.resolve(body) })) as unknown as typeof fetch;
}

afterEach(() => vi.restoreAllMocks());

describe("dashboard prompt to add a search key", () => {
  it("asks a user with no keys to add one, linking to API Keys", async () => {
    keysResponse({ keys: [] });
    render(<SetupKeysBanner />);
    expect(await screen.findByRole("link", { name: "Add a key" })).toHaveAttribute("href", "/api-keys");
  });

  it("still asks when the only keys are AI or email keys, which can't run a search", async () => {
    keysResponse({ keys: [{ provider: "anthropic" }, { provider: "hunter" }] });
    render(<SetupKeysBanner />);
    expect(await screen.findByText(/Add a search key/)).toBeInTheDocument();
  });

  it("stays hidden once a search key is saved", async () => {
    keysResponse({ keys: [{ provider: "serper" }] });
    render(<SetupKeysBanner />);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    expect(screen.queryByText(/Add a search key/)).toBeNull();
  });

  it("stays hidden when the key list fails to load, rather than guessing", async () => {
    keysResponse({ error: "boom" }, false);
    render(<SetupKeysBanner />);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    expect(screen.queryByText(/Add a search key/)).toBeNull();
  });
});
