/**
 * Canonical site URL. Set `NEXT_PUBLIC_APP_URL` in production; localhost is
 * only the fallback for local development.
 */
export const siteUrl = (
  process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
).replace(/\/+$/, "");
