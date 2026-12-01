import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const isWindows = process.platform === "win32";

const services = [
  { name: "BACKEND", folder: "backend" },
  { name: "MCP", folder: "mcp-server" },
  { name: "FRONTEND", folder: "frontend" },
];

const children = [];
let stopping = false;

function stopAll(code = 0) {
  if (stopping) return;
  stopping = true;

  console.log("\nDeteniendo servicios...");

  for (const child of children) {
    if (!child.pid) continue;

    if (isWindows) {
      spawn(
        "taskkill.exe",
        ["/PID", String(child.pid), "/T", "/F"],
        { stdio: "ignore", windowsHide: true }
      );
    } else {
      child.kill("SIGTERM");
    }
  }

  process.exitCode = code;
}

function pipeOutput(stream, name) {
  let pending = "";

  stream.on("data", (chunk) => {
    pending += chunk.toString();
    const lines = pending.split(/\r?\n/);
    pending = lines.pop() ?? "";

    for (const line of lines) {
      console.log(`[${name}] ${line}`);
    }
  });

  stream.on("end", () => {
    if (pending) console.log(`[${name}] ${pending}`);
  });
}

for (const service of services) {
  const cwd = path.join(root, service.folder);

  console.log(`[${service.name}] Iniciando desde ${cwd}`);

  const command = isWindows ? "cmd.exe" : "npm";
  const args = isWindows
    ? ["/d", "/s", "/c", "npm run dev"]
    : ["run", "dev"];

  const child = spawn(command, args, {
    cwd,
    env: process.env,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  children.push(child);

  pipeOutput(child.stdout, service.name);
  pipeOutput(child.stderr, service.name);

  child.on("error", (error) => {
    console.error(`[${service.name}] Error al iniciar:`, error);
    stopAll(1);
  });

  child.on("exit", (code, signal) => {
    if (stopping) return;

    console.error(
      `[${service.name}] Terminó inesperadamente. Código: ${code}, señal: ${signal}`
    );

    stopAll(code ?? 1);
  });
}

process.on("SIGINT", () => stopAll(0));
process.on("SIGTERM", () => stopAll(0));
