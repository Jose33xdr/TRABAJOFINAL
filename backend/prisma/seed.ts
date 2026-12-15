import "dotenv/config";

import bcrypt from "bcryptjs";

import { prisma } from "../src/config/prisma.js";
import {
  closeCashSession,
  getExpectedCashAmount,
  openCashSession,
} from "../src/modules/cash/cash.service.js";
import { checkout } from "../src/modules/sales/sales.service.js";
import { normalizeRut } from "../src/utils/rut.js";

const roles = [
  {
    code: "ADMIN",
    name: "Administrador",
    description: "Acceso total al sistema",
    isSystem: true,
  },
  {
    code: "VENDEDOR",
    name: "Vendedor",
    description: "Ventas de mostrador y consulta de catálogo",
    isSystem: true,
  },
  {
    code: "BODEGUERO",
    name: "Bodeguero",
    description: "Recepción, lotes, vencimientos y stock",
    isSystem: true,
  },
  {
    code: "TECNICO_FARMACIA",
    name: "Técnico en Farmacia",
    description: "Ventas, inventario y control de vencimientos",
    isSystem: true,
  },
  {
    code: "QUIMICO_FARMACEUTICO",
    name: "Químico Farmacéutico",
    description:
      "Validación técnica de receta retenida, controlados y supervisión",
    isSystem: true,
  },
  {
    code: "AUDITOR",
    name: "Auditor",
    description:
      "Solo lectura: bitácora, ventas, inventario, bajas y reportes",
    isSystem: true,
  },
];

const permissions = [
  ["users.read", "Ver usuarios", "users", "read"],
  ["users.create", "Crear usuarios", "users", "create"],
  ["users.update", "Editar usuarios", "users", "update"],
  ["users.delete", "Eliminar usuarios", "users", "delete"],

  ["products.read", "Ver productos", "products", "read"],
  ["products.create", "Crear productos", "products", "create"],
  ["products.update", "Editar productos", "products", "update"],
  ["products.delete", "Eliminar productos", "products", "delete"],

  ["inventory.read", "Ver inventario", "inventory", "read"],
  ["inventory.create", "Registrar inventario", "inventory", "create"],
  ["inventory.update", "Modificar inventario", "inventory", "update"],
  ["inventory.adjust", "Ajustar inventario", "inventory", "adjust"],

  ["purchases.read", "Ver compras", "purchases", "read"],
  ["purchases.create", "Crear compras", "purchases", "create"],
  ["purchases.receive", "Recepcionar compras", "purchases", "receive"],
  ["purchases.delete", "Eliminar compras", "purchases", "delete"],

  ["sales.read", "Ver ventas", "sales", "read"],
  ["sales.create", "Crear ventas", "sales", "create"],
  ["sales.cancel", "Anular ventas", "sales", "cancel"],
  ["sales.delete", "Eliminar ventas", "sales", "delete"],

  ["cash.read", "Ver caja", "cash", "read"],
  ["cash.open", "Abrir caja", "cash", "open"],
  ["cash.close", "Cerrar caja", "cash", "close"],
  ["cash.adjust", "Ajustar caja", "cash", "adjust"],
  ["cash.delete", "Eliminar sesiones de caja", "cash", "delete"],

  ["controlled.read", "Ver libro de controlados", "controlled", "read"],

  ["agreements.read", "Ver convenios de salud", "agreements", "read"],
  ["agreements.manage", "Gestionar convenios de salud", "agreements", "manage"],

  ["reports.read", "Ver reportes", "reports", "read"],
  ["reports.export", "Exportar reportes", "reports", "export"],

  ["audit.read", "Ver auditoría", "audit", "read"],
  ["settings.manage", "Gestionar configuración", "settings", "manage"],
] as const;

