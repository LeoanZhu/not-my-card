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

// TODO (Leona) 2: write both functions, following the 3 steps above.
// Run `npm test` and the validate tests tell you when they're right.

// Returns the trimmed name, or null if it isn't a string, is empty after
// trimming, or is longer than MAX_NAME_LENGTH.
export function cleanName(raw: unknown): string | null {
  void raw;
  throw new Error("TODO (Leona) 2: cleanName");
}

// Returns the trimmed, uppercased code, or null if it isn't a string or
// isn't exactly CODE_LENGTH characters after cleaning.
export function cleanCode(raw: unknown): string | null {
  void raw;
  throw new Error("TODO (Leona) 2: cleanCode");
}
