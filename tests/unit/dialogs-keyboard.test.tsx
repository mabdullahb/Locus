import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BulkSearchModal } from "@/components/dashboard/bulk-search-modal";
import { Topbar } from "@/components/layout/topbar";
import { useHistoryStore } from "@/stores/history-store";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: { user: { name: "QA Tester", email: "qa@example.test" } } }),
  signOut: vi.fn(),
}));

describe("account menu", () => {
  it("closes on Escape and returns focus to its button", () => {
    render(<Topbar />);
    const button = screen.getByRole("button", { name: "Account menu" });
    fireEvent.click(button);
    expect(screen.getByRole("button", { name: /sign out/i })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("button", { name: /sign out/i })).toBeNull();
    expect(button).toHaveFocus();
  });

  it("names the History button even when its text is hidden on phones", () => {
    useHistoryStore.setState({ sessions: [] });
    render(<Topbar />);
    expect(screen.getByRole("button", { name: "History" })).toBeInTheDocument();
  });
});

describe("bulk search dialog", () => {
  it("is announced as a dialog with its title", () => {
    render(<BulkSearchModal radius="10" onClose={() => {}} />);
    expect(screen.getByRole("dialog", { name: "Bulk search" })).toBeInTheDocument();
  });

  it("closes on Escape before queueing starts", () => {
    const onClose = vi.fn();
    render(<BulkSearchModal radius="10" onClose={onClose} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("ignores Escape while rows are queueing, like a backdrop click", async () => {
    const onClose = vi.fn();
    let release: () => void = () => {};
    globalThis.fetch = vi.fn(
      () => new Promise((r) => (release = () => r({ ok: true, json: () => Promise.resolve({ sessionId: "s" }) }))),
    ) as unknown as typeof fetch;
    const { container } = render(<BulkSearchModal radius="10" onClose={onClose} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(["query,location\nschool,Ambajogai\n"], "a.csv", { type: "text/csv" });
    Object.defineProperty(file, "text", { value: () => Promise.resolve("query,location\nschool,Ambajogai\n") });
    fireEvent.change(input, { target: { files: [file] } });
    fireEvent.click(await screen.findByRole("button", { name: /queue 1 search/i }));
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
    release();
  });
});
