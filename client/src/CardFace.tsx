import { Fragment, useContext, useState } from "react";
import { cardImageUrl } from "@card-guess/shared";
import { CardArtContext } from "./cardArt";
import { nameClass } from "./nameClass";

// Wikipedia's photos are JPEGs. Its other kinds are mostly logos and drawings,
// which need to be seen whole instead of cropped to a square.
// The same goes for the PNGs in our own photo packs (fast food).
const LOGO = /^(https:|\/cards\/photos\/).*\.(svg|png|gif)\b/i;

// The front of a card: a picture with the name under it. Built-in cards have
// a drawing. AI-made ones have a photo, or an emoji if there's no photo or it
// doesn't load. With no picture at all, it's just the name.
export function CardFace({ item }: { item: string }) {
  const art = useContext(CardArtContext);
  const mine = art?.find((a) => a.item === item);
  const src = art ? mine?.photo?.url : cardImageUrl(item);

  // remembers WHICH picture failed, so a new one gets its own try
  const [broken, setBroken] = useState<string | null>(null);

  if (src && src !== broken) {
    return (
      <>
        {/* no-referrer: the photo's website isn't told which page asked */}
        <img
          className={!art ? undefined : LOGO.test(src) ? "photo logo" : "photo"}
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setBroken(src)}
        />
        <Name item={item} />
      </>
    );
  }
  if (mine?.emoji) {
    return (
      <>
        <span className="card-emoji" aria-hidden="true">
          {mine.emoji}
        </span>
        <Name item={item} />
      </>
    );
  }
  return <span className={nameClass(item)}>{item}</span>;
}

// Long one-word names that read fine on two lines: Hearts2/Hearts, BABY/MONSTER
const BREAKS = /(?<=[a-z]\d)(?=[A-Z])|(?<=^BABY)(?=MONSTER$)/;

function Name({ item }: { item: string }) {
  const parts = item.split(BREAKS);
  // "wide": a word that can't wrap, like Heimerdinger, needs even smaller text.
  // Capitals take about a third more room
  const wide = parts
    .flatMap((part) => part.split(/[\s-]+/))
    .some((word) => word.length + (word.match(/[A-Z]/g)?.length ?? 0) / 3 > 9.5);
  return (
    <span className={`tile-name${item.length > 13 ? " long" : ""}${wide ? " wide" : ""}`}>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 && <wbr />}
          {part}
        </Fragment>
      ))}
    </span>
  );
}
