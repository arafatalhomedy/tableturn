import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { requireAuth, type AuthClaims } from "./auth.js";
import { requireRole } from "./rbac.js";
import { prisma } from "./db.js";
import { MAX_WORKBOOK_BYTES } from "./menuImport.parser.js";
import { getMenuImportReport } from "./menuImport.service.js";
import { enqueueMenuImportJob } from "./menuImport.worker.js";

const upload = multer({
  storage: multer.memoryStorage(), // D42: keep uploads strictly in memory, never touch disk
  limits: { fileSize: MAX_WORKBOOK_BYTES },
});

export const menuImportRouter = Router();

function handleMemoryUpload(req: Request, res: Response, next: NextFunction) {
  upload.single("file")(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({ error: "File too large (limit 10 MB)" });
      }
      return res.status(400).json({ error: err.message });
    }
    if (err) {
      return res.status(400).json({ error: "Invalid upload request" });
    }
    return next();
  });
}

menuImportRouter.post(
  "/api/v1/imports/menu",
  requireAuth,
  requireRole("ADMIN"),
  handleMemoryUpload,
  async (req: Request, res: Response) => {
    const auth = res.locals.auth as AuthClaims;
    const file = req.file;

    if (!file) {
      return res.status(400).json({ error: "Missing .xlsx upload in form field 'file'" });
    }
    if (!file.originalname.toLowerCase().endsWith(".xlsx")) {
      return res.status(400).json({ error: "Only .xlsx workbooks are supported" });
    }

    const job = await prisma.menuImportJob.create({
      data: {
        companyId: auth.companyId,
        fileName: file.originalname,
        uploadedByUserId: auth.userId,
        status: "QUEUED",
      },
    });

    try {
      await enqueueMenuImportJob({
        jobId: job.id,
        companyId: auth.companyId,
        uploadedByUserId: auth.userId,
        fileName: file.originalname,
        fileBase64: file.buffer.toString("base64"),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to enqueue import job";
      await prisma.menuImportJob.update({
        where: { id: job.id },
        data: { status: "FAILED", finishedAt: new Date(), errorMessage: message },
      });
      return res.status(503).json({ error: "Import queue unavailable", jobId: job.id });
    }

    return res.status(202).json({
      jobId: job.id,
      status: job.status,
      displayStatus: "QUEUED",
      fileName: job.fileName,
    });
  },
);

menuImportRouter.get(
  "/api/v1/imports/menu/:jobId",
  requireAuth,
  requireRole("ADMIN", "VIEWER", "HEAD_BARISTA", "CAFE_MANAGER"),
  async (req: Request, res: Response) => {
    const auth = res.locals.auth as AuthClaims;
    const jobId = String(req.params.jobId);
    const report = await getMenuImportReport(auth.companyId, jobId);

    if (!report) {
      return res.status(404).json({ error: "Not found" });
    }
    return res.json(report);
  },
);
