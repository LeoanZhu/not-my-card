import { useEffect, useRef, useState, type FormEvent } from "react";
import { MAX_CHAT_LENGTH, type ActionResult, type ChatMessage } from "@card-guess/shared";
import { socket } from "./socket";

// M6: a chat panel that floats in the corner, so it's in reach without
// scrolling past the board.
//
// Messages are shown with {m.text}. React puts that on the page as plain text,
// so a message like <img onerror=...> shows up as those characters and never
// runs. (dangerouslySetInnerHTML would break that. Don't use it here.)
export function Chat({ messages, youId }: { messages: ChatMessage[]; youId: string }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const lastId = messages.at(-1)?.id ?? 0;
  // the newest message you'd seen when the panel was last closed
  const [seenId, setSeenId] = useState(lastId);
  const unread = messages.filter((m) => m.id > seenId).length;
  const list = useRef<HTMLUListElement>(null);

  // keep the newest message in view
  useEffect(() => {
    if (open && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [open, lastId]);

  const close = () => {
    setSeenId(lastId);
    setOpen(false);
  };

  const send = (e: FormEvent) => {
    e.preventDefault(); // a form normally reloads the page
    const text = draft;
    socket.emit("chat:send", { text }, (res: ActionResult) => {
      setError(res.ok ? "" : res.error);
      // clear the box only if it was sent and you haven't typed more since
      if (res.ok) setDraft((now) => (now === text ? "" : now));
    });
  };

  if (!open) {
    return (
      <button className="chat-open" onClick={() => setOpen(true)}>
        <span aria-hidden="true">💬</span> Chat
        {unread > 0 && (
          <span className="chat-unread" aria-label={`${unread} unread`}>
            {unread}
          </span>
        )}
      </button>
    );
  }

  return (
    <section className="chat" aria-label="Chat">
      <header>
        <strong>Chat</strong>
        <button className="secondary" onClick={close}>
          Close
        </button>
      </header>
      <ul ref={list} aria-live="polite">
        {messages.length === 0 && <li className="label">No messages yet.</li>}
        {messages.map((m) => (
          <li key={m.id} className={m.playerId === youId ? "mine" : ""}>
            <span className="chat-name">{m.name}</span>
            <span className="chat-text">{m.text}</span>
          </li>
        ))}
      </ul>
      {error && <p className="error">{error}</p>}
      <form onSubmit={send}>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={MAX_CHAT_LENGTH}
          placeholder="Message"
          aria-label="Message"
          autoFocus
        />
        <button disabled={draft.trim() === ""}>Send</button>
      </form>
    </section>
  );
}
