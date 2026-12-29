import type { ReactNode } from "react";
import type { AccessoryId, AvatarId } from "@card-guess/shared";

// The characters, drawn as SVG so they're sharp at any size and need no image
// files. They all share one face; only the head, ears and extras differ.
// Decorative: the player's name is always next to them.
const LINE = { stroke: "#2b3766", strokeWidth: 3, strokeLinejoin: "round", strokeLinecap: "round" } as const;
const PINK = "#f8bccb";

const head = (fill: string) => <ellipse cx="50" cy="60" rx="37" ry="33" fill={fill} {...LINE} />;
const muzzle = (fill: string) => <ellipse cx="50" cy="73" rx="15" ry="11" fill={fill} />;
const pointyEars = (fill: string, inner: string) => (
  <>
    <path d="M17 48 L18 14 L44 30Z M83 48 L82 14 L56 30Z" fill={fill} {...LINE} />
    <path d="M23 36 L24 24 L34 31Z M77 36 L76 24 L66 31Z" fill={inner} />
  </>
);
const roundEars = (fill: string, inner: string, r: number) => (
  <>
    <circle cx="22" cy="31" r={r} fill={fill} {...LINE} />
    <circle cx="78" cy="31" r={r} fill={fill} {...LINE} />
    <circle cx="22" cy="31" r={r * 0.55} fill={inner} />
    <circle cx="78" cy="31" r={r * 0.55} fill={inner} />
  </>
);

const HEADS: Record<AvatarId, ReactNode> = {
  cat: (
    <>
      {pointyEars("#7f93c4", PINK)}
      {head("#7f93c4")}
      {muzzle("#fff")}
      <path d="M43 29 V38 M50 28 V40 M57 29 V38" fill="none" {...LINE} />
    </>
  ),
  bunny: (
    <>
      <ellipse cx="35" cy="25" rx="10" ry="23" fill="#fff" {...LINE} transform="rotate(-8 35 25)" />
      <ellipse cx="65" cy="25" rx="10" ry="23" fill="#fff" {...LINE} transform="rotate(8 65 25)" />
      <ellipse cx="35" cy="25" rx="4" ry="15" fill={PINK} transform="rotate(-8 35 25)" />
      <ellipse cx="65" cy="25" rx="4" ry="15" fill={PINK} transform="rotate(8 65 25)" />
      {head("#fff")}
    </>
  ),
  bear: (
    <>
      {roundEars("#c99c7a", "#efd3bd", 13)}
      {head("#c99c7a")}
      {muzzle("#f6e2d2")}
    </>
  ),
  chick: (
    <>
      <path d="M50 29 Q40 10 46 9 Q50 14 51 22 Q56 10 60 14 Q60 22 50 29Z" fill="#ffd766" {...LINE} />
      {head("#ffe796")}
    </>
  ),
  puppy: (
    <>
      {head("#fbeedb")}
      <path d="M26 31 Q4 32 8 62 Q18 74 25 56Z M74 31 Q96 32 92 62 Q82 74 75 56Z" fill="#a9805f" {...LINE} />
      {muzzle("#fff")}
    </>
  ),
  fox: (
    <>
      {pointyEars("#f2a26b", "#fff")}
      {head("#f2a26b")}
      <path d="M15 66 Q34 62 50 74 Q66 62 85 66 Q78 91 50 91.5 Q22 91 15 66Z" fill="#fff" />
      <ellipse cx="50" cy="60" rx="37" ry="33" fill="none" {...LINE} />
    </>
  ),
  mouse: (
    <>
      {roundEars("#cdbbe6", PINK, 18)}
      {head("#cdbbe6")}
    </>
  ),
  blueberry: (
    <>
      <path d="M54 25 C60 8 78 8 84 14 C78 26 66 30 54 25Z" fill="#a5d6a8" {...LINE} />
      {head("#8aa8e6")}
      <path d="M50 20 L56 29 L67 27 L62 36 L50 39 L38 36 L33 27 L44 29Z" fill="#5d79b8" {...LINE} />
    </>
  ),
};

const flower = (x: number, y: number, fill: string) => (
  <g key={x}>
    {[0, 72, 144, 216, 288].map((turn) => (
      <circle key={turn} cx={x} cy={y - 5} r="4.2" fill={fill} stroke="#2b3766" strokeWidth="1.5" transform={`rotate(${turn} ${x} ${y})`} />
    ))}
    <circle cx={x} cy={y} r="3.4" fill="#ffd766" />
  </g>
);

