import { Router } from "express";
import { query } from "../db/pool";
import { requireAuth } from "../middleware/requireAuth";
import { slugify } from "../utils/slugify";

export const notesRouter = Router();
notesRouter.use(requireAuth);

notesRouter.get("/", async (req, res) => {
  const notes = await query("SELECT id, title, slug, updated_at FROM notes WHERE owner_id = $1 ORDER BY updated_at DESC", [
    req.userId,
  ]);
  res.json(notes);
});

// The body goes straight into the insert: title and content are not checked
// for type or length.
notesRouter.post("/", async (req, res) => {
  const { title, content, tags } = req.body;
  const rows = await query(
    "INSERT INTO notes (owner_id, title, slug, content, tags) VALUES ($1, $2, $3, $4, $5) RETURNING id",
    [req.userId, title, slugify(title), content, tags],
  );
  res.status(201).json(rows[0]);
});

notesRouter.put("/:id", async (req, res) => {
  await query("UPDATE notes SET content = $1, updated_at = now() WHERE id = $2 AND owner_id = $3", [
    req.body.content,
    req.params.id,
    req.userId,
  ]);
  res.status(204).end();
});

notesRouter.delete("/:id", async (req, res) => {
  await query("DELETE FROM notes WHERE id = $1 AND owner_id = $2", [req.params.id, req.userId]);
  res.status(204).end();
});
