import { useRef } from "react";
import type { Category } from "@card-guess/shared";

// Free photos can be used if you say who made them, so this lists everyone.
// <dialog> gives us the dimmed page, the Escape key and keyboard focus.
export function PhotoCredits({ category }: { category: Category }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const withPhoto = (category.art ?? []).filter((a) => a.photo !== null);
  if (withPhoto.length === 0) return null;

  return (
    <>
      <button className="secondary small" onClick={() => dialog.current?.showModal()}>
        Photo credits
      </button>
      <dialog ref={dialog} className="credits" aria-label="Photo credits">
        <h2>Photo credits</h2>
        <p className="hint">
          {category.artCredit ?? "From Wikimedia Commons and Wikipedia, resized to fit the cards."}
        </p>
        <ul>
          {!category.artCredit &&
            withPhoto.map(({ item, photo }) => (
              <li key={item}>
                <a href={photo!.page} target="_blank" rel="noreferrer">
                  {item}
                </a>
                : {photo!.credit}
              </li>
            ))}
        </ul>
        <button onClick={() => dialog.current?.close()}>Close</button>
      </dialog>
    </>
  );
}
