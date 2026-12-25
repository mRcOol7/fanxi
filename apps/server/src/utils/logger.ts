export const logger = {
  info(message: string): void {
    console.log(`[FanXI] ${new Date().toISOString()} INFO: ${message}`);
  },
  warn(message: string): void {
    console.warn(`[FanXI] ${new Date().toISOString()} WARN: ${message}`);
  },
  error(message: string, err?: unknown): void {
    console.error(`[FanXI] ${new Date().toISOString()} ERROR: ${message}`, err ?? "");
  },
};
