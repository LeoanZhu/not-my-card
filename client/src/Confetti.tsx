import type { CSSProperties } from "react";

// A short burst of confetti for the final leaderboard. CSS does the moving.
// Each piece's place comes from its number, not Math.random(), so redrawing
// the page doesn't make them jump.
const COLOURS = ["#f9b4c6", "#7f9fd6", "#ffe08a", "#9ccf9f", "#d9c2f0"];
const PIECES = Array.from({ length: 36 }, (_, i) => i);

export function Confetti() {
  return (
    <div className="confetti" aria-hidden="true">
      {PIECES.map((i) => (
        <span
          key={i}
          style={
            {
              left: `${(i * 37) % 100}%`,
              background: COLOURS[i % COLOURS.length],
              animationDelay: `${(i % 9) * 0.15}s`,
              animationDuration: `${2.4 + (i % 5) * 0.35}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
