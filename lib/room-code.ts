import { randomBytes } from "node:crypto";

/** Crockford base32: digits and uppercase letters without I, L, O, U. */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const CODE_PATTERN = /^[0-9A-HJKMNP-TV-Z]{8}$/;

export function generateRoomCode(): string {
  const bytes = randomBytes(8);
  let code = "";
  for (let i = 0; i < bytes.length; i++) {
    // 256 is divisible by 32, so the modulo is unbiased.
    code += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return code;
}

/** Uppercase and trim; returns null for impossible codes. */
export function normalizeRoomCode(input: string): string | null {
  const code = input.trim().toUpperCase();
  return CODE_PATTERN.test(code) ? code : null;
}
