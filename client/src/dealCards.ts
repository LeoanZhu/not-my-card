// The start of a round: every card slides out from the middle of the table to
// its place. The page is already laid out with the cards where they belong, so
// this measures how far each one is from the deck and plays that distance
// backwards. Returns a function that stops it.
const SLIDE_MS = 480;

export function dealCards(game: HTMLElement): () => void {
  // index.css turns off CSS animations for these people; this one is JavaScript
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const deck = game.querySelector(".deck");
  if (!deck) return () => {};
  const from = middle(deck);

  const slide = (card: Element, delay: number) => {
    const to = middle(card);
    // on big screens the seats are zoomed in CSS, which would stretch the distance
    const zoom = card.currentCSSZoom ?? 1;
    const x = (from.x - to.x) / zoom;
    const y = (from.y - to.y) / zoom;
    return card.animate(
      [
        { transform: `translate(${x}px, ${y}px) rotate(-25deg) scale(0.6)`, opacity: 0 },
        { opacity: 1, offset: 0.12 },
        { transform: "none", opacity: 1 },
      ],
      { duration: SLIDE_MS, delay, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)", fill: "backwards" },
    );
  };

  // one to each player, then yours, then your board
  const secrets = [...game.querySelectorAll(".seat .tile, .my-card .tile")];
  const board = [...game.querySelectorAll(".flip-card")];
  const slides = [
    ...secrets.map((card, i) => slide(card, i * 110)),
    ...board.map((card, i) => slide(card, secrets.length * 110 + i * 32)),
  ];
  return () => slides.forEach((s) => s.cancel());
}

function middle(el: Element) {
  const box = el.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}
