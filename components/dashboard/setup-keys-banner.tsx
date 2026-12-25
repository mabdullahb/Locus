"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { KeyRound } from "lucide-react";
import { getProvidersByCategory } from "@/lib/enrichment/provider-registry";

const SEARCH_PROVIDERS = new Set(getProvidersByCategory("business-search").map((p) => p.value));

// A new account has no keys, and used to learn that only when its first
// search was refused. Shown only once the key list has loaded and has no
// search key: never while loading, and never when the request fails, so a
// network blip doesn't tell someone with keys to add them.
export function SetupKeysBanner() {
  const [needsKey, setNeedsKey] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/settings/ai-key")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data || !Array.isArray(data.keys)) return;
        const hasSearchKey = data.keys.some((k: { provider?: string }) => SEARCH_PROVIDERS.has(k.provider ?? ""));
        setNeedsKey(!hasSearchKey);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!needsKey) return null;

  return (
    <div
      role="note"
      className="flex flex-col gap-3 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <p className="text-foreground">
          Add a search key to run your first search. Locus uses your own SerpApi, Serper.dev or Google Maps Places
          API key.
        </p>
      </div>
      <Link
        href="/api-keys"
        className="inline-flex shrink-0 items-center justify-center rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
      >
        Add a key
      </Link>
    </div>
  );
}
