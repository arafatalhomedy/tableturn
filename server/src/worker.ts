import "./config.js";
import "dotenv/config";
import { prisma } from "./db.js";
import {
  MENU_IMPORT_QUEUE_NAME,
  closeMenuImportQueue,
  startMenuImportWorker,
} from "./menuImport.worker.js";

const worker = startMenuImportWorker();
console.log(`[menu-import-worker] listening on queue "${MENU_IMPORT_QUEUE_NAME}"`);

async function shutdown(signal: string) {
  console.log(`[menu-import-worker] received ${signal}, shutting down...`);
  await worker.close();
  await closeMenuImportQueue();
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
