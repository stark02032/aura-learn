import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";

const root =
  process.env.AURA_STATE_DIR || path.join(os.homedir(), ".aura-learn");
const digest = (code) => createHash("sha256").update(code).digest();
const valid = (provider) => provider === "chatgpt" || provider === "gemini";
const location = (provider) => path.join(root, provider + "-pair.json");

export function issueCode(provider, now = Date.now()) {
  if (!valid(provider)) throw Error("Choose chatgpt or gemini.");
  const file = location(provider);
  const code = randomBytes(12).toString("base64url");
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  const temp = file + "." + randomBytes(12).toString("hex");
  fs.writeFileSync(
    temp,
    JSON.stringify({
      provider,
      hash: digest(code).toString("hex"),
      until: now + 300000,
    }),
    { mode: 0o600, flag: "wx" },
  );
  fs.renameSync(temp, file);
  return code;
}

export function consumeCode(provider, code) {
  if (!valid(provider) || typeof code !== "string" || !/^[\w-]{16}$/.test(code))
    return false;
  const file = location(provider);
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    if (
      data.provider !== provider ||
      !(data.until > Date.now()) ||
      !timingSafeEqual(Buffer.from(data.hash, "hex"), digest(code))
    )
      return false;
    // Claim a valid code atomically even if two local processes read it at once.
    const claimed = file + "." + randomBytes(12).toString("hex");
    fs.renameSync(file, claimed);
    try {
      return JSON.parse(fs.readFileSync(claimed, "utf8")).hash === data.hash;
    } finally {
      fs.unlinkSync(claimed);
    }
  } catch {
    return false;
  }
}
