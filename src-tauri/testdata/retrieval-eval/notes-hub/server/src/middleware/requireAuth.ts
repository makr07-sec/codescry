import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";

declare module "express-serve-static-core" {
  interface Request {
    userId?: string;
  }
}

// Expects "Authorization: Bearer <token>" and rejects anything it cannot verify.
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? "";
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "sign in first" });
  }
  try {
    const claims = jwt.verify(token, config.jwtSecret) as { sub: string };
    req.userId = claims.sub;
    next();
  } catch {
    res.status(401).json({ error: "session expired" });
  }
}
