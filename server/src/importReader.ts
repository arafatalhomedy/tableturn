import ExcelJS from "exceljs";

export interface SheetRow {
  sourceRow: number;
  values: Record<string, string>;
}

export interface ReadResult {
  items: SheetRow[];
  modifiers: SheetRow[];
}

// Team setting for the upload size limit (D42)
const MAX_BYTES = 10 * 1024 * 1024;

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object" && "text" in value) return String(value.text);
  if (typeof value === "object" && "result" in value)
    return String(value.result ?? "");
  return String(value);
}

function readSheet(sheet: ExcelJS.Worksheet): SheetRow[] {
  const headers: string[] = [];
  sheet.getRow(1).eachCell((cell, col) => {
    headers[col] = cellText(cell.value).trim();
  });

  const rows: SheetRow[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const values: Record<string, string> = {};
    row.eachCell((cell, col) => {
      const header = headers[col];
      if (header) values[header] = cellText(cell.value).trim();
    });
    if (Object.values(values).some((v) => v !== "")) {
      rows.push({ sourceRow: rowNumber, values });
    }
  });
  return rows;
}

// Reads the uploaded file from memory only (D42). Nothing is written to disk.
export async function readMenuWorkbook(data: Buffer): Promise<ReadResult> {
  if (data.length > MAX_BYTES) {
    throw new Error("File too large (limit 10 MB)");
  }

  const workbook = new ExcelJS.Workbook();
  // exceljs expects an older Buffer type than @types/node gives; the data is the same.
  await workbook.xlsx.load(
    data as unknown as Parameters<typeof workbook.xlsx.load>[0],
  );

  const items = workbook.getWorksheet("ITEMS");
  const modifiers = workbook.getWorksheet("MODIFIERS");
  if (!items || !modifiers) {
    throw new Error(
      "Workbook must contain sheets ITEMS and MODIFIERS (Section 9)",
    );
  }

  return { items: readSheet(items), modifiers: readSheet(modifiers) };
}
