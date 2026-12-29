import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const state = mkdtempSync(join(tmpdir(), "aura-tests-"));
const env = {
  ...process.env,
  AURA_PORT: "13971",
  AURA_STATE_DIR: state,
  AGY_BIN: resolve("mock-agy.mjs"),
};
const server = spawn(
  process.execPath,
  ["--import", "./mock-provider.mjs", "server.mjs"],
  {
    env,
    stdio: ["ignore", "pipe", "inherit"],
  },
);
try {
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("Test server failed to start");
    }),
  ]);
  for (const file of [
    "acp-test.mjs",
    "privacy-test.mjs",
    "test.mjs",
    "recovery-test.mjs",
  ]) {
    const child = spawn(process.execPath, [file], { env, stdio: "inherit" });
    const [code] = await once(child, "exit");
    if (code !== 0) throw Error(file + " failed");
  }
} finally {
  if (server.exitCode === null && server.kill()) await once(server, "exit");
  rmSync(state, { recursive: true, force: true });
}
