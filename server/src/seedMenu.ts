import "dotenv/config";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import bcrypt from "bcrypt";
import type { StationType } from "@prisma/client";
import { prisma } from "./db.js";
import { runMenuImport } from "./menuImport.service.js";

const OUTLETS = [
  {
    code: "KP",
    name: "Koregaon Park",
    address: "Lane 6, Koregaon Park, Pune 411001",
    gstin: "27AAACK1234A1Z5",
    fssaiLicenseNo: "11521036000101",
    tableQrEnabled: true,
    happyHour: false,
  },
  {
    code: "BAN",
    name: "Baner",
    address: "High Street, Baner, Pune 411045",
    gstin: "27AAACK1234A1Z5",
    fssaiLicenseNo: "11521036000102",
    tableQrEnabled: false,
    happyHour: true,
  },
  {
    code: "KOT",
    name: "Kothrud",
    address: "Paud Road, Kothrud, Pune 411038",
    gstin: "27AAACK1234A1Z5",
    fssaiLicenseNo: "11521036000103",
    tableQrEnabled: false,
    happyHour: true,
  },
  {
    code: "VMN",
    name: "Viman Nagar",
    address: "Symbiosis Road, Viman Nagar, Pune 411014",
    gstin: "27AAACK1234A1Z5",
    fssaiLicenseNo: "11521036000104",
    tableQrEnabled: true,
    happyHour: true,
  },
  {
    code: "AUN",
    name: "Aundh",
    address: "ITI Road, Aundh, Pune 411007",
    gstin: "27AAACK1234A1Z5",
    fssaiLicenseNo: "11521036000105",
    tableQrEnabled: false,
    happyHour: true,
  },
] as const;

const STATION_TYPES: StationType[] = ["BAR", "KITCHEN", "BAKERY_DISPLAY"];

function resolveWorkbookPath(): string {
  const arg = process.argv.find((a) => a.startsWith("--file="));
  const candidates = [
    arg ? arg.slice("--file=".length) : null,
    process.env.MENU_XLSX_PATH ?? null,
    path.resolve(process.cwd(), "data/KC_ITEMS_MODIFIERS_10DEC.xlsx"),
    path.join(os.homedir(), "Downloads", "KC_ITEMS_MODIFIERS_10DEC.xlsx"),
  ].filter((v): v is string => Boolean(v));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }

  throw new Error(
    `Could not locate KC_ITEMS_MODIFIERS_10DEC.xlsx. Checked: ${candidates.join(", ")}. Pass --file=<path> or set MENU_XLSX_PATH.`,
  );
}

