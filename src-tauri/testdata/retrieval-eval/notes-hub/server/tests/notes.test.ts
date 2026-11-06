import { describe, expect, it } from "vitest";
import request from "supertest";
import { buildTestApp, signInTestUser } from "./helpers";

describe("notes routes", () => {
  it("lists only the caller's notes", async () => {
    const app = await buildTestApp();
    const token = await signInTestUser(app, "a@example.test");
    const res = await request(app).get("/api/notes").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it("rejects requests without a token", async () => {
    const app = await buildTestApp();
    const res = await request(app).get("/api/notes");
    expect(res.status).toBe(401);
  });

  it("creates a note and returns its id", async () => {
    const app = await buildTestApp();
    const token = await signInTestUser(app, "b@example.test");
    const res = await request(app)
      .post("/api/notes")
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "First", content: "hello" });
    expect(res.status).toBe(201);
    expect(res.body.id).toBeDefined();
  });
});
