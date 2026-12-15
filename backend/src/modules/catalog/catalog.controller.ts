import type { Request, Response } from "express";
import { ApiError } from "../../utils/ApiError.js";
import {
  catalogQuerySchema,
  categoryCreateSchema,
  categoryUpdateSchema,
  productCreateSchema,
  productUpdateSchema,
  productsQuerySchema,
} from "./catalog.schemas.js";
import * as service from "./catalog.service.js";

const getIdParam = (req: Request) => {
  const id = req.params.id;

  if (!id || Array.isArray(id)) {
    throw new ApiError(400, "ID inválido");
  }

  return id;
};

// ======================================================
// CATEGORÍAS
// ======================================================

export const listCategoriesController = async (
  req: Request,
  res: Response,
) => {
  res.json({
    ok: true,
    ...(await service.listCategories(catalogQuerySchema.parse(req.query))),
  });
};

export const getCategoryController = async (req: Request, res: Response) => {
  res.json({ ok: true, item: await service.getCategory(getIdParam(req)) });
};

export const createCategoryController = async (req: Request, res: Response) => {
  res.status(201).json({
    ok: true,
    item: await service.createCategory(categoryCreateSchema.parse(req.body)),
  });
};

export const updateCategoryController = async (req: Request, res: Response) => {
  res.json({
    ok: true,
    item: await service.updateCategory(
      getIdParam(req),
      categoryUpdateSchema.parse(req.body),
    ),
  });
};

export const deleteCategoryController = async (req: Request, res: Response) => {
  res.json({
    ok: true,
    ...(await service.deleteCategory(getIdParam(req))),
  });
};

// ======================================================
// PRODUCTOS
// ======================================================

export const listProductsController = async (req: Request, res: Response) => {
  res.json({
    ok: true,
    ...(await service.listProducts(productsQuerySchema.parse(req.query))),
  });
};

export const getProductController = async (req: Request, res: Response) => {
  res.json({ ok: true, product: await service.getProduct(getIdParam(req)) });
};

export const createProductController = async (req: Request, res: Response) => {
  res.status(201).json({
    ok: true,
    product: await service.createProduct(productCreateSchema.parse(req.body)),
  });
};

export const updateProductController = async (req: Request, res: Response) => {
  res.json({
    ok: true,
    product: await service.updateProduct(
      getIdParam(req),
      productUpdateSchema.parse(req.body),
    ),
  });
};

export const deleteProductController = async (req: Request, res: Response) => {
  res.json({
    ok: true,
    ...(await service.deleteProduct(getIdParam(req))),
  });
};
