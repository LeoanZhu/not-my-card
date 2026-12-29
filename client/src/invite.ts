// M10: invite links look like https://the-game.example/?room=ABCD

export function inviteLink(code: string): string {
  return `${window.location.origin}/?room=${code}`;
}

// The room code from an invite link, or "" if this isn't one.
export function invitedCode(): string {
  const code = new URLSearchParams(window.location.search).get("room") ?? "";
  return code.trim().toUpperCase().slice(0, 4);
}

// Once you're in, tidy the address so a later refresh or bookmark doesn't
// point at an old room.
export function clearInvite() {
  if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
}
