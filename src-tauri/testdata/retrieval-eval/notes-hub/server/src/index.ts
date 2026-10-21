import express from "express";
import { config } from "./config";
import { notesRouter } from "./routes/notes";
import { authRouter } from "./routes/auth";
import { billingRouter } from "./routes/billing";
import { rateLimit } from "./middleware/rateLimit";
import { runMigrations } from "./db/migrations";

export async function startServer() {
  await runMigrations();

  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.use(rateLimit({ perMinute: 120 }));

  app.get("/health", (_req, res) => res.json({ ok: true }));
  app.use("/api/auth", authRouter);
  app.use("/api/notes", notesRouter);
  app.use("/api/billing", billingRouter);

  app.listen(config.port, () => {
    console.log(`notes-hub api listening on :${config.port}`);
  });
}

startServer();
