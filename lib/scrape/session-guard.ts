// A cancel (POST /api/scrape/[sessionId]/cancel) only flips the session's
// status to "aborted". The worker used to check that only before enrichment,
// so a search fetch already in flight still saved its results afterwards: a
// bakery search cancelled at 12:39:42 saved 46 leads at 12:39:47, with the
// session's total left at 0. Callers check this inside the same transaction
// that saves the results, right before writing anything.
type SessionReader = {
  scrapeSession: {
    findUnique(args: { where: { id: string }; select: { status: true } }): Promise<{ status: string } | null>;
  };
};

export async function isSessionStillRunning(db: SessionReader, sessionId: string): Promise<boolean> {
  const session = await db.scrapeSession.findUnique({ where: { id: sessionId }, select: { status: true } });
  return session?.status === "running";
}
