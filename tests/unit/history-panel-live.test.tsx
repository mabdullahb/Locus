import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { useExtractionStore } from "@/stores/extraction-store";
import { useHistoryStore, type HistorySession } from "@/stores/history-store";
import { HistoryPanel } from "@/components/history/history-panel";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

function row(over: Partial<HistorySession>): HistorySession {
  return {
    id: "s1",
    query: "school",
    location: "ambajogai",
    status: "completed",
    yield: { leads: 5, emails: 1, phones: 2, enriched: 0 },
    config: {
      keyword: "school",
      location: "ambajogai",
      radius: "10",
      concurrency: 4,
      proxyType: "datacenter",
      enrichmentDepth: "standard",
      maxResults: 100,
      locale: "en-US",
    },
    startedAt: Date.now(),
    completedAt: null,
    duration: null,
    errorLog: null,
    ...over,
  };
}

let dbSessions: HistorySession[] = [];

beforeEach(() => {
  dbSessions = [];
  globalThis.fetch = vi.fn(() =>
    Promise.resolve({ ok: true, json: () => Promise.resolve({ sessions: dbSessions }) }),
  ) as unknown as typeof fetch;
  useHistoryStore.setState({ sessions: [], isPanelOpen: true });
});

afterEach(() => {
  useExtractionStore.setState({ status: "idle", sessionId: null, errorMessage: null });
  useHistoryStore.setState({ sessions: [], isPanelOpen: false });
});

describe("History panel shows only real searches", () => {
  it("adds no 'still running' entry for a search the server rejected before it started", async () => {
    render(<HistoryPanel />);
    // startExtraction sets running, then the 400 (no API key) sets error.
    act(() => useExtractionStore.setState({ status: "running" }));
    act(() => useExtractionStore.setState({ status: "error", errorMessage: "No search provider key" }));
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    expect(useHistoryStore.getState().sessions).toEqual([]);
    expect(screen.queryByLabelText(/Still running/)).toBeNull();
  });

  it("shows the real session with its real query, not a 'Live Extraction' stand-in", async () => {
    render(<HistoryPanel />);
    dbSessions = [row({ id: "real-1", status: "running" })];
    act(() => useExtractionStore.setState({ status: "running", sessionId: "real-1" }));
    await waitFor(() => expect(useHistoryStore.getState().sessions.map((s) => s.id)).toEqual(["real-1"]));
    expect(screen.queryByText("Live Extraction")).toBeNull();
    expect(screen.getByLabelText(/Still running/)).toBeDisabled();

    dbSessions = [row({ id: "real-1", status: "completed" })];
    act(() => useExtractionStore.setState({ status: "complete" }));
    await waitFor(() => expect(useHistoryStore.getState().sessions[0].status).toBe("completed"));
    expect(screen.getByLabelText("Download CSV")).toBeEnabled();
  });

  it("keeps the list it has when the history request fails", async () => {
    useHistoryStore.setState({ sessions: [row({ id: "kept" })] });
    globalThis.fetch = vi.fn(() => Promise.resolve({ ok: false, json: () => Promise.resolve({}) })) as unknown as typeof fetch;
    render(<HistoryPanel />);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    expect(useHistoryStore.getState().sessions.map((s) => s.id)).toEqual(["kept"]);
  });
});
