import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;
const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function run() {
  const medCategory = await prisma.category.findFirst({ where: { code: "MEDICAMENTOS" } });
  const supplier = await prisma.supplier.findFirst();
  const location = await prisma.inventoryLocation.findFirst({ where: { code: "BOD-PRINCIPAL" } });

  if (!location) throw new Error("No location");

  // 1. Producto con Receta Retenida
  const clonazepam = await prisma.product.upsert({
    where: { sku: "CLONA-2MG" },
    update: { prescriptionType: "RETAINED" },
    create: {
      sku: "CLONA-2MG",
      name: "Clonazepam 2 mg Comprimidos",
      description: "Medicamento psicotrópico bajo control legal estricto",
      productType: "MEDICINE",
      prescriptionType: "RETAINED",
      purchasePrice: 1200,
      salePrice: 4990,
      minimumStock: 10,
      categoryId: medCategory!.id,
    },
  });

  const batchClona = await prisma.batch.upsert({
    where: { productId_batchNumber: { productId: clonazepam.id, batchNumber: "LOT-CLONA-01" } },
    update: {},
    create: {
      productId: clonazepam.id,
      batchNumber: "LOT-CLONA-01",
      supplierId: supplier?.id,
      expirationDate: new Date("2028-12-31"),
      initialQuantity: 150,
      purchasePrice: 1200,
    },
  });

  await prisma.inventoryStock.upsert({
    where: { batchId_locationId: { batchId: batchClona.id, locationId: location.id } },
    update: { quantity: 150 },
    create: {
      batchId: batchClona.id,
      locationId: location.id,
      quantity: 150,
    },
  });

  // 2. Producto con Receta Simple
  const amoxicilina = await prisma.product.upsert({
    where: { sku: "AMOX-500MG" },
    update: { prescriptionType: "SIMPLE" },
    create: {
      sku: "AMOX-500MG",
      name: "Amoxicilina 500 mg Cápsulas",
      description: "Antibiótico de amplio espectro bajo receta médica simple",
      productType: "MEDICINE",
      prescriptionType: "SIMPLE",
      purchasePrice: 800,
      salePrice: 3490,
      minimumStock: 20,
      categoryId: medCategory!.id,
    },
  });

  const batchAmox = await prisma.batch.upsert({
    where: { productId_batchNumber: { productId: amoxicilina.id, batchNumber: "LOT-AMOX-01" } },
    update: {},
    create: {
      productId: amoxicilina.id,
      batchNumber: "LOT-AMOX-01",
      supplierId: supplier?.id,
      expirationDate: new Date("2028-06-30"),
      initialQuantity: 200,
      purchasePrice: 800,
    },
  });

  await prisma.inventoryStock.upsert({
    where: { batchId_locationId: { batchId: batchAmox.id, locationId: location.id } },
    update: { quantity: 200 },
    create: {
      batchId: batchAmox.id,
      locationId: location.id,
      quantity: 200,
    },
  });

  console.log("Productos creados con éxito:");
  console.log("- Clonazepam 2 mg (RETAINED - Con Receta Retenida)");
  console.log("- Amoxicilina 500 mg (SIMPLE - Con Receta Simple)");
}

run()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
