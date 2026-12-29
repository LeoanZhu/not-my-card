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
  ACCESSORIES,
  AVATARS,
  MAX_CHAT_LENGTH,
  MAX_TOPIC_LENGTH,
  ROUND_OPTIONS,
  TIMER_OPTIONS,
  pickedCategory,
  type AccessoryId,
  type AvatarId,
  type Category,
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

//setting check
//raw: unknown means whatever the browser sent, validate the info 
export function cleanSettings(raw: unknown, custom: Category | null = null): Settings | null {
  //checks the shape of the data the browser sent 
  if (raw === null || typeof raw !== "object") return null;
  //destructuring, pulls these fields out of raw into 3 variabels
  //if a field is missing, the variabele is undefined
  const { categoryId, timerSeconds, rounds } = raw as Record<string, unknown>;
  //check the timer the host pick, check if its a number
  //or check if the selection is from the preset
  if (timerSeconds !== null) {
    if (typeof timerSeconds !== "number") return null;
    if (!TIMER_OPTIONS.includes(timerSeconds)) return null;
  }
  //check the category id the host picks, check if it is a string
  //and check if the category id exist.
  if (categoryId !== null) {
    if (typeof categoryId !== "string" || !pickedCategory(categoryId, custom)) return null;
  }
  //check if rounds is a number and if it is chosen from preset
  if (typeof rounds !== "number" || !ROUND_OPTIONS.includes(rounds)) return null;
  //everything passed, a new object is built from these fields
  return { categoryId, timerSeconds, rounds };
}

// M6: returns the message on one line with outer spaces removed, or null if it
// isn't a string, is empty, or is too long. It doesn't strip HTML: the text is
// shown as plain text, so "<b>hi</b>" is just those characters.
export function cleanChat(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const text = raw.replace(/\s+/g, " ").trim();
  if (text.length === 0 || text.length > MAX_CHAT_LENGTH) return null;
  return text;
}

// M8: the topic for an AI category, on one line, or null if it's not usable.
export function cleanTopic(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const topic = raw.replace(/\s+/g, " ").trim();
  if (topic.length === 0 || topic.length > MAX_TOPIC_LENGTH) return null;
  return topic;
}

// The character a player picked. It's only decoration, so an unknown one
// falls back to the first instead of refusing to let them in.
export function cleanAvatar(raw: unknown): AvatarId {
  return AVATARS.find((a) => a === raw) ?? AVATARS[0];
}

// Same idea for what it's wearing: anything unknown means nothing.
export function cleanAccessory(raw: unknown): AccessoryId {
  return ACCESSORIES.find((a) => a === raw) ?? "none";
}
