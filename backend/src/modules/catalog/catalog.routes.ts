import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { requirePermission } from "../../middlewares/authorize.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  createCategoryController,
  createProductController,
  deleteCategoryController,
  deleteProductController,
  getCategoryController,
  getProductController,
  listCategoriesController,
  listProductsController,
  updateCategoryController,
  updateProductController,
} from "./catalog.controller.js";

export const categoriesRouter = Router();

categoriesRouter.use(authenticate);
categoriesRouter.get("/", requirePermission("products.read"), asyncHandler(listCategoriesController));
categoriesRouter.get("/:id", requirePermission("products.read"), asyncHandler(getCategoryController));
categoriesRouter.post("/", requirePermission("products.create"), asyncHandler(createCategoryController));
categoriesRouter.patch("/:id", requirePermission("products.update"), asyncHandler(updateCategoryController));
categoriesRouter.delete("/:id", requirePermission("products.delete"), asyncHandler(deleteCategoryController));

export const productsRouter = Router();

productsRouter.use(authenticate);
productsRouter.get("/", requirePermission("products.read"), asyncHandler(listProductsController));
productsRouter.get("/:id", requirePermission("products.read"), asyncHandler(getProductController));
productsRouter.post("/", requirePermission("products.create"), asyncHandler(createProductController));
productsRouter.patch("/:id", requirePermission("products.update"), asyncHandler(updateProductController));
productsRouter.delete("/:id", requirePermission("products.delete"), asyncHandler(deleteProductController));
