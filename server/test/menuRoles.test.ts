import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcrypt";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { app } from "../src/app.js";
import { prisma } from "../src/db.js";
import { STAFF_ROLES } from "../src/rbac.js";

const suffix = `menu-${Date.now()}`;
const password = "test-password-123";
const tokens: Record<string, string> = {};
let server: Server;
let baseUrl: string;
let outletId: string;

beforeAll(async () => {
  const company = await prisma.company.create({
    data: { name: "Menu Test", slug: `${suffix}-co` },
  });
  const outlet = await prisma.outlet.create({
    data: { companyId: company.id, code: "KP", name: "Koregaon Park" },
  });
  outletId = outlet.id;
  const hash = await bcrypt.hash(password, 12);

  for (const role of STAFF_ROLES) {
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

  for (const role of STAFF_ROLES) {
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

describe("menu route, staff roles (design Section 6.1)", () => {
  it.each(STAFF_ROLES)("lets %s read the menu for its outlet", async (role) => {
    const res = await fetch(`${baseUrl}/api/v1/outlets/${outletId}/menu`, {
      headers: { Authorization: `Bearer ${tokens[role]}` },
    });
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.outletId).toBe(outletId);
  });

  it("returns 401 with no token", async () => {
    const res = await fetch(`${baseUrl}/api/v1/outlets/${outletId}/menu`);
    expect(res.status).toBe(401);
  });
});
