import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { query } from "../db/pool";
import { sendWelcomeEmail } from "../services/mailer";

export const authRouter = Router();

const BCRYPT_ROUNDS = 12;

authRouter.post("/signup", async (req, res) => {
  const { email, password } = req.body;
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const rows = await query<{ id: string }>(
    "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id",
    [email.toLowerCase(), passwordHash],
  );
  await sendWelcomeEmail(email);
  res.status(201).json({ token: issueToken(rows[0].id) });
});

authRouter.post("/login", async (req, res) => {
  const { email, password } = req.body;
  const users = await query<{ id: string; password_hash: string }>(
    "SELECT id, password_hash FROM users WHERE email = $1",
    [email.toLowerCase()],
  );
  const user = users[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: "wrong email or password" });
  }
  res.json({ token: issueToken(user.id) });
});

function issueToken(userId: string): string {
  return jwt.sign({ sub: userId }, config.jwtSecret, { expiresIn: "7d" });
}
