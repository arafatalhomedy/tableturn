import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  parseHappyHourCell,
  parseMenuWorkbookBuffer,
  parseOutletPriceCell,
  parseSizeAndBaseName,
} from "../src/menuImport.parser.js";

async function buildSyntheticWorkbookBuffer(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const items = wb.addWorksheet("ITEMS");
  items.addRow([
    "CODE",
    "NAME",
    "CATEGORY",
    "PRICE_KP",
    "PRICE_BAN",
    "PRICE_KOT",
    "PRICE_VMN",
    "PRICE_AUN",
    "PREP_AT",
    "HAPPY_HR",
    "ACTIVE",
    "ALLERGENS",
  ]);
  items.addRow(["KC275", "Cortado", "Coffee", 231, 200, "Rs 200", "", 200, "Bar", "50%", "Y", ""]);
  items.addRow([
    "KC204",
    "Caramel Latte Regular",
    "Beverage",
    280,
    260,
    260,
    260,
    260,
    "bar",
    "",
    "Y",
    "",
  ]);
  items.addRow([
    "KC225",
    "Caramel Latte Large",
    "Cold Coffee",
    320,
    "300+GST",
    315,
    300,
    300,
    "Barista",
    "HH",
    "Y",
    "Contains milk",
  ]);
  items.addRow(["KC204", "Americano", "Coffee", "Rs 190", 170, 170, 170, 170, "BAR", "Y", "Y", ""]);
  items.addRow(["KC297", "Mushroom Melt", "Food", 300, 280, 294, 280, 280, "Kitchen", "", "Y", "Nuts"]);
  items.addRow(["KC278", "Butter Croissant", "Bakery", 180, 160, 168, 168, 168, "Bakery Display", "", "Y", "Egg"]);
  items.addRow(["KC335", "Gingerbread Latte", "Seasonal", 310, 290, 290, 290, 304, "Bar", "N", "N", ""]);
  items.addRow(["KC332", "Pumpkin Spice Latte", "Seasonal", 310, 290, 290, 290, 290, "Bar", "N", "N", ""]);
  items.addRow(["KC336", "Mango Cold Brew", "Seasonal", "300+GST", 280, 280, 294, 280, "Bar", "N", "Y", ""]);
  items.addRow(["KC337", "Strawberry Frappe", "Seasonal", "320+GST", 300, 300, 300, 300, "Bar", "N", "Y", ""]);
  items.addRow(["KC201", "Espresso", "Coffee", 160, "140+GST", "140+GST", "140+GST", "140+GST", "Bar", "", "Y", "milk"]);

  const mods = wb.addWorksheet("MODIFIERS");
  mods.addRow(["ITEM_CODE", "ITEM_NAME", "GROUP", "OPTION", "PRICE"]);
  mods.addRow(["KC204", "Caramel Latte Regular", "MILK", "Oat milk", 60]);
  mods.addRow(["KC225", "Caramel Latte Large", "Milk options", "Almond milk", 80]);
  mods.addRow(["KC204", "Americano", "SHOT", "Extra shot", 50]);
  mods.addRow(["KC299", "Unknown Item", "MILK", "Oat milk", 60]);

  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe("menuImport.parser (client-approved ETL rules)", () => {
  it("converts odd/non-round plain prices via Math.round(p / 1.05) and preserves +GST/KP", () => {
    expect(parseOutletPriceCell("KP", "231")).toMatchObject({
      pricePaise: 22000,
      isAvailable: true,
      wasCorrected: true,
    });
    expect(parseOutletPriceCell("KOT", "315")).toMatchObject({
      pricePaise: 30000,
      isAvailable: true,
      wasCorrected: true,
    });
    expect(parseOutletPriceCell("KOT", "294")).toMatchObject({
      pricePaise: 28000,
      isAvailable: true,
      wasCorrected: true,
    });
    expect(parseOutletPriceCell("BAN", "168")).toMatchObject({
      pricePaise: 16000,
      isAvailable: true,
      wasCorrected: true,
    });
    expect(parseOutletPriceCell("BAN", "300+GST")).toMatchObject({
      pricePaise: 30000,
      isAvailable: true,
      wasCorrected: true,
    });
    expect(parseOutletPriceCell("KP", "320")).toMatchObject({
      pricePaise: 32000,
      isAvailable: true,
      wasCorrected: false,
    });
    expect(parseOutletPriceCell("VMN", "")).toMatchObject({
      pricePaise: 0,
      isAvailable: false,
    });
  });

  it("extracts Large, (L), - L, LRG, and Regular suffixes cleanly", () => {
    expect(parseSizeAndBaseName("Caramel Latte Large")).toEqual({
      baseName: "Caramel Latte",
      size: "LARGE",
      suffixStripped: "Large",
    });
    expect(parseSizeAndBaseName("Cafe Latte (L)")).toEqual({
      baseName: "Cafe Latte",
      size: "LARGE",
      suffixStripped: "(L)",
    });
    expect(parseSizeAndBaseName("Cold Brew - L")).toEqual({
      baseName: "Cold Brew",
      size: "LARGE",
      suffixStripped: "- L",
    });
    expect(parseSizeAndBaseName("Iced Latte LRG")).toEqual({
      baseName: "Iced Latte",
      size: "LARGE",
      suffixStripped: "LRG",
    });
    expect(parseSizeAndBaseName("Caramel Latte Regular")).toEqual({
      baseName: "Caramel Latte",
      size: "REGULAR",
      suffixStripped: "Regular",
    });
  });

  it("normalises Cortado 50% Happy Hour to 20%", () => {
    expect(parseHappyHourCell("50%")).toMatchObject({
      isHappyHour: true,
      wasCorrected: true,
    });
    expect(parseHappyHourCell("HH")).toMatchObject({
      isHappyHour: true,
      wasCorrected: true,
    });
    expect(parseHappyHourCell("Y")).toMatchObject({
      isHappyHour: true,
      wasCorrected: false,
    });
  });

  it("deduplicates duplicate item codes by canonicalKey, merges sizes, applies seasonal & allergen overrides", async () => {
    const buffer = await buildSyntheticWorkbookBuffer();
    const parsed = await parseMenuWorkbookBuffer(buffer);

    expect(parsed.summary.totalItemRows).toBe(11);
    expect(parsed.summary.uniqueBaseItems).toBe(10); // Caramel Latte Regular + Large merge

    const caramelLatte = parsed.items.find((i) => i.canonicalKey === "caramel-latte")!;
    expect(caramelLatte.sizes.map((s) => s.size)).toEqual(["REGULAR", "LARGE"]);
    expect(caramelLatte.isHappyHour).toBe(true); // aligned across both sizes
    expect(caramelLatte.allergens).toEqual(["DAIRY"]);
    expect(caramelLatte.modifierGroups).toEqual(["MILK"]);

    const americano = parsed.items.find((i) => i.canonicalKey === "americano")!;
    expect(americano.itemCode).toBe("KC204");
    expect(americano.modifierGroups).toEqual(["SHOT"]); // KC204 Americano did NOT absorb KC204 Caramel Latte modifiers

    const butterCroissant = parsed.items.find((i) => i.canonicalKey === "butter-croissant")!;
    expect(butterCroissant.stationType).toBe("BAKERY_DISPLAY");
    expect(butterCroissant.modifierGroups).toEqual(["ADD_ON"]);
    expect(parsed.modifierOptions.some((o) => o.canonicalKey === "warm" && o.pricePaise === 0)).toBe(true);

    const gingerbread = parsed.items.find((i) => i.canonicalKey === "gingerbread-latte")!;
    expect(gingerbread.isActive).toBe(true);
    expect(gingerbread.seasonalTo?.toISOString()).toBe("2027-01-15T18:29:59.999Z");

    const mango = parsed.items.find((i) => i.canonicalKey === "mango-cold-brew")!;
    expect(mango.isActive).toBe(false);

    const espresso = parsed.items.find((i) => i.canonicalKey === "espresso")!;
    expect(espresso.allergens).toEqual([]); // legacy "milk" removed

    const orphanLog = parsed.rowLogs.find((r) => r.sheet === "MODIFIERS" && r.sourceRow === 5);
    expect(orphanLog?.outcome).toBe("LEFT_OUT");
  });

  it("parses the real KC_ITEMS_MODIFIERS_10DEC.xlsx (83 items -> 62 base items, 420 modifiers -> 0 orphans)", async () => {
    const candidate = path.join(os.homedir(), "Downloads", "KC_ITEMS_MODIFIERS_10DEC.xlsx");
    if (!fs.existsSync(candidate)) return;

    const parsed = await parseMenuWorkbookBuffer(fs.readFileSync(candidate));
    expect(parsed.summary.totalItemRows).toBe(83);
    expect(parsed.summary.totalModifierRows).toBe(420);
    expect(parsed.summary.totalRows).toBe(503);
    expect(parsed.summary.bySheet.ITEMS.total).toBe(83);
    expect(parsed.summary.bySheet.MODIFIERS.total).toBe(420);
    expect(parsed.summary.uniqueBaseItems).toBe(62);
    expect(parsed.summary.leftOutCount).toBe(0);
    expect(parsed.rowLogs.length).toBe(503);
    expect(parsed.rowLogs.every((r) => r.reason.trim().length > 0)).toBe(true);
    expect(parsed.rowLogs.every((r) => r.rawReference.trim().length > 0)).toBe(true);
    expect(parsed.modifierGroups.length).toBe(6);
    expect(parsed.modifierOptions.length).toBe(21); // 20 Excel options + Warm

    const cortado = parsed.items.find((i) => i.canonicalKey === "cortado")!;
    expect(cortado.isHappyHour).toBe(true);
    expect(cortado.sizes[0].prices.find((p) => p.outletCode === "KP")?.pricePaise).toBe(22000);
    expect(cortado.sizes[0].prices.find((p) => p.outletCode === "VMN")?.isAvailable).toBe(false);

    const seasonalActive = parsed.items.filter((i) => i.category === "Seasonal" && i.isActive);
    expect(seasonalActive.map((i) => i.canonicalKey).sort()).toEqual([
      "gingerbread-latte",
      "pumpkin-spice-latte",
    ]);
  });
});
