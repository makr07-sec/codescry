import { query } from "../db/pool";

export interface SearchHit {
  id: string;
  title: string;
  snippet: string;
  rank: number;
}

// Postgres full-text search: notes.search_vector is a generated tsvector over
// title (weight A) and content (weight B).
export async function searchNotes(ownerId: string, text: string, limit = 20): Promise<SearchHit[]> {
  return query<SearchHit>(
    `SELECT id, title,
            ts_headline('english', content, plainto_tsquery('english', $2)) AS snippet,
            ts_rank(search_vector, plainto_tsquery('english', $2)) AS rank
       FROM notes
      WHERE owner_id = $1 AND search_vector @@ plainto_tsquery('english', $2)
      ORDER BY rank DESC
      LIMIT $3`,
    [ownerId, text, limit],
  );
}
