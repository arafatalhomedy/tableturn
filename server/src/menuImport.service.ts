import { prisma } from "./db.js";
import {
  MODIFIER_GROUP_SPECS,
  parseMenuWorkbookBuffer,
  type ParsedMenuWorkbook,
} from "./menuImport.parser.js";

export interface RunMenuImportInput {
  companyId: string;
  uploadedByUserId: string;
  fileName: string;
  buffer: Buffer;
  existingJobId?: string;
}

export interface RunMenuImportResult {
  jobId: string;
  parsed: ParsedMenuWorkbook;
}

/**
 * Persists a parsed workbook idempotently into PostgreSQL for one tenant company.
 * Safe to invoke both from the BullMQ worker and from CLI/seed scripts.
 */
export async function runMenuImport(input: RunMenuImportInput): Promise<RunMenuImportResult> {
  const job = input.existingJobId
    ? await prisma.menuImportJob.update({
        where: { id: input.existingJobId },
        data: {
          status: "RUNNING",
          startedAt: new Date(),
          errorMessage: null,
        },
      })
    : await prisma.menuImportJob.create({
        data: {
          companyId: input.companyId,
          fileName: input.fileName,
          uploadedByUserId: input.uploadedByUserId,
          status: "RUNNING",
          startedAt: new Date(),
        },
      });

  try {
    const parsed = await parseMenuWorkbookBuffer(input.buffer);

    const outlets = await prisma.outlet.findMany({
      where: { companyId: input.companyId, isActive: true },
      select: { id: true, code: true },
    });
    const outletsByCode = new Map(outlets.map((o) => [o.code.toUpperCase(), o.id]));

    await prisma.$transaction(
      async (tx) => {
        const groupIdByName = new Map<string, string>();
        for (const groupSpec of parsed.modifierGroups) {
          const dbGroup = await tx.modifierGroup.upsert({
            where: {
              companyId_name: {
                companyId: input.companyId,
                name: groupSpec.name,
              },
            },
            create: {
              companyId: input.companyId,
              name: groupSpec.name,
              selectionType: groupSpec.selectionType,
              minPicks: groupSpec.minPicks,
              maxPicks: groupSpec.maxPicks,
              isActive: true,
              deactivatedAt: null,
            },
            update: {
              selectionType: groupSpec.selectionType,
              minPicks: groupSpec.minPicks,
              maxPicks: groupSpec.maxPicks,
              isActive: true,
              deactivatedAt: null,
            },
          });
          groupIdByName.set(groupSpec.name, dbGroup.id);
        }

        for (const optSpec of parsed.modifierOptions) {
          const groupId = groupIdByName.get(optSpec.group);
          if (!groupId) continue;
          await tx.modifierOption.upsert({
            where: {
              groupId_name: {
                groupId,
                name: optSpec.name,
              },
            },
            create: {
              companyId: input.companyId,
              groupId,
              canonicalKey: optSpec.canonicalKey,
              name: optSpec.name,
              pricePaise: optSpec.pricePaise,
              removesAllergens: optSpec.removesAllergens,
              addsAllergens: optSpec.addsAllergens,
              isActive: true,
              deactivatedAt: null,
            },
            update: {
              canonicalKey: optSpec.canonicalKey,
              pricePaise: optSpec.pricePaise,
              removesAllergens: optSpec.removesAllergens,
              addsAllergens: optSpec.addsAllergens,
              isActive: true,
              deactivatedAt: null,
            },
          });
        }

        const now = new Date();
        for (const item of parsed.items) {
          const dbItem = await tx.menuItem.upsert({
            where: {
              companyId_canonicalKey: {
                companyId: input.companyId,
                canonicalKey: item.canonicalKey,
              },
            },
            create: {
              companyId: input.companyId,
              canonicalKey: item.canonicalKey,
              itemCode: item.itemCode,
              name: item.name,
              category: item.category,
              stationType: item.stationType,
              allergens: item.allergens,
              isHappyHour: item.isHappyHour,
              seasonalFrom: item.seasonalFrom,
              seasonalTo: item.seasonalTo,
              isActive: item.isActive,
              deactivatedAt: item.isActive ? null : now,
            },
            update: {
              itemCode: item.itemCode,
              name: item.name,
              category: item.category,
              stationType: item.stationType,
              allergens: item.allergens,
              isHappyHour: item.isHappyHour,
              seasonalFrom: item.seasonalFrom,
              seasonalTo: item.seasonalTo,
              isActive: item.isActive,
              deactivatedAt: item.isActive ? null : now,
            },
          });

          for (const size of item.sizes) {
            const dbSize = await tx.itemSize.upsert({
              where: {
                itemId_name: {
                  itemId: dbItem.id,
                  name: size.size,
                },
              },
              create: {
                companyId: input.companyId,
                itemId: dbItem.id,
                name: size.size,
                itemCode: size.itemCode,
                isActive: true,
                deactivatedAt: null,
              },
              update: {
                itemCode: size.itemCode,
                isActive: true,
                deactivatedAt: null,
              },
            });

            for (const price of size.prices) {
              const outletId = outletsByCode.get(price.outletCode);
              if (!outletId) continue;

              await tx.outletItemPrice.upsert({
                where: {
                  outletId_sizeId: {
                    outletId,
                    sizeId: dbSize.id,
                  },
                },
                create: {
                  companyId: input.companyId,
                  outletId,
                  sizeId: dbSize.id,
                  pricePaise: price.pricePaise,
                  isAvailable: price.isAvailable,
                  isSoldOut: false,
                  isActive: true,
                  deactivatedAt: null,
                },
                update: {
                  pricePaise: price.pricePaise,
                  isAvailable: price.isAvailable,
                  isActive: true,
                  deactivatedAt: null,
                },
              });
            }
          }

          const desiredGroupIds: string[] = [];
          for (const groupName of item.modifierGroups) {
            const groupId = groupIdByName.get(groupName);
            if (!groupId) continue;
            desiredGroupIds.push(groupId);
            await tx.itemModifierGroup.upsert({
              where: {
                menuItemId_modifierGroupId: {
                  menuItemId: dbItem.id,
                  modifierGroupId: groupId,
                },
              },
              create: {
                companyId: input.companyId,
                menuItemId: dbItem.id,
                modifierGroupId: groupId,
                sortOrder: MODIFIER_GROUP_SPECS[groupName].sortOrder,
                isActive: true,
                deactivatedAt: null,
              },
              update: {
                sortOrder: MODIFIER_GROUP_SPECS[groupName].sortOrder,
                isActive: true,
                deactivatedAt: null,
              },
            });
          }

          // Soft-deactivate any detached modifier groups on re-import
          await tx.itemModifierGroup.updateMany({
            where: {
              companyId: input.companyId,
              menuItemId: dbItem.id,
              modifierGroupId: { notIn: desiredGroupIds },
              isActive: true,
            },
            data: {
              isActive: false,
              deactivatedAt: now,
            },
          });
        }

        if (parsed.rowLogs.length > 0) {
          await tx.menuImportRow.createMany({
            data: parsed.rowLogs.map((row) => ({
              companyId: input.companyId,
              jobId: job.id,
              sheet: row.sheet,
              sourceRow: row.sourceRow,
              outcome: row.outcome,
              reason: row.reason,
              beforeValue: row.beforeValue,
              afterValue: row.afterValue,
              details: row.details,
            })),
          });
        }

        await tx.menuImportJob.update({
          where: { id: job.id },
          data: {
            status: "DONE",
            finishedAt: new Date(),
            loadedCount: parsed.summary.loadedCount,
            correctedCount: parsed.summary.correctedCount,
            leftOutCount: parsed.summary.leftOutCount,
            errorMessage: null,
          },
        });
      },
      { maxWait: 15000, timeout: 120000 },
    );

    return { jobId: job.id, parsed };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown import error";
    await prisma.menuImportJob.update({
      where: { id: job.id },
      data: {
        status: "FAILED",
        finishedAt: new Date(),
        errorMessage: message,
      },
    });
    throw err;
  }
}

