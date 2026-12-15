import type { Request, Response } from "express";
import { controlledQuerySchema } from "./controlled.schemas.js";
import * as service from "./controlled.service.js";

export const listControlledController = async (
  req: Request,
  res: Response,
) => {
  res.json({
    ok: true,
    ...(await service.listControlledRecords(
      controlledQuerySchema.parse(req.query),
    )),
  });
};