const rolePermissionMap: Record<string, string[]> = {
  ADMIN: permissions.map(([code]) => code),

  VENDEDOR: [
    "products.read",
    "inventory.read",
    "sales.read",
    "sales.create",
    "cash.read",
    "cash.open",
    "cash.close",
    "controlled.read",
    "agreements.read",
  ],

  BODEGUERO: [
    "products.read",
    "inventory.read",
    "inventory.create",
    "inventory.update",
    "purchases.read",
    "purchases.create",
    "purchases.receive",
    "reports.read",
  ],

  TECNICO_FARMACIA: [
    "products.read",
    "inventory.read",
    "inventory.create",
    "inventory.update",
    "inventory.adjust",
    "purchases.read",
    "purchases.receive",
    "sales.read",
    "sales.create",
    "cash.read",
    "cash.open",
    "cash.close",
    "controlled.read",
    "agreements.read",
    "reports.read",
  ],

  QUIMICO_FARMACEUTICO: [
    "products.read",
    "products.create",
    "products.update",
    "inventory.read",
    "inventory.create",
    "inventory.update",
    "inventory.adjust",
    "purchases.read",
    "purchases.create",
    "purchases.receive",
    "sales.read",
    "sales.create",
    "sales.cancel",
    "cash.read",
    "cash.open",
    "cash.close",
    "controlled.read",
    "agreements.read",
    "agreements.manage",
    "reports.read",
    "reports.export",
    "audit.read",
  ],

  // Rol de solo lectura estricto: no vende, no crea, no edita, no elimina.
  AUDITOR: [
    "audit.read",
    "sales.read",
    "cash.read",
    "inventory.read",
    "products.read",
    "purchases.read",
    "controlled.read",
    "agreements.read",
    "reports.read",
    "reports.export",
  ],
};

const inventoryLocations = [
  ["BOD-PRINCIPAL", "Bodega Principal", "WAREHOUSE"],
  ["VITRINA", "Vitrina", "DISPLAY"],
  ["REFRIGERADOS", "Refrigerados", "REFRIGERATED"],
  ["CONTROLADOS", "Medicamentos Controlados", "CONTROLLED"],
  ["CUARENTENA", "Cuarentena", "QUARANTINE"],
] as const;

const categories = [
  ["MEDICAMENTOS", "Medicamentos"],
  ["DISPOSITIVOS", "Dispositivos Médicos"],
  ["HIGIENE", "Higiene"],
  ["CUIDADO_PERSONAL", "Cuidado Personal"],
  ["SUPLEMENTOS", "Suplementos"],
  ["DERMOCOSMETICA", "Dermocosmética"],
  ["OTROS", "Otros"],
] as const;

const demoProducts = [
  {
    sku: "PAR-500-001",
    name: "Paracetamol 500 mg",
    productType: "MEDICINE",
    prescriptionType: "NONE",
    isActive: false,
    categoryCode: "MEDICAMENTOS",
    purchasePrice: 400,
    salePrice: 1200,
    minimumStock: 8,
    batchNumber: "DEMO-PAR-2026-01",
    initialQuantity: 50,
    expirationMonths: 18,
  },
  {
    sku: "TERM-DIG-001",
    name: "Termómetro digital",
    productType: "MEDICAL_DEVICE",
    prescriptionType: "NONE",
    isActive: false,
    categoryCode: "DISPOSITIVOS",
    purchasePrice: 2500,
    salePrice: 6500,
    minimumStock: 4,
    batchNumber: "DEMO-TERM-2026-01",
    initialQuantity: 20,
    expirationMonths: 24,
  },
  {
    sku: "ALC-GEL-250",
    name: "Alcohol gel 70% 250 ml",
    productType: "HYGIENE",
    prescriptionType: "NONE",
    isActive: false,
    categoryCode: "HIGIENE",
    purchasePrice: 900,
    salePrice: 1800,
    minimumStock: 5,
    batchNumber: "DEMO-ALC-GEL-2026-01",
    initialQuantity: 40,
    expirationMonths: 24,
  },
  {
    sku: "JAB-LIQ-250",
    name: "Jabón líquido neutro 250 ml",
    productType: "PERSONAL_CARE",
    prescriptionType: "NONE",
    isActive: false,
    categoryCode: "CUIDADO_PERSONAL",
    purchasePrice: 1100,
    salePrice: 2490,
    minimumStock: 5,
    batchNumber: "DEMO-JAB-LIQ-2026-01",
    initialQuantity: 40,
    expirationMonths: 24,
  },
  {
    sku: "VIT-C-500-30",
    name: "Vitamina C 500 mg 30 comprimidos",
    productType: "SUPPLEMENT",
    prescriptionType: "NONE",
    isActive: true,
    categoryCode: "SUPLEMENTOS",
    purchasePrice: 2000,
    salePrice: 3990,
    minimumStock: 5,
    batchNumber: "DEMO-VIT-C-2026-01",
    initialQuantity: 30,
    expirationMonths: 18,
  },
  {
    sku: "PROT-SOL-FPS50-50",
    name: "Protector solar FPS 50 50 ml",
    productType: "DERMOCOSMETIC",
    prescriptionType: "NONE",
    isActive: false,
    categoryCode: "DERMOCOSMETICA",
    purchasePrice: 5500,
    salePrice: 8990,
    minimumStock: 3,
    batchNumber: "DEMO-PROT-SOL-2026-01",
    initialQuantity: 20,
    expirationMonths: 24,
  },
  {
    sku: "BOLSA-REU-001",
    name: "Bolsa reutilizable",
    productType: "OTHER",
    prescriptionType: "NONE",
    isActive: false,
    categoryCode: "OTROS",
    purchasePrice: 200,
    salePrice: 500,
    minimumStock: 10,
    batchNumber: "DEMO-BOLSA-REU-2026-01",
    initialQuantity: 100,
    expirationMonths: 36,
  },
] as const;

