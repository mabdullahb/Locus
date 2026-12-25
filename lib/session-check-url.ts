// The page guard in proxy.ts checks for revoked sessions by calling this
// app's own /api/account/session-check. It used to call the address the
// browser used, which a server can't always reach from the inside: in Docker
// on any host port but 3000, or behind a reverse proxy with a real domain,
// the call failed and every signed-in page bounced to /login. So the app's
// own local address comes first, and the browser's address is only a
// fallback for a dev server started on another port.
const SESSION_CHECK_PATH = "/api/account/session-check";

export function sessionCheckUrls(requestUrl: string, port = process.env.PORT): string[] {
  const local = `http://127.0.0.1:${port || "3000"}${SESSION_CHECK_PATH}`;
  const external = new URL(SESSION_CHECK_PATH, requestUrl).toString();
  return local === external ? [local] : [local, external];
}
