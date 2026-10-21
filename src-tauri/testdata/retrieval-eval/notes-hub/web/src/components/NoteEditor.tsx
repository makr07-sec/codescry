import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../api/client";

const SAVE_DELAY_MS = 800;

// Markdown textarea that writes back to the API a moment after the last
// keystroke, so typing never waits on the network.
export function NoteEditor() {
  const { id } = useParams();
  const [content, setContent] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    api.get<{ content: string }>(`/notes/${id}`).then((note) => setContent(note.content));
  }, [id]);

  function onChange(next: string) {
    setContent(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      setStatus("saving");
      await api.put(`/notes/${id}`, { content: next });
      setStatus("saved");
    }, SAVE_DELAY_MS);
  }

  return (
    <main className="editor">
      <textarea value={content} onChange={(e) => onChange(e.target.value)} />
      <p className="save-status">{status === "saving" ? "Saving…" : status === "saved" ? "Saved" : ""}</p>
    </main>
  );
}
