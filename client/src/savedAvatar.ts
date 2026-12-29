import { ACCESSORIES, AVATARS, type AccessoryId, type AvatarId } from "@card-guess/shared";

const AVATAR_KEY = "card-guess-avatar";
const ACCESSORY_KEY = "card-guess-accessory";

// The character you used last time, or a random one on your first visit.
export function startingAvatar(): AvatarId {
  const saved = localStorage.getItem(AVATAR_KEY);
  return AVATARS.find((a) => a === saved) ?? AVATARS[Math.floor(Math.random() * AVATARS.length)];
}

export function rememberAvatar(id: AvatarId) {
  localStorage.setItem(AVATAR_KEY, id);
}

export function startingAccessory(): AccessoryId {
  const saved = localStorage.getItem(ACCESSORY_KEY);
  return ACCESSORIES.find((a) => a === saved) ?? "none";
}

export function rememberAccessory(id: AccessoryId) {
  localStorage.setItem(ACCESSORY_KEY, id);
}
