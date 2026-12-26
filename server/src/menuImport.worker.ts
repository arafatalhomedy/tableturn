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
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 1000,
        },
        removeOnComplete: { count: 100 },
        removeOnFail: { count: 100 },
      },
    });
  }
  return queueInstance;
}

export async function enqueueMenuImportJob(payload: MenuImportJobPayload): Promise<void> {
  const queue = getMenuImportQueue();
  await queue.add("import-menu", payload, {
    jobId: payload.jobId,
  });
}

export async function processMenuImportBullJob(
  job: Pick<Job<MenuImportJobPayload>, "data"> & {
    updateProgress?: (progress: number | object) => Promise<void>;
  },
): Promise<void> {
  const { jobId, companyId, uploadedByUserId, fileName, fileBase64 } = job.data;
  const buffer = Buffer.from(fileBase64, "base64");

  if (job.updateProgress) {
    await job.updateProgress({ stage: "parsing", pct: 10 });
  }

  const result = await runMenuImport({
    companyId,
    uploadedByUserId,
    fileName,
    buffer,
    existingJobId: jobId,
    logPerRow: true,
  });

  if (job.updateProgress) {
    await job.updateProgress({
      stage: "done",
      pct: 100,
      totalRows: result.parsed.summary.totalRows,
    });
  }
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
      lockDuration: 120000,
    },
  );
  worker.on("completed", (job) => {
    console.log(`[menu-import-worker] completed job=${job.data.jobId}`);
  });
  worker.on("failed", (job, err) => {
    console.error(
      `[menu-import-worker] failed job=${job?.data?.jobId ?? job?.id ?? "unknown"}: ${err.message}`,
    );
  });
  worker.on("error", (err) => {
    console.error("[menu-import-worker] error:", err.message);
  });
  return worker;
}

export async function closeMenuImportQueue(): Promise<void> {
  if (queueInstance) {
    await queueInstance.close();
    queueInstance = null;
  }
}
