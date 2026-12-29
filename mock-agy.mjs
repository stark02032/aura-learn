// A local ACP fixture. No requests leave this process.
import { createInterface } from "node:readline";
import { existsSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { randomUUID } from "node:crypto";
const home = process.env.HOME;
if (
  !basename(home).startsWith("aura-google-") ||
  process.env.USERPROFILE !== home ||
  !process.argv.includes(join(home, ".gemini")) ||
  !process.argv.includes("--sandbox") ||
  process.env.GEMINI_API_KEY
)
  throw Error("Expected isolated test profile");
const marker = join(home, "test-login");
let currentValue = "other";
for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params } = JSON.parse(line);
  let result = {},
    error;
  if (method === "initialize")
    result = { authMethods: [{ id: "oauth-personal" }] };
  if (method === "authenticate" && params.methodId === "oauth-personal")
    writeFileSync(marker, randomUUID(), { flag: "wx" });
  if (method === "session/set_config_option" && params.configId === "model")
    currentValue = params.value;
  if (method === "session/new" || method === "session/set_config_option") {
    if (!existsSync(marker))
      error = { code: -32000, message: "Authentication required" };
    else
      result = {
        sessionId: "mock",
        configOptions: [
          {
            id: "model",
            currentValue,
            options: [
              { value: "other", name: "Other" },
              { value: "g-test", name: "Gemini test" },
            ],
          },
        ],
      };
  }
  if (method === "session/prompt") result = { text: currentValue };
  console.log(
    JSON.stringify({ jsonrpc: "2.0", id, ...(error ? { error } : { result }) }),
  );
}
