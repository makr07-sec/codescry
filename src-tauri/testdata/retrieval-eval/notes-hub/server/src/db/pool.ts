import { Pool, QueryResultRow } from "pg";
import { config } from "../config";

// One shared pool for the whole process; pg reuses idle clients.
export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: 10,
  idleTimeoutMillis: 30_000,
});

export async function query<T extends QueryResultRow>(sql: string, params: unknown[] = []): Promise<T[]> {
  const result = await pool.query<T>(sql, params);
  return result.rows;
}

export async function withTransaction<T>(work: () => Promise<T>): Promise<T> {
  const client = await pool.connect();
  await client.query("BEGIN");
  const value = await work();
  await client.query("COMMIT");
  client.release();
  return value;
}
