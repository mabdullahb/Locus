// Where the Next.js API routes reach the Express extraction worker.
//
// WORKER_URL is a plain runtime variable, read when the request runs. Docker
// Compose pins it to the worker's service name. NEXT_PUBLIC_SERVER_URL is the
// older name and is kept as a fallback for local `npm run dev`, but it can't
// be relied on under Docker: Next.js inlines NEXT_PUBLIC_* at build time, and
// the same .env that says "localhost:4000" for local dev leaks into the image,
// where localhost is the app container itself, not the worker.
export function getWorkerUrl(): string {
  return process.env.WORKER_URL || process.env.NEXT_PUBLIC_SERVER_URL || "http://localhost:4000";
}
