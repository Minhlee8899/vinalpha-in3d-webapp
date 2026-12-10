import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());

const { AUTH_SECRET, SPREADSHEET_ID, GOOGLE_SERVICE_ACCOUNT_JSON, GOOGLE_SERVICE_ACCOUNT_PATH } = process.env;
if (!AUTH_SECRET?.trim() || AUTH_SECRET.includes("change-this") || !SPREADSHEET_ID?.trim() ||
    (!GOOGLE_SERVICE_ACCOUNT_JSON?.trim() && !existsSync(GOOGLE_SERVICE_ACCOUNT_PATH || ""))) {
  console.error("Cần cấu hình AUTH_SECRET, SPREADSHEET_ID và tài khoản dịch vụ Google cho bản dự phòng.");
  process.exit(1);
}

const require = createRequire(import.meta.url);
const child = spawn(process.execPath, [
  require.resolve("next/dist/bin/next"), "start",
  "--hostname", process.env.BACKUP_HOST || "127.0.0.1",
  "--port", process.env.BACKUP_PORT || "3010",
], { stdio: "inherit", env: process.env });

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
child.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal === "SIGINT" || signal === "SIGTERM" ? 0 : 1);
});
