import { describe, expect, it } from "vitest";
import {
  can,
  PERMISSIONS,
  STAFF_ROLES,
  type Permission,
  type Role,
} from "../src/rbac.js";

// D46: what each role may do, written per role from design Section 2.2 (and 6.1, 6.2).
// Everything not listed here must be refused.
const EXPECTED: Record<Role, Permission[]> = {
  ADMIN: [
    "menu:read",
    "admin:setup",
    "choices:manage",
    "menu:import",
    "order:create",
    "order:cancel-unstarted",
    "order:cancel-started",
    "order:status",
    "report:read",
  ],
  HEAD_BARISTA: [
    "menu:read",
    "order:status",
    "choices:manage",
    "soldout:set",
    "tickets:read",
    "ticket:ready",
  ],
  CAFE_MANAGER: [
    "menu:read",
    "order:create",
    "order:cancel-unstarted",
    "order:cancel-started",
    "order:status",
    "soldout:set",
    "tickets:read",
    "ticket:ready",
    "report:read",
    "day:close",
  ],
  CASHIER: [
    "menu:read",
    "order:create",
    "order:cancel-unstarted",
    "order:status",
  ],
  BARISTA: [
    "menu:read",
    "order:status",
    "tickets:read",
    "ticket:ready",
    "print:reprint",
  ],
  KITCHEN: [
    "menu:read",
    "order:status",
    "tickets:read",
    "ticket:ready",
    "print:reprint",
  ],
  VIEWER: ["menu:read", "report:read"],
};

const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

const cases = STAFF_ROLES.flatMap((role) =>
  ALL_PERMISSIONS.map((permission) => ({
    role,
    permission,
    allowed: EXPECTED[role].includes(permission),
  })),
);

describe("role permissions (decision D46)", () => {
  it("covers all 7 roles", () => {
    expect(STAFF_ROLES).toHaveLength(7);
  });

  it.each(cases)(
    "$role → $permission: allowed = $allowed",
    ({ role, permission, allowed }) => {
      expect(can(role, permission)).toBe(allowed);
    },
  );

  it("refuses a role that does not exist", () => {
    expect(can("GUEST", "menu:read")).toBe(false);
  });
});
