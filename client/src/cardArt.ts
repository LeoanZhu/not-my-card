import { createContext } from "react";
import type { CardArt } from "@card-guess/shared";

// The photos of the room's category, or null if it uses the built-in drawings.
// A context, so every card can read it without each screen passing it along.
export const CardArtContext = createContext<CardArt[] | null>(null);
