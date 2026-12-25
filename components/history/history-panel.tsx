"use client";

import { useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { X, History, ExternalLink } from "lucide-react";
import { useHistoryStore, type HistorySession } from "@/stores/history-store";
import { useExtractionStore } from "@/stores/extraction-store";
import { buildRerunUrl } from "@/lib/rerun-params";
import { HistoryCard } from "./history-card";

const LIVE_REFRESH_MS = 5000;

export function HistoryPanel() {
  const router = useRouter();
  const sessions = useHistoryStore((s) => s.sessions);
  const isPanelOpen = useHistoryStore((s) => s.isPanelOpen);
  const closePanel = useHistoryStore((s) => s.closePanel);
  const replaceSessions = useHistoryStore((s) => s.replaceSessions);

  const extractionStatus = useExtractionStore((s) => s.status);

  const sessionId = useExtractionStore((s) => s.sessionId);

  // The panel shows the real sessions from the database, nothing synthesized.
  // It used to insert a client-made "Live Extraction / Current" placeholder
  // when a search started and try to keep it in step with the dashboard.
  // That placeholder was never swapped for the real row, so until a reload
  // the newest entry had made-up settings (Re-run filled the form with
  // "Live Extraction" in "Current"), and a search rejected before it
  // started (no API key) left it stuck as "still running" with no row
  // behind it at all.
  const refresh = useCallback(() => {
    fetch("/api/history?pageSize=100")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.sessions)) replaceSessions(data.sessions);
      })
      .catch(() => {});
  }, [replaceSessions]);

  // On mount, when a search gets its session id, and when it ends.
  useEffect(() => {
    refresh();
  }, [refresh, sessionId, extractionStatus]);

  // While a search runs, its row's counts change, so poll for them.
  useEffect(() => {
    if (extractionStatus !== "running") return;
    const timer = setInterval(refresh, LIVE_REFRESH_MS);
    return () => clearInterval(timer);
  }, [extractionStatus, refresh]);

  // Was previously a no-op navigate that ignored the session entirely —
  // "Re-run with same config" didn't actually carry any config anywhere.
  const handleReRun = (session: HistorySession) => {
    closePanel();
    router.push(
      buildRerunUrl({
        keyword: session.config.keyword,
        location: session.config.location,
        enrichmentDepth: session.config.enrichmentDepth,
        radius: session.config.radius,
        locale: session.config.locale,
      }),
    );
  };

  const handleViewDetails = () => {
    closePanel();
    router.push("/history");
  };

  return (
    <>
      {isPanelOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/20 backdrop-blur-xs"
          onClick={closePanel}
        />
      )}

      <div
        // Closed, the panel only slides off-screen (kept mounted for the
        // transition). inert takes it out of Tab order and the
        // accessibility tree, otherwise keyboard focus walked into every
        // invisible Re-run / Download CSV button behind the page.
        inert={!isPanelOpen}
        className={`fixed right-0 top-0 z-40 flex h-full w-80 flex-col border-l border-border bg-card shadow-xl transition-transform duration-300 ${
          isPanelOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-primary" />
            <h2 className="font-display text-sm font-semibold text-foreground">
              History
            </h2>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              {sessions.length}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => {
                closePanel();
                router.push("/history");
              }}
              className="flex items-center gap-1 rounded px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ExternalLink className="h-3 w-3" />
              Full View
            </button>
            <button
              onClick={closePanel}
              aria-label="Close history panel"
              className="flex items-center justify-center rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto p-3">
          {sessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <History className="mb-2 h-8 w-8 text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">No sessions yet</p>
              <p className="text-xs text-muted-foreground/60">
                Start an extraction to see it here
              </p>
            </div>
          ) : (
            sessions.map((session) => (
              <HistoryCard
                key={session.id}
                session={session}
                onReRun={handleReRun}
                onViewDetails={handleViewDetails}
              />
            ))
          )}
        </div>
      </div>
    </>
  );
}
