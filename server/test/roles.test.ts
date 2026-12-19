import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcrypt";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { app } from "../src/app.js";
import { prisma } from "../src/db.js";

const suffix = `roles-${Date.now()}`;
const password = "test-password-123";
const allRoles = [
  "ADMIN",
  "HEAD_BARISTA",
  "CAFE_MANAGER",
  "CASHIER",
  "BARISTA",
  "KITCHEN",
  "VIEWER",
] as const;
const allowed = ["ADMIN", "CAFE_MANAGER", "VIEWER"];
const denied = allRoles.filter((r) => !allowed.includes(r));

const tokens: Record<string, string> = {};
let server: Server;
let baseUrl: string;

beforeAll(async () => {
  const hash = await bcrypt.hash(password, 12);
  const company = await prisma.company.create({
    data: { name: "Roles Test", slug: `${suffix}-co` },
  });
  const outlet = await prisma.outlet.create({
    data: { companyId: company.id, code: "KP", name: "Koregaon Park" },
  });

  for (const role of allRoles) {
    await prisma.user.create({
      data: {
        companyId: company.id,
        outletId: outlet.id,
        name: role,
        email: `${role.toLowerCase()}-${suffix}@test.local`,
        passwordHash: hash,
        role,
      },
    });
  }

  server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  baseUrl = `http://localhost:${port}`;

  for (const role of allRoles) {
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: `${role.toLowerCase()}-${suffix}@test.local`,
        password,
      }),
    });
    tokens[role] = (await res.json()).token;
  }
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await prisma.$disconnect();
});

describe("staff roles", () => {
  it("stores all seven roles", async () => {
    const users = await prisma.user.findMany({
      where: { email: { endsWith: `-${suffix}@test.local` } },
    });
    expect(new Set(users.map((u) => u.role)).size).toBe(7);
  });

  it.each(allowed)("lets %s read the day report", async (role) => {
    const res = await fetch(`${baseUrl}/api/v1/reports/day`, {
      headers: { Authorization: `Bearer ${tokens[role]}` },
    });
    expect(res.status).toBe(200);
  });

  it.each(denied)("blocks %s from the day report with 403", async (role) => {
    const res = await fetch(`${baseUrl}/api/v1/reports/day`, {
      headers: { Authorization: `Bearer ${tokens[role]}` },
    });
    expect(res.status).toBe(403);
  });

  it("returns 401 with no token", async () => {
    const res = await fetch(`${baseUrl}/api/v1/reports/day`);
    expect(res.status).toBe(401);
  });
});