export async function seedKettleAndCrumbMenu(workbookPath?: string) {
  const filePath = workbookPath ?? resolveWorkbookPath();
  const buffer = fs.readFileSync(filePath);
  const fileName = path.basename(filePath);

  const company = await prisma.company.upsert({
    where: { slug: "kettle-crumb" },
    create: {
      name: "Kettle & Crumb Cafes LLP",
      slug: "kettle-crumb",
      isActive: true,
    },
    update: {
      name: "Kettle & Crumb Cafes LLP",
      isActive: true,
      deactivatedAt: null,
    },
  });

  const outletIdByCode = new Map<string, string>();
  for (const spec of OUTLETS) {
    const outlet = await prisma.outlet.upsert({
      where: {
        companyId_code: {
          companyId: company.id,
          code: spec.code,
        },
      },
      create: {
        companyId: company.id,
        code: spec.code,
        name: spec.name,
        address: spec.address,
        gstin: spec.gstin,
        fssaiLicenseNo: spec.fssaiLicenseNo,
        tableQrEnabled: spec.tableQrEnabled,
        qrPayBeforeBar: true,
        callPickupOnDrinksOnly: false,
        isActive: true,
      },
      update: {
        name: spec.name,
        address: spec.address,
        gstin: spec.gstin,
        fssaiLicenseNo: spec.fssaiLicenseNo,
        tableQrEnabled: spec.tableQrEnabled,
        isActive: true,
        deactivatedAt: null,
      },
    });
    outletIdByCode.set(spec.code, outlet.id);

    for (const type of STATION_TYPES) {
      const existingStation = await prisma.station.findFirst({
        where: { companyId: company.id, outletId: outlet.id, type },
      });
      if (!existingStation) {
        await prisma.station.create({
          data: {
            companyId: company.id,
            outletId: outlet.id,
            name: `${spec.code} ${type.replace("_", " ")}`,
            type,
            isActive: true,
          },
        });
      }
    }

    const existingRule = await prisma.timedPriceRule.findFirst({
      where: { companyId: company.id, outletId: outlet.id, name: "Happy Hour" },
    });

    if (spec.happyHour) {
      if (!existingRule) {
        await prisma.timedPriceRule.create({
          data: {
            companyId: company.id,
            outletId: outlet.id,
            name: "Happy Hour",
            discountPct: 20,
            startHour: 16,
            startMinute: 0,
            endHour: 19,
            endMinute: 0,
            daysOfWeek: [1, 2, 3, 4, 5],
            isActive: true,
          },
        });
      } else {
        await prisma.timedPriceRule.update({
          where: { id: existingRule.id },
          data: {
            discountPct: 20,
            startHour: 16,
            startMinute: 0,
            endHour: 19,
            endMinute: 0,
            daysOfWeek: [1, 2, 3, 4, 5],
            isActive: true,
            deactivatedAt: null,
          },
        });
      }
    } else if (existingRule) {
      await prisma.timedPriceRule.update({
        where: { id: existingRule.id },
        data: { isActive: false, deactivatedAt: new Date() },
      });
    }
  }

  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "kettle-admin-123";
  const adminHash = await bcrypt.hash(adminPassword, 12);
  const admin = await prisma.user.upsert({
    where: { email: "admin@kettlecrumb.in" },
    create: {
      companyId: company.id,
      outletId: outletIdByCode.get("KP") ?? null,
      name: "Aditi Joshi",
      email: "admin@kettlecrumb.in",
      passwordHash: adminHash,
      role: "ADMIN",
      isActive: true,
    },
    update: {
      isActive: true,
      deactivatedAt: null,
    },
  });

  const importResult = await runMenuImport({
    companyId: company.id,
    uploadedByUserId: admin.id,
    fileName,
    buffer,
  });

  // D15: Aundh Monday switch-off rule for Oat Milk & Almond Milk
  const aundhId = outletIdByCode.get("AUN");
  if (aundhId) {
    const restrictedOptions = await prisma.modifierOption.findMany({
      where: {
        companyId: company.id,
        canonicalKey: { in: ["oat-milk", "almond-milk"] },
      },
    });
    for (const opt of restrictedOptions) {
      await prisma.outletModifierAvailability.upsert({
        where: {
          outletId_modifierOptionId: {
            outletId: aundhId,
            modifierOptionId: opt.id,
          },
        },
        create: {
          companyId: company.id,
          outletId: aundhId,
          modifierOptionId: opt.id,
          isAvailable: true,
          isSoldOut: false,
          unavailableDaysOfWeek: [1],
          isActive: true,
        },
        update: {
          isAvailable: true,
          isSoldOut: false,
          unavailableDaysOfWeek: [1],
          isActive: true,
          deactivatedAt: null,
        },
      });
    }
  }

  return {
    companyId: company.id,
    jobId: importResult.jobId,
    summary: importResult.parsed.summary,
  };
}

const isDirectCli =
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase().endsWith("seedmenu.ts");

if (isDirectCli) {
  seedKettleAndCrumbMenu()
    .then((result) => {
      console.log("Seeded Kettle & Crumb menu successfully:", JSON.stringify(result, null, 2));
    })
    .catch((err) => {
      console.error("Menu seed failed:", err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