// Drawn over the finished face. Every head is the same size and in the same
// place, so each one fits every character.
const WORN: Record<AccessoryId, ReactNode> = {
  none: null,
  bow: (
    <g transform="rotate(16 72 33)">
      <path d="M72 33 L55 22 Q51 33 55 44Z M72 33 L89 22 Q93 33 89 44Z" fill="#f08ca6" {...LINE} />
      <circle cx="72" cy="33" r="5.5" fill="#f8bccb" {...LINE} />
    </g>
  ),
  flowers: (
    <>
      <path d="M19 43 Q50 17 81 43" fill="none" stroke="#7fb58a" strokeWidth="5" strokeLinecap="round" />
      {flower(21, 41, "#fff")}
      {flower(35, 33, "#f8a9bd")}
      {flower(50, 30, "#fff")}
      {flower(65, 33, "#c9b3ee")}
      {flower(79, 41, "#fff")}
    </>
  ),
  beret: (
    <g transform="rotate(-10 50 28)">
      <path d="M50 12 Q51 6 55 4" fill="none" {...LINE} strokeWidth="4" />
      <path d="M17 32 Q14 12 50 11 Q88 12 85 31 Q78 39 50 38 Q24 39 17 32Z" fill="#d9587c" {...LINE} />
      <path d="M27 24 Q32 18 42 17" fill="none" stroke="#f5a3b8" strokeWidth="3.5" strokeLinecap="round" />
    </g>
  ),
  glasses: (
    <g {...LINE}>
      <circle cx="33" cy="58" r="12" fill="#fff" fillOpacity="0.35" />
      <circle cx="67" cy="58" r="12" fill="#fff" fillOpacity="0.35" />
      <path d="M45 56 Q50 52 55 56" fill="none" />
    </g>
  ),
  "party hat": (
    <>
      <path d="M31 33 L50 -6 L69 33 Q50 40 31 33Z" fill="#ffe08a" {...LINE} />
      <path d="M41 13 L62 19 M35 25 L67 30" stroke="#f08ca6" strokeWidth="4.5" />
      <circle cx="50" cy="-6" r="6" fill="#f8bccb" {...LINE} />
    </>
  ),
  headphones: (
    <>
      <path d="M12 58 Q10 21 50 21 Q90 21 88 58" fill="none" stroke="#2b3766" strokeWidth="10" strokeLinecap="round" />
      <path d="M12 58 Q10 21 50 21 Q90 21 88 58" fill="none" stroke="#b9a4e6" strokeWidth="5" strokeLinecap="round" />
      <rect x="4" y="49" width="15" height="25" rx="7" fill="#b9a4e6" {...LINE} />
      <rect x="81" y="49" width="15" height="25" rx="7" fill="#b9a4e6" {...LINE} />
    </>
  ),
  "bow tie": (
    <>
      <path d="M50 93 L33 84 Q30 93 33 102Z M50 93 L67 84 Q70 93 67 102Z" fill="#5d79b8" {...LINE} />
      <circle cx="50" cy="93" r="5" fill="#8aa8e6" {...LINE} />
    </>
  ),
};

type Mood = "happy" | "yay";

// Just the head, for use inside an <svg>. Dancer.tsx puts it on a body.
export function Face({ id, mood, accessory }: { id: AvatarId; mood: Mood; accessory: AccessoryId }) {
  return (
    <>
      {HEADS[id]}
      {mood === "yay" ? (
        <path d="M28 59 Q33 51 38 59 M62 59 Q67 51 72 59" fill="none" {...LINE} strokeWidth="4" />
      ) : (
        <g className="eyes">
          <circle cx="33" cy="58" r="4.5" fill="#2b3766" />
          <circle cx="67" cy="58" r="4.5" fill="#2b3766" />
          <circle cx="34.5" cy="56.5" r="1.5" fill="#fff" />
          <circle cx="68.5" cy="56.5" r="1.5" fill="#fff" />
        </g>
      )}
      <ellipse cx="25" cy="68" rx="5.5" ry="3.5" fill={PINK} />
      <ellipse cx="75" cy="68" rx="5.5" ry="3.5" fill={PINK} />
      {id === "chick" ? (
        <path d="M43 65 Q50 60 57 65 Q50 76 43 65Z" fill="#f7a14b" {...LINE} />
      ) : mood === "yay" ? (
        <path d="M42 69 Q50 84 58 69Z" fill="#d9587c" {...LINE} />
      ) : (
        <>
          <ellipse cx="50" cy="66" rx="3.5" ry="2.5" fill="#2b3766" />
          <path d="M43 71 Q46.5 76 50 71 Q53.5 76 57 71" fill="none" {...LINE} />
        </>
      )}
      {accessory !== "none" && <g data-accessory={accessory}>{WORN[accessory]}</g>}
    </>
  );
}

export function Avatar({
  id,
  accessory = "none",
  size = 48,
  mood = "happy",
}: {
  id: AvatarId;
  accessory?: AccessoryId;
  size?: number;
  mood?: Mood;
}) {
  return (
    <svg className="avatar" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <Face id={id} mood={mood} accessory={accessory} />
    </svg>
  );
}
