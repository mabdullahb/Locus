import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { useExtractionStore } from "@/stores/extraction-store";
import { ProgressPipeline } from "@/components/dashboard/progress-pipeline";

const W = "Serper.dev returned 20 results without a single phone number.";

describe("provider warnings on the dashboard", () => {
  afterEach(() => useExtractionStore.setState({ status: "idle", stage: "idle", warnings: [] }));

  it("shows the warnings sent with a finished search", () => {
    useExtractionStore.getState().setComplete(20, { locationsFound: 20, warnings: [W] });
    render(<ProgressPipeline />);
    expect(screen.getByRole("status")).toHaveTextContent(W);
  });

  it("shows nothing when the search had no warnings", () => {
    useExtractionStore.getState().setComplete(20, { locationsFound: 20 });
    render(<ProgressPipeline />);
    expect(screen.queryByText(W)).toBeNull();
    expect(useExtractionStore.getState().warnings).toEqual([]);
  });

  it("clears old warnings when a new search starts, so they can't describe the wrong search", async () => {
    useExtractionStore.setState({ status: "complete", warnings: [W] });
    globalThis.fetch = (() => Promise.resolve({ ok: true, json: () => Promise.resolve({ sessionId: "s2" }) })) as unknown as typeof fetch;
    await useExtractionStore.getState().startExtraction({ keyword: "school", location: "ambajogai", enrichmentDepth: "standard" });
    expect(useExtractionStore.getState().warnings).toEqual([]);
  });

  it("says cancelled-search leads are kept only if they were saved before the cancel", () => {
    useExtractionStore.setState({ status: "aborted", stage: "aborted" });
    render(<ProgressPipeline />);
    expect(screen.getByText(/Leads saved before you cancelled are kept/)).toBeInTheDocument();
    expect(screen.queryByText(/Any leads already found were saved/)).toBeNull();
  });
});

describe("search errors on the dashboard", () => {
  afterEach(() => useExtractionStore.setState({ status: "idle", stage: "idle", errorMessage: null }));

  it("announces the error and brings it into view, since it is often below the fold", () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    useExtractionStore.setState({ status: "error", errorMessage: "Add a Serper.dev key in Settings > API Keys." });
    render(<ProgressPipeline />);
    expect(screen.getByRole("alert")).toHaveTextContent("Add a Serper.dev key");
    expect(scrollIntoView).toHaveBeenCalled();
  });
});

describe("progress steps after a failure", () => {
  afterEach(() => useExtractionStore.setState({ status: "idle", stage: "idle", errorMessage: null }));

  it("marks only the step that failed, with no green checks, when the server refuses the search", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    globalThis.fetch = (() =>
      Promise.resolve({ ok: false, status: 400, json: () => Promise.resolve({ error: "Add a search key first." }) })) as unknown as typeof fetch;
    await useExtractionStore.getState().startExtraction({ keyword: "school", location: "ambajogai", enrichmentDepth: "standard" });
    const { container } = render(<ProgressPipeline />);
    expect(screen.getByText("Starting Extraction")).toHaveClass("text-destructive");
    expect(container.querySelectorAll(".line-through")).toHaveLength(0);
  });

  it("checks the steps before the one where a running search failed", () => {
    useExtractionStore.setState({ status: "running", stage: "enriching" });
    useExtractionStore.getState().setError("Provider timed out.");
    render(<ProgressPipeline />);
    expect(screen.getByText("Parsing Listings")).toHaveClass("line-through");
    expect(screen.getByText("Email/Phone Enrichment")).toHaveClass("text-destructive");
    expect(screen.getByText("Formatting Dataset")).not.toHaveClass("line-through");
  });
});
