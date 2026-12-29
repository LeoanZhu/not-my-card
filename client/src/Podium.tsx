import type { CSSProperties } from "react";
import type { PublicPlayer } from "@card-guess/shared";
import { Dancer } from "./Dancer";
import { rankOf } from "./rank";

// The top three, dancing. Players who tied share a step, so with two winners
// there's a wide first step and no second one. Left to right it's 2, 1, 3,
// like a real podium.
//
// Hidden from screen readers: the ranking next to it says the same thing.
export function Podium({ players }: { players: PublicPlayer[] }) {
  const steps = [2, 1, 3]
    .map((rank) => ({ rank, who: players.filter((p) => rankOf(p, players) === rank) }))
    .filter((step) => step.who.length > 0);

  return (
    <div className="podium" aria-hidden="true">
      {steps.map(({ rank, who }) => (
        <div key={rank} className={`step step-${rank}`} style={{ "--share": who.length } as CSSProperties}>
          <div className="step-dancers">
            {who.map((p) => (
              <div key={p.id} className="step-player">
                <Dancer id={p.avatar} accessory={p.accessory} move={rank} />
                <span className="step-name">{p.name}</span>
              </div>
            ))}
          </div>
          <div className="step-block">{rank}</div>
        </div>
      ))}
    </div>
  );
}
