import "dotenv/config";
import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { readMenuWorkbook } from "../src/importReader.js";

async function makeFile(withModifiers = true): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const items = wb.addWorksheet("ITEMS");
  items.addRow(["CODE", "ITEM_NAME", "PRICE_KP"]);
  items.addRow(["KC101", "Cafe Latte", 220]);
  items.addRow(["KC102", "Cafe Latte Large", "231"]);
  if (withModifiers) {
    const mods = wb.addWorksheet("MODIFIERS");
    mods.addRow(["ITEM_CODE", "ITEM_NAME", "CHOICE"]);
    mods.addRow(["KC101", "Cafe Latte", "Oat Milk"]);
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe("menu workbook reader (D42, Section 9)", () => {
  it("reads both sheets with their source row numbers and header names", async () => {
    const result = await readMenuWorkbook(await makeFile());
    expect(result.items.length).toBe(2);
    expect(result.items[0].sourceRow).toBe(2);
    expect(result.items[0].values.ITEM_NAME).toBe("Cafe Latte");
    expect(result.items[1].values.PRICE_KP).toBe("231");
    expect(result.modifiers.length).toBe(1);
    expect(result.modifiers[0].values.CHOICE).toBe("Oat Milk");
  });

  it("refuses a workbook that is missing the MODIFIERS sheet", async () => {
    await expect(readMenuWorkbook(await makeFile(false))).rejects.toThrow(
      "ITEMS and MODIFIERS",
    );
  });

  it("refuses a file over the size limit", async () => {
    await expect(
      readMenuWorkbook(Buffer.alloc(10 * 1024 * 1024 + 1)),
    ).rejects.toThrow("too large");
  });

  it("refuses bytes that are not an Excel file", async () => {
    await expect(
      readMenuWorkbook(Buffer.from("not an excel file")),
    ).rejects.toThrow();
  });
});
