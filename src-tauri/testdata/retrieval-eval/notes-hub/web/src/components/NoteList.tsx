import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";

interface NoteSummary {
  id: string;
  title: string;
  updated_at: string;
}

export function NoteList() {
  const [notes, setNotes] = useState<NoteSummary[]>([]);

  useEffect(() => {
    api.get<NoteSummary[]>("/notes").then(setNotes);
  }, []);

  if (notes.length === 0) {
    return <p className="empty">No notes yet. Create your first one.</p>;
  }
  return (
    <ul className="note-list">
      {notes.map((n) => (
        <li key={n.id}>
          <Link to={`/notes/${n.id}`}>{n.title}</Link>
          <time dateTime={n.updated_at}>{new Date(n.updated_at).toLocaleDateString()}</time>
        </li>
      ))}
    </ul>
  );
}
