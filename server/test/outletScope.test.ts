import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcrypt";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { app } from "../src/app.js";
import { prisma } from "../src/db.js";
import { STAFF_ROLES } from "../src/rbac.js";

const suffix = `scope-${Date.now()}`;
const password = "test-password-123";
const tokens: Record<string, string> = {};
let server: Server;
let baseUrl: string;
let baner: string;
let koregaonPark: string;

const SINGLE_CAFE = ["CAFE_MANAGER", "CASHIER", "BARISTA", "KITCHEN"] as const;
const ALL_CAFES = ["ADMIN", "HEAD_BARISTA", "VIEWER"] as const;

beforeAll(async () => {
  const company = await prisma.company.create({
    data: { name: "Scope Test", slug: `${suffix}-co` },
  });
  baner = (
    await prisma.outlet.create({
      data: { companyId: company.id, code: "BAN", name: "Baner" },
    })
  ).id;
  koregaonPark = (
    await prisma.outlet.create({
      data: { companyId: company.id, code: "KP", name: "Koregaon Park" },
    })
  ).id;

  const hash = await bcrypt.hash(password, 12);
  for (const role of STAFF_ROLES) {
    await prisma.user.create({
      data: {
        companyId: company.id,
        outletId: baner,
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

describe("cafe scope (design Section 2.2, decision D46)", () => {
  it.each(SINGLE_CAFE)("lets a Baner %s open the Baner menu", async (role) => {
    const res = await fetch(`${baseUrl}/api/v1/outlets/${baner}/menu`, {
      headers: { Authorization: `Bearer ${tokens[role]}` },
    });
    expect(res.status).toBe(200);
  });

  it.each(SINGLE_CAFE)(
    "gives a Baner %s 404 for Koregaon Park",
    async (role) => {
      const res = await fetch(
        `${baseUrl}/api/v1/outlets/${koregaonPark}/menu`,
        {
          headers: { Authorization: `Bearer ${tokens[role]}` },
        },
      );
      expect(res.status).toBe(404);
    },
  );

  it.each(ALL_CAFES)(
    "lets %s open any cafe, including Koregaon Park",
    async (role) => {
      const res = await fetch(
        `${baseUrl}/api/v1/outlets/${koregaonPark}/menu`,
        {
          headers: { Authorization: `Bearer ${tokens[role]}` },
        },
      );
      expect(res.status).toBe(200);
    },
  );
});
