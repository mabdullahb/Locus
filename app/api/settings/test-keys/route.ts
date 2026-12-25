import { NextResponse } from "next/server";
import { requireUserId, unauthorized } from "@/lib/auth-helpers";
import { internalSecretHeaders } from "@/lib/internal-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { getWorkerUrl } from "@/lib/worker-url";

// Runs one small live call per saved key (see lib/providers/key-check.ts).
// Each run spends a little provider credit, hence the limit.
const LIMIT = { limit: 5, windowMs: 10 * 60 * 1000 };

export async function POST() {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return unauthorized();
  }

  if (!checkRateLimit(`test-keys:${userId}`, LIMIT)) {
    return NextResponse.json({ error: "Too many key tests. Wait a few minutes and try again." }, { status: 429 });
  }

  try {
    const res = await fetch(`${getWorkerUrl()}/api/providers/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...internalSecretHeaders() },
      body: JSON.stringify({ userId }),
      signal: AbortSignal.timeout(90_000),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json({ error: body.error || "Key test failed. Please try again." }, { status: 502 });
    }
    return NextResponse.json({ results: body.results ?? [] });
  } catch (err) {
    console.error(`[test-keys] worker unreachable at ${getWorkerUrl()}:`, (err as { cause?: { code?: string } })?.cause?.code ?? err);
    return NextResponse.json({ error: "Extraction service unavailable — please try again later." }, { status: 503 });
  }
}
