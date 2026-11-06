#!/usr/bin/env sh
# Fills a local development database with a demo user and a handful of notes.
set -eu

psql "$DATABASE_URL" <<'SQL'
INSERT INTO users (email, password_hash) VALUES ('demo@notes-hub.local', 'not-a-real-hash')
  ON CONFLICT (email) DO NOTHING;
INSERT INTO notes (owner_id, title, slug, content)
SELECT id, 'Welcome', 'welcome', 'This is a sample note.' FROM users WHERE email = 'demo@notes-hub.local';
INSERT INTO notes (owner_id, title, slug, content)
SELECT id, 'Shopping list', 'shopping-list', '- milk\n- bread' FROM users WHERE email = 'demo@notes-hub.local';
SQL

echo "seeded demo data"