async function main() {
  console.log("Iniciando seed...");

  for (const role of roles) {
    await prisma.role.upsert({
      where: { code: role.code },
      update: role,
      create: role,
    });
  }

  for (const [code, name, module, action] of permissions) {
    await prisma.permission.upsert({
      where: { code },
      update: {
        name,
        module,
        action,
        isActive: true,
      },
      create: {
        code,
        name,
        module,
        action,
        isActive: true,
      },
    });
  }

  // Los permisos de módulos eliminados (pacientes, médicos, recetas) se
  // desactivan para que no se puedan volver a asignar. Convenios sí está
  // activo como módulo interno, por lo que no debe incluirse aquí.
  await prisma.permission.updateMany({
    where: {
      module: {
        in: ["patients", "doctors", "prescriptions"],
      },
    },
    data: { isActive: false },
  });

  const allRoles = await prisma.role.findMany();
  const allPermissions = await prisma.permission.findMany();

  const roleByCode = new Map(allRoles.map((role) => [role.code, role]));
  const permissionByCode = new Map(
    allPermissions.map((permission) => [permission.code, permission]),
  );

  for (const [roleCode, permissionCodes] of Object.entries(rolePermissionMap)) {
    const role = roleByCode.get(roleCode);
    if (!role) continue;

    // El rol AUDITOR debe quedar con exactamente los permisos de solo lectura.
    if (roleCode === "AUDITOR") {
      await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    }

    for (const permissionCode of permissionCodes) {
      const permission = permissionByCode.get(permissionCode);
      if (!permission) continue;

      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId: permission.id,
          },
        },
        update: {},
        create: {
          roleId: role.id,
          permissionId: permission.id,
        },
      });
    }
  }

  for (const [code, name, type] of inventoryLocations) {
    await prisma.inventoryLocation.upsert({
      where: { code },
      update: {
        name,
        type,
        isActive: true,
      },
      create: {
        code,
        name,
        type,
        isActive: true,
      },
    });
  }

  for (const [code, name] of categories) {
    await prisma.category.upsert({
      where: { code },
      update: {
        name,
        isActive: true,
      },
      create: {
        code,
        name,
        isActive: true,
      },
    });
  }

  const adminRole = roleByCode.get("ADMIN");
  if (!adminRole) {
    throw new Error("No se pudo crear el rol ADMIN");
  }

  const adminUsername = process.env.ADMIN_USERNAME ?? "admin";
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminPassword) {
    throw new Error("Define ADMIN_PASSWORD antes de ejecutar el seed.");
  }
  const adminRut = normalizeRut(process.env.ADMIN_RUT ?? "11.111.111-1");

  const passwordHash = await bcrypt.hash(adminPassword, 12);

  const adminUser = await prisma.user.upsert({
    where: { username: adminUsername },
    update: {
      rut: adminRut,
      firstName: process.env.ADMIN_FIRST_NAME ?? "Administrador",
      lastName: process.env.ADMIN_LAST_NAME ?? "Sistema",
      email: process.env.ADMIN_EMAIL ?? "admin@farmacia.local",
      passwordHash,
      status: "ACTIVE",
      roleId: adminRole.id,
    },
    create: {
      rut: adminRut,
      firstName: process.env.ADMIN_FIRST_NAME ?? "Administrador",
      lastName: process.env.ADMIN_LAST_NAME ?? "Sistema",
      email: process.env.ADMIN_EMAIL ?? "admin@farmacia.local",
      username: adminUsername,
      passwordHash,
      status: "ACTIVE",
      roleId: adminRole.id,
    },
  });

  // Usuarios base para pruebas de roles
  const auditorRole = roleByCode.get("AUDITOR");
  const quimicoRole = roleByCode.get("QUIMICO_FARMACEUTICO");
  const vendedorRole = roleByCode.get("VENDEDOR");
  const demoStaffPassword = process.env.DEMO_STAFF_PASSWORD;
  if (!demoStaffPassword) {
    throw new Error("Define DEMO_STAFF_PASSWORD antes de ejecutar el seed.");
  }
  const defaultUserPass = await bcrypt.hash(demoStaffPassword, 10);

  if (auditorRole) {
    await prisma.user.upsert({
      where: { username: "auditor" },
      update: { roleId: auditorRole.id, status: "ACTIVE" },
      create: {
        rut: "12.345.678-9",
        firstName: "Auditor",
        lastName: "Sistema",
        email: "auditor@farmacia.local",
        username: "auditor",
        passwordHash: defaultUserPass,
        status: "ACTIVE",
        roleId: auditorRole.id,
      },
    });
  }

  if (quimicoRole) {
    await prisma.user.upsert({
      where: { username: "quimico" },
      update: { roleId: quimicoRole.id, status: "ACTIVE" },
      create: {
        rut: "15.456.789-0",
        firstName: "Químico",
        lastName: "Farmacéutico",
        email: "quimico@farmacia.local",
        username: "quimico",
        passwordHash: defaultUserPass,
        status: "ACTIVE",
        roleId: quimicoRole.id,
      },
    });
  }

  if (vendedorRole) {
    await prisma.user.upsert({
      where: { username: "vendedor" },
      update: { roleId: vendedorRole.id, status: "ACTIVE" },
      create: {
        rut: "18.987.654-3",
        firstName: "Vendedor",
        lastName: "Mostrador",
        email: "vendedor@farmacia.local",
        username: "vendedor",
        passwordHash: defaultUserPass,
        status: "ACTIVE",
        roleId: vendedorRole.id,
      },
    });
  }

  if (process.env.NODE_ENV !== "production") {
    const demoSupplier = await prisma.supplier.upsert({
      where: { rut: "DEMO-RUT-0001" },
      update: {
        businessName: "Proveedor ficticio DEMO",
        tradeName: "Proveedor DEMO",
        isActive: true,
      },
      create: {
        rut: "DEMO-RUT-0001",
        businessName: "Proveedor ficticio DEMO",
        tradeName: "Proveedor DEMO",
        contactName: "Contacto de demostración",
        email: "demo@farmacia.local",
        phone: "+56 9 0000 0000",
        address: "Dirección ficticia",
        commune: "Santiago",
        region: "Metropolitana",
      },
    });

    const categoryByCode = new Map(
      (await prisma.category.findMany()).map((category) => [
        category.code,
        category,
      ]),
    );
    const locationByCode = new Map(
      (await prisma.inventoryLocation.findMany()).map((location) => [
        location.code,
        location,
      ]),
    );
    const productBySku = new Map<
      string,
      Awaited<ReturnType<typeof prisma.product.upsert>>
    >();
    const inventoryLocationsForDemo = [
      { code: "BOD-PRINCIPAL", share: 0.8 },
      { code: "VITRINA", share: 0.2 },
    ];

    for (const productData of demoProducts) {
      const category = categoryByCode.get(productData.categoryCode);
      if (!category) {
        throw new Error(
          `No se encontró la categoría ${productData.categoryCode} para el catálogo DEMO`,
        );
      }

      const product = await prisma.product.upsert({
        where: { sku: productData.sku },
        update: {
          name: productData.name,
          productType: productData.productType,
          prescriptionType: productData.prescriptionType,
          purchasePrice: productData.purchasePrice,
          salePrice: productData.salePrice,
          minimumStock: productData.minimumStock,
          categoryId: category.id,
          description: "Producto de catálogo para comercialización.",
          isActive: productData.isActive,
        },
        create: {
          sku: productData.sku,
          name: productData.name,
          productType: productData.productType,
          prescriptionType: productData.prescriptionType,
          purchasePrice: productData.purchasePrice,
          salePrice: productData.salePrice,
          minimumStock: productData.minimumStock,
          categoryId: category.id,
          description: "Producto de catálogo para comercialización.",
          isActive: productData.isActive,
        },
      });
      productBySku.set(productData.sku, product);

      const expirationDate = new Date();
      expirationDate.setMonth(
        expirationDate.getMonth() + productData.expirationMonths,
      );
      const batch = await prisma.batch.upsert({
        where: {
          productId_batchNumber: {
            productId: product.id,
            batchNumber: productData.batchNumber,
          },
        },
        update: {},
        create: {
          productId: product.id,
          supplierId: demoSupplier.id,
          batchNumber: productData.batchNumber,
          expirationDate,
          initialQuantity: productData.initialQuantity,
          purchasePrice: productData.purchasePrice,
        },
      });

      for (const stockLocation of inventoryLocationsForDemo) {
        const location = locationByCode.get(stockLocation.code);
        if (!location) {
          throw new Error(
            `No se encontró la ubicación ${stockLocation.code} para el inventario DEMO`,
          );
        }
        const quantity = Math.floor(
          productData.initialQuantity * stockLocation.share,
        );

        const existingStock = await prisma.inventoryStock.findUnique({
          where: {
            batchId_locationId: {
              batchId: batch.id,
              locationId: location.id,
            },
          },
        });

        if (!existingStock) {
          await prisma.$transaction([
            prisma.inventoryStock.create({
              data: {
                batchId: batch.id,
                locationId: location.id,
                quantity,
              },
            }),
            prisma.inventoryMovement.create({
              data: {
                type: "ADJUSTMENT_IN",
                productId: product.id,
                batchId: batch.id,
                destinationLocationId: location.id,
                quantity,
                unitCost: productData.purchasePrice,
                referenceType: "DEMO_SEED",
                referenceId: batch.id,
                reason: "Stock inicial de demostración",
                userId: adminUser.id,
              },
            }),
          ]);
        }
      }
    }

    await prisma.product.updateMany({
      where: { sku: "IBU-400-001" },
      data: { isActive: false },
    });

    const demoSeller = await prisma.user.findUnique({
      where: { username: "vendedor" },
    });
    if (!demoSeller) {
      throw new Error("No se encontró el usuario vendedor para las ventas DEMO");
    }

    const demoSales = [
      {
        code: "DEMO-VTA-001",
        sku: "PAR-500-001",
        quantity: 2,
        paymentMethod: "CASH",
      },
      {
        code: "DEMO-VTA-002",
        sku: "TERM-DIG-001",
        quantity: 1,
        paymentMethod: "DEBIT_CARD",
      },
    ] as const;

    const pendingDemoSales: (typeof demoSales)[number][] = [];
    for (const demoSale of demoSales) {
      const existingSale = await prisma.sale.findUnique({
        where: { code: demoSale.code },
      });
      if (!existingSale) pendingDemoSales.push(demoSale);
    }

    if (pendingDemoSales.length > 0) {
      const cashRegister = await prisma.cashRegister.upsert({
        where: { code: "DEMO-CAJA" },
        update: { name: "Caja de demostración", isActive: true },
        create: {
          code: "DEMO-CAJA",
          name: "Caja de demostración",
          description: "Caja para transacciones ficticias DEMO.",
        },
      });
      let session = await prisma.cashSession.findFirst({
        where: { cashRegisterId: cashRegister.id, status: "OPEN" },
      });
      let createdDemoSession = false;

      if (!session) {
        const sellerOpenSession = await prisma.cashSession.findFirst({
          where: { openedById: demoSeller.id, status: "OPEN" },
        });
        if (sellerOpenSession) {
          throw new Error(
            "Cierra la sesión de caja abierta del usuario vendedor antes de generar ventas DEMO.",
          );
        }

        session = await openCashSession(demoSeller.id, {
          cashRegisterId: cashRegister.id,
          openingAmount: 20000,
          notes: "Sesión ficticia para ventas DEMO.",
        });
        createdDemoSession = true;
      }

      for (const demoSale of pendingDemoSales) {
        const product = productBySku.get(demoSale.sku);
        if (!product) {
          throw new Error(`No se encontró el producto ${demoSale.sku} para la venta DEMO`);
        }

        const total = Number(product.salePrice) * demoSale.quantity;
        await checkout(demoSeller.id, {
          code: demoSale.code,
          cashSessionId: session.id,
          taxRate: 19,
          taxDocumentType: "RECEIPT",
          notes: "Transacción ficticia para demostración local.",
          items: [
            {
              productId: product.id,
              quantity: demoSale.quantity,
              discountAmount: 0,
              saleCondition: product.prescriptionType,
            },
          ],
          payments: [{ method: demoSale.paymentMethod, amount: total }],
        });
      }

      if (createdDemoSession) {
        const countedAmount = await getExpectedCashAmount(session.id);
        await closeCashSession(session.id, demoSeller.id, {
          countedAmount,
          notes: "Cierre automático de sesión ficticia DEMO.",
        });
      }
    }

    console.log("Datos DEMO creados: productos, lotes, stock y ventas ficticias.");
  }

  await prisma.systemSetting.upsert({
    where: { key: "pharmacy.name" },
    update: {},
    create: {
      key: "pharmacy.name",
      value: "Farmacia Privada Comercial",
      description: "Nombre comercial del sistema",
      isPublic: true,
    },
  });

  console.log("Seed completado.");
  console.log(`Usuario administrador: ${adminUsername}`);
  console.log("La contraseña se toma desde ADMIN_PASSWORD en .env");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
