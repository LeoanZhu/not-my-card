// Runtime checks for incoming payloads.
// TypeScript types vanish at runtime, so a modified client can send anything:
// null, a number, a 10 MB string. Every function here takes `unknown` and
// returns either a clean value or null (meaning "reject").
//
// Order matters, always:
//   1. check the SHAPE (is it even a string?)
//   2. CLEAN it (trim, uppercase)
//   3. check the cleaned VALUE (empty? too long?)
// Skipping step 1 is the M0 crash: calling .trim() on null throws.

import { CODE_LENGTH } from "./rooms.js";

export const MAX_NAME_LENGTH = 20;

// Returns the trimmed name, or null if it isn't a string, is empty after
// trimming, or is longer than MAX_NAME_LENGTH.
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim();
  if (name.length === 0) return null;
  if (name.length > MAX_NAME_LENGTH) return null;
  return name;
}

// Returns the trimmed, uppercased code, or null if it isn't a string or
// isn't exactly CODE_LENGTH characters after cleaning.
export function cleanCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  if (code.length !== CODE_LENGTH) return null;
  return code;
}
