import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcrypt";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { app } from "../src/app.js";
import { prisma } from "../src/db.js";

const suffix = `limit-${Date.now()}`;
const email = `limit-${suffix}@test.local`;
const password = "test-password-123";
let server: Server;
let baseUrl: string;

function login(pw: string) {
  return fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: pw }),
  });
}

beforeAll(async () => {
  const company = await prisma.company.create({
    data: { name: "Limit Test", slug: `${suffix}-co` },
  });
  await prisma.user.create({
    data: {
      companyId: company.id,
      name: "Limit",
      email,
      passwordHash: await bcrypt.hash(password, 12),
      role: "CASHIER",
    },
  });
  server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  baseUrl = `http://localhost:${port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await prisma.$disconnect();
});

describe("login attempt limit", () => {
  it("blocks after 5 wrong passwords, even with the right one", async () => {
    for (let i = 0; i < 5; i++) {
      const res = await login("wrong");
      expect(res.status).toBe(401);
    }
    const blocked = await login(password);
    expect(blocked.status).toBe(429);
  });
});
