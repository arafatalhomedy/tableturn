import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { redis } from "../src/redis.js";

afterAll(async () => {
  await redis.quit();
});

describe("Redis connection (decision D34, D36)", () => {
  it("answers a ping", async () => {
    await redis.connect();
    expect(await redis.ping()).toBe("PONG");
  });

  it("stores and reads a short-lived value", async () => {
    await redis.set("tableturn:test", "ok", "EX", 30);
    expect(await redis.get("tableturn:test")).toBe("ok");
  });
});
