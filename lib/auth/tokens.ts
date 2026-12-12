import { createHash, randomBytes, randomUUID } from "node:crypto";

const TOKEN_BYTES = 24;

/** 24 random bytes, base64url. Returned to the browser exactly once. */
export function generateToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

/** Only the SHA-256 hex digest is stored in the database. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** 128-bit seed as 32 lowercase hex characters. */
export function generateSeed(): string {
  return randomBytes(16).toString("hex");
}

export function newId(): string {
  return randomUUID();
}

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
