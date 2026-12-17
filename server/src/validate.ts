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

import {
  ROUND_OPTIONS,
  TIMER_OPTIONS,
  findCategory,
  type Settings,
} from "@card-guess/shared";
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

// TODO (Leona) 1: cleanSettings
// Returns clean Settings, or null if ANY field is wrong. Same order as above:
// shape first, then the value.
//   - raw must be an object and not null (same check as your M1 handlers)
//   - categoryId: null (not picked yet) OR a string that findCategory() knows
//   - timerSeconds: null (not picked yet) OR a number in TIMER_OPTIONS
//   - rounds: a number in ROUND_OPTIONS (never null, it has a default)
// Build the result from ONLY these 3 fields, don't return raw itself, so
// extra fields a cheater adds (like hostId) are dropped.
//
// Building blocks:
//   const { categoryId, timerSeconds, rounds } = raw as Record<string, unknown>;
//       -> pulls 3 fields out of raw. Record<string, unknown> means "an object
//          whose fields could be anything", so TypeScript makes you check them.
//   TIMER_OPTIONS.includes(timerSeconds)    -> true if it's one of the presets
//   findCategory(categoryId)                -> the category, or undefined
//   return { categoryId, timerSeconds, rounds };
// Tests: server/src/validate.test.ts (the "cleanSettings" ones).
export function cleanSettings(raw: unknown): Settings | null {
  throw new Error("TODO (Leona) 1: cleanSettings");
}
