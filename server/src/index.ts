import "./config.js";
import "dotenv/config";
import { app } from "./app.js";
import { startMenuImportWorker } from "./menuImport.worker.js";

const PORT = Number(process.env.PORT) || 3000;
const runEmbeddedWorker = process.env.RUN_IMPORT_WORKER !== "false";

const importWorker = runEmbeddedWorker ? startMenuImportWorker() : null;

const server = app.listen(PORT, "0.0.0.0", () => {
  console.log(`API listening on port ${PORT}`);
});

async function shutdown() {
  if (importWorker) {
    await importWorker.close();
  }
  server.close(() => process.exit(0));
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
