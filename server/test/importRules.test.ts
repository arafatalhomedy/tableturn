import { describe, expect, it } from "vitest";
import {
  cleanPricePaise,
  flagInflated,
  sizeFromName,
  happyHourFlag,
  seasonalIsOn,
} from "../src/importRules.js";

describe("import rules (D3, D4, D5, D7, D8, D14, Section 9)", () => {
  it("strips +GST and keeps the base price", () => {
    const r = cleanPricePaise("200+GST", true);
    expect(r.outcome).toBe("CORRECTED");
    expect(r.value).toBe(20000);
  });

  it("divides an odd price by 1.05 (231 becomes 220)", () => {
    const r = cleanPricePaise("231");
    expect(r.outcome).toBe("CORRECTED");
    expect(r.value).toBe(22000);
  });

  it("loads an even price as it is", () => {
    const r = cleanPricePaise("220");
    expect(r.outcome).toBe("LOADED");
    expect(r.value).toBe(22000);
  });

  it("leaves a blank price out", () => {
    expect(cleanPricePaise("").outcome).toBe("LEFT_OUT");
  });

  it("flags an even price about 5% above sister cafes, without changing it", () => {
    const r = flagInflated(168, [160, 160, 160]);
    expect(r.flagged).toBe(true);
  });

  it("maps only the four markers at the end of a name to Large", () => {
    expect(sizeFromName("Cafe Latte Large").size).toBe("LARGE");
    expect(sizeFromName("Cafe Latte (L)").size).toBe("LARGE");
    expect(sizeFromName("Cafe Latte LRG").size).toBe("LARGE");
    expect(sizeFromName("Hot Large Cocoa").size).toBe("REGULAR");
  });

  it("reads Happy Hour flags and keeps only two seasonal drinks on", () => {
    expect(happyHourFlag("Y")).toBe(true);
    expect(happyHourFlag("N")).toBe(false);
    expect(seasonalIsOn("Pumpkin Spice Latte")).toBe(true);
    expect(seasonalIsOn("Mango Cold Brew")).toBe(false);
  });
});
