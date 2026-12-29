import type { AccessoryId, AvatarId } from "@card-guess/shared";
import { Face } from "./Avatar";

// A whole character, for celebrating: the usual head on a little body. The
// parts that move have class names, and the dance itself is in index.css.
const LINE = { stroke: "#2b3766", strokeWidth: 3 };
const FUR: Record<AvatarId, { body: string; tummy: string }> = {
  cat: { body: "#7f93c4", tummy: "#fff" },
  bunny: { body: "#fff", tummy: "#fde8ee" },
  bear: { body: "#c99c7a", tummy: "#f6e2d2" },
  chick: { body: "#ffe796", tummy: "#fff6d2" },
  puppy: { body: "#fbeedb", tummy: "#fff" },
  fox: { body: "#f2a26b", tummy: "#fff" },
  mouse: { body: "#cdbbe6", tummy: "#efe6fb" },
  blueberry: { body: "#8aa8e6", tummy: "#c3d3f6" },
};

export function Dancer({
  id,
  accessory,
  move = 1,
}: {
  id: AvatarId;
  accessory: AccessoryId;
  move?: number; // which dance: 1 jumps, 2 sways, 3 bops
}) {
  const { body, tummy } = FUR[id];
  return (
    <svg className={`dancer move-${move}`} viewBox="0 0 100 146" aria-hidden="true">
      <ellipse cx="37" cy="137" rx="11" ry="6.5" fill={body} {...LINE} />
      <ellipse cx="63" cy="137" rx="11" ry="6.5" fill={body} {...LINE} />
      <g className="dance-body">
        <ellipse className="arm left" cx="19" cy="99" rx="14" ry="7" fill={body} {...LINE} transform="rotate(30 19 99)" />
        <ellipse className="arm right" cx="81" cy="99" rx="14" ry="7" fill={body} {...LINE} transform="rotate(-30 81 99)" />
        <ellipse cx="50" cy="110" rx="25" ry="26" fill={body} {...LINE} />
        <ellipse cx="50" cy="115" rx="15" ry="16" fill={tummy} />
        <g className="dance-head">
          <Face id={id} mood="yay" accessory={accessory} />
        </g>
      </g>
    </svg>
  );
}