export async function getMenuImportReport(companyId: string, jobId: string) {
  const job = await prisma.menuImportJob.findFirst({
    where: { id: jobId, companyId },
    include: {
      rows: {
        orderBy: [{ sheet: "asc" }, { sourceRow: "asc" }],
      },
    },
  });

  if (!job) return null;

  const itemsRows = job.rows.filter((r) => r.sheet === "ITEMS");
  const modifierRows = job.rows.filter((r) => r.sheet === "MODIFIERS");

  return {
    id: job.id,
    fileName: job.fileName,
    uploadedByUserId: job.uploadedByUserId,
    status: job.status,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    errorMessage: job.errorMessage,
    counts: {
      loadedCount: job.loadedCount,
      correctedCount: job.correctedCount,
      leftOutCount: job.leftOutCount,
      totalRows: job.rows.length,
      itemsSheetRows: itemsRows.length,
      modifiersSheetRows: modifierRows.length,
    },
    rows: job.rows.map((r) => ({
      id: r.id,
      sheetName: r.sheet,
      sheet: r.sheet,
      rowNumber: r.sourceRow,
      sourceRow: r.sourceRow,
      action: r.outcome,
      outcome: r.outcome,
      reason: r.reason,
      beforeValue: r.beforeValue,
      afterValue: r.afterValue,
      details: r.details,
    })),
  };
}
