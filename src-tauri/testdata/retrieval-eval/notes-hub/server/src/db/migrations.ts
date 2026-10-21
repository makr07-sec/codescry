import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { query } from "./pool";

const MIGRATIONS_DIR = join(__dirname, "..", "..", "migrations");

// Applies every *.sql file in order, once. Applied names are kept in
// schema_migrations so a restart does not re-run them.
export async function runMigrations(): Promise<void> {
  await query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)");
  const applied = new Set((await query<{ name: string }>("SELECT name FROM schema_migrations")).map((r) => r.name));
  const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = readFileSync(join(MIGRATIONS_DIR, file), "utf8");
    await query(sql);
    await query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
    console.log(`applied migration ${file}`);
  }
}
