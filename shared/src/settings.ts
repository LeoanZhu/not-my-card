// Game settings. The host can only pick from these presets, never type a
// number, so "is this setting valid?" is always "is it one of the options?".
// They live in shared/ so the slider in the browser and the check on the
// server read the SAME list and can't drift apart.

// Turn timer in seconds. 0 means "off" (no time limit).
export const TIMER_OPTIONS = [0, 50, 100, 150, 200, 250];

// How many rounds a game lasts. After the last round: leaderboard.
export const ROUND_OPTIONS = [1, 3, 5];

// Scoring (M5). Leona's rule, 2026-12-17: first place always gets
// 15, the LAST player to guess gets 0, and the places between are evenly
// spaced. 2 players: 15, 0. 4 players: 15, 10, 5, 0. 6: 15, 12, 9, 6, 3, 0.
// Uneven splits round up. 7: 15, 13, 10, 8, 5, 3, 0.
export const FIRST_PLACE_POINTS = 15;
export const WRONG_GUESS_PENALTY = 3; // confirmed 2026-12-24; scores can go below zero

export interface Settings {
  categoryId: string | null; // null = host hasn't picked one yet
  timerSeconds: number | null; // null = not picked yet, 0 = off
  rounds: number;
}

// What a new room starts with. The host must still pick a category and a
// timer before Start works.
export const DEFAULT_SETTINGS: Settings = {
  categoryId: null,
  timerSeconds: null,
  rounds: 3,
};
