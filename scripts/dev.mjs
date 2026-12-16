// Local dev server wrapper: serves at the root (production keeps its
// /myriad-website/ base path). Usage: node scripts/dev.mjs [astro flags]
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const astroBin = fileURLToPath(new URL("../node_modules/astro/bin/astro.mjs", import.meta.url));
const env = { ...process.env, MYRIAD_BASE: process.env.MYRIAD_BASE ?? "/" };

const child = spawn(process.execPath, [astroBin, "dev", ...process.argv.slice(2)], {
  stdio: "inherit",
  env,
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 0);
});
