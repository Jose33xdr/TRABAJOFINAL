import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { fileTypeFromBuffer } from "file-type";
import { PDFDocument, PDFName } from "pdf-lib";
import sharp from "sharp";

import { env } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";
import { ApiError } from "../../utils/ApiError.js";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 20_000_000;

const s3 = new S3Client({ region: env.AWS_REGION });

type SanitizedPrescriptionFile = {
  buffer: Buffer;
  contentType: "image/png" | "application/pdf";
  extension: "png" | "pdf";
};

export const sanitizePrescriptionFile = async (
  buffer: Buffer,
  declaredMimeType: string,
): Promise<SanitizedPrescriptionFile> => {
  if (!buffer.length || buffer.length > MAX_FILE_SIZE) {
    throw new ApiError(413, "El archivo de receta debe pesar como máximo 10 MB");
  }

  const detected = await fileTypeFromBuffer(buffer);

  if (
    detected?.mime === "image/jpeg" ||
    detected?.mime === "image/png" ||
    detected?.mime === "image/webp"
  ) {
    if (declaredMimeType !== detected.mime) {
      throw new ApiError(400, "El tipo declarado no coincide con la imagen enviada");
    }

    try {
      const sanitized = await sharp(buffer, {
        limitInputPixels: MAX_IMAGE_PIXELS,
        failOn: "error",
      })
        .rotate()
        .resize({
          width: 4000,
          height: 4000,
          fit: "inside",
          withoutEnlargement: true,
        })
        .png()
        .toBuffer();

      if (sanitized.length > MAX_FILE_SIZE) {
        throw new ApiError(413, "La imagen procesada supera el límite de 10 MB");
      }

      return {
        buffer: sanitized,
        contentType: "image/png",
        extension: "png",
      };
    } catch {
      throw new ApiError(400, "No se pudo procesar la imagen de receta");
    }
  }

  if (detected?.mime !== "application/pdf" || declaredMimeType !== detected.mime) {
    throw new ApiError(400, "Solo se permiten imágenes PNG, JPEG, WebP o archivos PDF válidos");
  }

  try {
    const pdf = await PDFDocument.load(buffer, {
      updateMetadata: false,
      throwOnInvalidObject: true,
    });

    for (const key of [
      "OpenAction",
      "AA",
      "Names",
      "AcroForm",
      "Collection",
      "Perms",
      "Outlines",
      "AF",
    ]) {
      pdf.catalog.delete(PDFName.of(key));
    }

    for (const page of pdf.getPages()) {
      page.node.delete(PDFName.of("Annots"));
      page.node.delete(PDFName.of("AA"));
    }

    const sanitized = Buffer.from(
      await pdf.save({
        useObjectStreams: false,
        addDefaultPage: false,
      }),
    );
    if (sanitized.length > MAX_FILE_SIZE) {
      throw new ApiError(413, "El PDF procesado supera el límite de 10 MB");
    }

    return {
      buffer: sanitized,
      contentType: "application/pdf",
      extension: "pdf",
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "El archivo PDF de receta está dañado o no es válido");
  }
};

export const uploadPrescriptionFile = async (
  userId: string,
  buffer: Buffer,
  declaredMimeType: string,
) => {
  const bucket = env.S3_PRESCRIPTIONS_BUCKET;
  if (!bucket) {
    throw new ApiError(503, "El almacenamiento de recetas no está configurado");
  }

  const sanitized = await sanitizePrescriptionFile(buffer, declaredMimeType);
  const key = `prescriptions/${userId}/${randomUUID()}.${sanitized.extension}`;

  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: sanitized.buffer,
      ContentLength: sanitized.buffer.length,
      ContentType: sanitized.contentType,
      ContentDisposition: "attachment",
      ServerSideEncryption: "AES256",
      Metadata: { sanitized: "true" },
    }),
  );

  return { key, contentType: sanitized.contentType };
};

export const downloadPrescriptionFileForSale = async (saleId: string) => {
  const bucket = env.S3_PRESCRIPTIONS_BUCKET;
  if (!bucket) {
    throw new ApiError(503, "El almacenamiento de recetas no está configurado");
  }

  const sale = await prisma.sale.findUnique({
    where: { id: saleId },
    select: { prescription: { select: { documentUrl: true } } },
  });
  const key = sale?.prescription?.documentUrl;
  if (!key) {
    throw new ApiError(404, "La venta no tiene un respaldo digital de receta");
  }

  const object = await s3.send(
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
  );
  if (!object.Body || (object.ContentLength ?? 0) > MAX_FILE_SIZE) {
    throw new ApiError(404, "No se encontró el archivo de receta");
  }

  return {
    buffer: Buffer.from(await object.Body.transformToByteArray()),
    contentType: key.endsWith(".pdf") ? "application/pdf" : "image/png",
    extension: key.endsWith(".pdf") ? "pdf" : "png",
  };
};
