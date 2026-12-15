import { scanAlerts } from "../modules/inventory/inventory.service.js";

const SCAN_INTERVAL_MS = 6 * 60 * 60 * 1000;
let scanInFlight = false;

const runScan = async () => {
  if (scanInFlight) return;
  scanInFlight = true;

  try {
    await scanAlerts({ expiringDays: 30 });
  } catch (error) {
    console.error("No se pudieron actualizar las alertas de inventario:", error);
  } finally {
    scanInFlight = false;
  }
};

export const startInventoryAlertScheduler = () => {
  void runScan();

  const timer = setInterval(() => {
    void runScan();
  }, SCAN_INTERVAL_MS);

  timer.unref?.();
  return timer;
};
