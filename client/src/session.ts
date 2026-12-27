// M7: remembers which seat is yours, so a refresh can take it back.
//
// sessionStorage and not localStorage: it survives a refresh but belongs to one
// tab. With localStorage, two tabs in the same browser would share one seat and
// keep taking it from each other. The cost: closing the tab gives up your seat.
const KEY = "card-guess-session";

export interface Session {
  code: string;
  token: string;
}

export function saveSession(session: Session) {
  sessionStorage.setItem(KEY, JSON.stringify(session));
}

export function clearSession() {
  sessionStorage.removeItem(KEY);
}

export function loadSession(): Session | null {
  try {
    // JSON.parse("null") is null, which is what we want when nothing is saved
    return JSON.parse(sessionStorage.getItem(KEY) ?? "null");
  } catch {
    return null; // someone edited it by hand: treat it as not saved
  }
}
