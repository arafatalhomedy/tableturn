import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { app } from "../src/app.js";
import { prisma } from "../src/db.js";

let server: Server;
let baseUrl: string;

beforeAll(() => {
  server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  baseUrl = `http://localhost:${port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await prisma.$disconnect();
});

describe("api health", () => {
  it("returns 200 when the database answers", async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.database).toBe("ok");
  });

  it("keeps the simple /health route working for the task", async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect(res.status).toBe(200);
  });
});
