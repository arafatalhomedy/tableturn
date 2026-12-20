import { Queue, Worker, type Job } from "bullmq";
import { runMenuImport } from "./menuImport.service.js";

export const MENU_IMPORT_QUEUE_NAME = "menu-import";

export interface MenuImportJobPayload {
  jobId: string;
  companyId: string;
  uploadedByUserId: string;
  fileName: string;
  fileBase64: string;
}

function getBullMqConnection() {
  const rawUrl = process.env.REDIS_URL ?? "redis://localhost:6379";
  const parsed = new URL(rawUrl);
  return {
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 6379,
    password: parsed.password || undefined,
    username: parsed.username || undefined,
    maxRetriesPerRequest: null as null,
  };
}

let queueInstance: Queue<MenuImportJobPayload> | null = null;

export function getMenuImportQueue(): Queue<MenuImportJobPayload> {
  if (!queueInstance) {
    queueInstance = new Queue<MenuImportJobPayload>(MENU_IMPORT_QUEUE_NAME, {
      connection: getBullMqConnection(),
    });
  }
  return queueInstance;
}

export async function enqueueMenuImportJob(payload: MenuImportJobPayload): Promise<void> {
  const queue = getMenuImportQueue();
  await queue.add("import-menu", payload, {
    jobId: payload.jobId,
    removeOnComplete: 50,
    removeOnFail: 50,
  });
}

export async function processMenuImportBullJob(
  job: Pick<Job<MenuImportJobPayload>, "data">,
): Promise<void> {
  const { jobId, companyId, uploadedByUserId, fileName, fileBase64 } = job.data;
  const buffer = Buffer.from(fileBase64, "base64");
  await runMenuImport({
    companyId,
    uploadedByUserId,
    fileName,
    buffer,
    existingJobId: jobId,
  });
}

export function startMenuImportWorker(): Worker<MenuImportJobPayload> {
  const worker = new Worker<MenuImportJobPayload>(
    MENU_IMPORT_QUEUE_NAME,
    async (job) => {
      await processMenuImportBullJob(job);
    },
    {
      connection: getBullMqConnection(),
      concurrency: 1,
    },
  );
  worker.on("error", (err) => {
    console.error("menu-import worker error:", err.message);
  });
  return worker;
}

export async function closeMenuImportQueue(): Promise<void> {
  if (queueInstance) {
    await queueInstance.close();
    queueInstance = null;
  }
}
