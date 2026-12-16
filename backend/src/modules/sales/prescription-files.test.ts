import { describe, expect, it } from "vitest";
import { PDFDocument, PDFName } from "pdf-lib";
import sharp from "sharp";

import { ApiError } from "../../utils/ApiError.js";
import { sanitizePrescriptionFile } from "./prescription-files.js";

describe("prescription file sanitization", () => {
  it("re-encodes images as PNG and strips metadata", async () => {
    const source = await sharp({
      create: {
        width: 1,
        height: 1,
        channels: 3,
        background: { r: 0, g: 0, b: 0 },
      },
    })
      .jpeg()
      .withExif({ IFD0: { ImageDescription: "private metadata" } })
      .toBuffer();

    const result = await sanitizePrescriptionFile(source, "image/jpeg");
    const image = sharp(result.buffer);

    expect(result.contentType).toBe("image/png");
    expect((await image.metadata()).format).toBe("png");
    expect((await image.metadata()).exif).toBeUndefined();
  });

  it("rejects a MIME type that does not match the file signature", async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage();

    await expect(
      sanitizePrescriptionFile(Buffer.from(await pdf.save()), "image/png"),
    ).rejects.toMatchObject({
      statusCode: 400,
    } satisfies Partial<ApiError>);
  });

  it("removes interactive PDF actions while preserving its pages", async () => {
    const source = await PDFDocument.create();
    source.addPage();
    source.addJavaScript("test", "app.alert('unsafe')");

    const result = await sanitizePrescriptionFile(
      Buffer.from(await source.save()),
      "application/pdf",
    );
    const sanitized = await PDFDocument.load(result.buffer);

    expect(sanitized.getPageCount()).toBe(1);
    expect(sanitized.catalog.has(PDFName.of("Names"))).toBe(false);
  });

  it("rejects files larger than the upload limit", async () => {
    await expect(
      sanitizePrescriptionFile(Buffer.alloc(10 * 1024 * 1024 + 1), "image/png"),
    ).rejects.toMatchObject({ statusCode: 413 });
  });
});
