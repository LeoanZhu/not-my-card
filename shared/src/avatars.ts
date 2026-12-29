// The characters players can choose from. The drawings are in the client
// (Avatar.tsx); the server only needs the ids, to check what a browser sends.
export const AVATARS = ["cat", "bunny", "bear", "chick", "puppy", "fox", "mouse", "blueberry"] as const;
export type AvatarId = (typeof AVATARS)[number];

// Something for the character to wear. "none" is a choice like any other, so
// the code never has to deal with a missing one.
export const ACCESSORIES = ["none", "bow", "flowers", "beret", "glasses", "party hat", "headphones", "bow tie"] as const;
export type AccessoryId = (typeof ACCESSORIES)[number];
