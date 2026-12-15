import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("Define DATABASE_URL antes de ejecutar este script.");
}
const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("=== Estado de Datos: Farmacia Privada Comercial ===");
  console.log({
    users: await prisma.user.count(),
    roles: await prisma.role.count(),
    categories: await prisma.category.count(),
    products: await prisma.product.count(),
    suppliers: await prisma.supplier.count(),
    purchaseOrders: await prisma.purchaseOrder.count(),
    inventoryLocations: await prisma.inventoryLocation.count(),
    batches: await prisma.batch.count(),
    inventoryStocks: await prisma.inventoryStock.count(),
    cashRegisters: await prisma.cashRegister.count(),
    cashSessions: await prisma.cashSession.count(),
    sales: await prisma.sale.count(),
    controlledDrugRecords: await prisma.controlledDrugRecord.count(),
    auditLogs: await prisma.auditLog.count(),
    alerts: await prisma.alert.count(),
  });
}

main()
  .catch((e) => console.error(e))
  .finally(() => prisma.$disconnect());
