export const dynamic = "force-dynamic";

/**
 * Deployment fingerprint. Safe to expose: no secrets, only the deployed commit
 * and whether the database is configured. Useful for verifying that a fix is
 * actually live.
 */
export function GET(): Response {
  return Response.json({
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
    environment: process.env.VERCEL_ENV ?? "local",
    databaseConfigured: Boolean(process.env.DATABASE_URL),
  });
}
