import multer from "multer";
import type { Request, Response } from "express";

import { ApiError } from "../../utils/ApiError.js";
import { getRouteParam } from "../../utils/routeParam.js";
import {
  downloadPrescriptionFileForSale,
  uploadPrescriptionFile,
} from "./prescription-files.js";

const allowedMimeTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      callback(new ApiError(400, "Solo se permiten imágenes PNG, JPEG, WebP o archivos PDF"));
      return;
    }

    callback(null, true);
  },
});

export const receivePrescriptionFile = (
  req: Request,
  res: Response,
  next: (error?: unknown) => void,
) => {
  upload.single("file")(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      next(
        error.code === "LIMIT_FILE_SIZE"
          ? new ApiError(413, "El archivo de receta debe pesar como máximo 10 MB")
          : new ApiError(400, "La carga debe incluir un único archivo llamado file"),
      );
      return;
    }

    if (error) {
      next(error);
      return;
    }

    if (!req.file) {
      next(new ApiError(400, "Selecciona un archivo de receta"));
      return;
    }

    next();
  });
};

export const uploadPrescriptionFileController = async (
  req: Request,
  res: Response,
) => {
  const file = req.file;
  const userId = req.auth?.sub;

  if (!file || !userId) {
    throw new ApiError(400, "No se recibió un archivo de receta válido");
  }

  const uploaded = await uploadPrescriptionFile(
    userId,
    file.buffer,
    file.mimetype,
  );

  res.status(201).json({
    ok: true,
    documentKey: uploaded.key,
    contentType: uploaded.contentType,
  });
};

export const downloadPrescriptionFileController = async (
  req: Request,
  res: Response,
) => {
  const file = await downloadPrescriptionFileForSale(
    getRouteParam(req, "id"),
  );

  res.setHeader("Content-Type", file.contentType);
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="receta-${getRouteParam(req, "id")}.${file.extension}"`,
  );
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.send(file.buffer);
};
