import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("Define DATABASE_URL antes de ejecutar este script.");
}
const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("=== Sembrando datos demo: Farmacia Privada Comercial ===");

  const adminRole = await prisma.role.findUnique({ where: { code: "ADMIN" } });
  const auditorRole = await prisma.role.findUnique({ where: { code: "AUDITOR" } });
  const quimicoRole = await prisma.role.findUnique({ where: { code: "QUIMICO_FARMACEUTICO" } });
  const vendedorRole = await prisma.role.findUnique({ where: { code: "VENDEDOR" } });

  if (!adminRole || !auditorRole || !quimicoRole || !vendedorRole) {
    throw new Error("Ejecuta 'npm run seed' primero para poblar los roles del sistema.");
  }

  const staffPassword = process.env.DEMO_STAFF_PASSWORD;
  if (!staffPassword) {
    throw new Error("Define DEMO_STAFF_PASSWORD antes de ejecutar este script.");
  }
  const passHash = await bcrypt.hash(staffPassword, 10);

  // 1. Usuarios demo
  const auditorUser = await prisma.user.upsert({
    where: { username: "auditor" },
    update: { roleId: auditorRole.id, status: "ACTIVE" },
    create: {
      rut: "12.345.678-9",
      firstName: "Auditor",
      lastName: "Financiero",
      email: "auditor@farmacia.local",
      username: "auditor",
      passwordHash: passHash,
      status: "ACTIVE",
      roleId: auditorRole.id,
    },
  });

  const quimicoUser = await prisma.user.upsert({
    where: { username: "quimico" },
    update: { roleId: quimicoRole.id, status: "ACTIVE" },
    create: {
      rut: "15.456.789-0",
      firstName: "Químico",
      lastName: "Farmacéutico",
      email: "quimico@farmacia.local",
      username: "quimico",
      passwordHash: passHash,
      status: "ACTIVE",
      roleId: quimicoRole.id,
    },
  });

  const vendedorUser = await prisma.user.upsert({
    where: { username: "vendedor" },
    update: { roleId: vendedorRole.id, status: "ACTIVE" },
    create: {
      rut: "18.987.654-3",
      firstName: "Vendedor",
      lastName: "Mostrador",
      email: "vendedor@farmacia.local",
      username: "vendedor",
      passwordHash: passHash,
      status: "ACTIVE",
      roleId: vendedorRole.id,
    },
  });

  console.log("[OK] Usuarios demo creados: auditor, quimico, vendedor.");

  // 2. Ubicaciones
  const locVitrina = await prisma.inventoryLocation.findUnique({ where: { code: "VITRINA" } });
  const locBodega = await prisma.inventoryLocation.findUnique({ where: { code: "BOD-PRINCIPAL" } });

  if (!locVitrina || !locBodega) {
    throw new Error("No se encontraron las ubicaciones VITRINA y BOD-PRINCIPAL.");
  }

  // 3. Categoría y Proveedor
  const category = await prisma.category.findFirst({ where: { code: "MEDICAMENTOS" } });
  if (!category) throw new Error("No se encontró categoría MEDICAMENTOS.");

  const supplier = await prisma.supplier.upsert({
    where: { rut: "76.123.456-7" },
    update: {},
    create: {
      rut: "76.123.456-7",
      businessName: "Droguería e Insumos Farmacéuticos SpA",
      tradeName: "Droguería Central",
      contactName: "Carlos Mendoza",
      email: "ventas@drogueriacentral.cl",
      phone: "+56 9 1234 5678",
      isActive: true,
    },
  });

  // 4. Productos de las 3 condiciones:
  // a) Sin Receta (Venta libre)
  const prodSinReceta = await prisma.product.upsert({
    where: { sku: "PARA-500-16" },
    update: { prescriptionType: "NONE" },
    create: {
      sku: "PARA-500-16",
      barcode: "7800000000018",
      name: "Paracetamol 500 mg",
      description: "Analgésico y antipirético de venta libre.",
      productType: "MEDICINE",
      prescriptionType: "NONE",
      concentration: "500 mg",
      pharmaceuticalForm: "Comprimidos",
      presentation: "Caja 16 comprimidos",
      salePrice: 1990,
      purchasePrice: 950,
      minimumStock: 10,
      categoryId: category.id,
      isActive: true,
    },
  });

  // b) Con Receta Simple
  const prodRecetaSimple = await prisma.product.upsert({
    where: { sku: "AMOX-500-21" },
    update: { prescriptionType: "SIMPLE" },
    create: {
      sku: "AMOX-500-21",
      barcode: "7800000000025",
      name: "Amoxicilina 500 mg",
      description: "Antibiótico de amplio espectro. Venta bajo receta médica simple.",
      productType: "MEDICINE",
      prescriptionType: "SIMPLE",
      concentration: "500 mg",
      pharmaceuticalForm: "Cápsulas",
      presentation: "Caja 21 cápsulas",
      salePrice: 4500,
      purchasePrice: 2200,
      minimumStock: 5,
      categoryId: category.id,
      isActive: true,
    },
  });

  // c) Con Receta Retenida
  const prodRecetaRetenida = await prisma.product.upsert({
    where: { sku: "CLON-2MG-30" },
    update: { prescriptionType: "RETAINED" },
    create: {
      sku: "CLON-2MG-30",
      barcode: "7800000000032",
      name: "Clonazepam 2 mg",
      description: "Benzodiazepina sujeta a control legal ISP. Venta bajo receta médica retenida con autorización técnica.",
      productType: "MEDICINE",
      prescriptionType: "RETAINED",
      concentration: "2 mg",
      pharmaceuticalForm: "Comprimidos ranurados",
      presentation: "Caja 30 comprimidos",
      salePrice: 7990,
      purchasePrice: 4100,
      minimumStock: 5,
      categoryId: category.id,
      isActive: true,
    },
  });

  console.log(`[OK] Productos creados con sus 3 condiciones:`);
  console.log(` - Sin Receta: ${prodSinReceta.name}`);
  console.log(` - Con Receta Simple: ${prodRecetaSimple.name}`);
  console.log(` - Con Receta Retenida: ${prodRecetaRetenida.name}`);

  // 5. Lotes y Stocks vigentes
  const futureExpiry = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // vence en 1 año

  const lotes = [
    { prod: prodSinReceta, num: "LOTE-PAR-2026", vitrina: 25, bodega: 100 },
    { prod: prodRecetaSimple, num: "LOTE-AMX-2026", vitrina: 15, bodega: 50 },
    { prod: prodRecetaRetenida, num: "LOTE-CLN-2026", vitrina: 10, bodega: 30 },
  ];

  for (const item of lotes) {
    const batch = await prisma.batch.upsert({
      where: {
        productId_batchNumber: {
          productId: item.prod.id,
          batchNumber: item.num,
        },
      },
      update: { expirationDate: futureExpiry, isBlocked: false },
      create: {
        batchNumber: item.num,
        productId: item.prod.id,
        supplierId: supplier.id,
        expirationDate: futureExpiry,
        initialQuantity: item.vitrina + item.bodega,
        isBlocked: false,
      },
    });

    await prisma.inventoryStock.upsert({
      where: {
        batchId_locationId: {
          batchId: batch.id,
          locationId: locVitrina.id,
        },
      },
      update: { quantity: item.vitrina },
      create: {
        batchId: batch.id,
        locationId: locVitrina.id,
        quantity: item.vitrina,
      },
    });

    await prisma.inventoryStock.upsert({
      where: {
        batchId_locationId: {
          batchId: batch.id,
          locationId: locBodega.id,
        },
      },
      update: { quantity: item.bodega },
      create: {
        batchId: batch.id,
        locationId: locBodega.id,
        quantity: item.bodega,
      },
    });
  }

  // 6. Lote VENCIDO para demostrar la baja automática
  const pastExpiry = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000); // venció hace 5 días
  await prisma.batch.upsert({
    where: {
      productId_batchNumber: {
        productId: prodSinReceta.id,
        batchNumber: "LOTE-PAR-VENCIDO",
      },
    },
    update: { expirationDate: pastExpiry },
    create: {
      batchNumber: "LOTE-PAR-VENCIDO",
      productId: prodSinReceta.id,
      supplierId: supplier.id,
      expirationDate: pastExpiry,
      initialQuantity: 10,
      isBlocked: false,
    },
  });

  // 7. Caja registradora y sesión abierta
  const cashRegister = await prisma.cashRegister.upsert({
    where: { code: "CAJA-01" },
    update: {},
    create: {
      code: "CAJA-01",
      name: "Caja Mostrador 1",
      isActive: true,
    },
  });

  const existingSession = await prisma.cashSession.findFirst({
    where: { cashRegisterId: cashRegister.id, status: "OPEN" },
  });

  if (!existingSession) {
    await prisma.cashSession.create({
      data: {
        cashRegisterId: cashRegister.id,
        openedById: vendedorUser.id,
        status: "OPEN",
        openingAmount: 50000,
      },
    });
    console.log(`[OK] Sesión de caja abierta en CAJA-01 con saldo inicial $50.000`);
  }

  console.log("=== Sembrado completado con éxito ===");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
