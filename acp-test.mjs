import { strict as assert } from "node:assert";
import {
  existsSync,
  readFileSync,
  mkdtempSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  acpInference,
  listGeminiModels,
  connectGoogle,
  closeGoogle,
} from "./acp.mjs";

process.env.AGY_BIN = resolve("mock-agy.mjs");
process.env.GEMINI_API_KEY = "test-only-never-inherit";
const signal = AbortSignal.timeout(20000);
const first = await connectGoogle(signal);
const second = await connectGoogle(signal);
try {
  assert(first.profile && second.profile);
  const a = first.profile,
    b = second.profile;
  assert.notEqual(a.home, b.home);
  const identity = (p) => readFileSync(join(p.home, "test-login"), "utf8");
  assert.notEqual(identity(a), identity(b));
  const { models } = await listGeminiModels(signal, a);
  assert.deepEqual(models, [["antigravity-acp:g-test", "Gemini test"]]);
  const ask = (id) => acpInference("test", {}, [], signal, undefined, id, a);
  assert.equal((await ask(models[0][0])).text, "g-test");
  assert.match((await ask("antigravity-acp:unavailable")).error, /not found/);
  closeGoogle(a);
  assert(!existsSync(a.home));
  assert((await listGeminiModels(signal, a)).error);
  assert.deepEqual((await listGeminiModels(signal, b)).models, models);
  console.log(
    "Passed isolated Google browser login, model selection, sign-out and profile cleanup",
  );
} finally {
  closeGoogle(first.profile);
  closeGoogle(second.profile);
}

// A CLI that silently returns an existing session must never be used.
const dir = mkdtempSync(join(tmpdir(), "aura-auth-test-"));
try {
  process.env.AGY_BIN = join(dir, "cached.mjs");
  writeFileSync(
    process.env.AGY_BIN,
    `
    import {createInterface} from "node:readline";
    for await (const line of createInterface({input:process.stdin})){
      const {method,id}=JSON.parse(line);
      console.log(JSON.stringify({id,result:method==="initialize"?{authMethods:[{id:"oauth-personal"}]}:{sessionId:"preexisting"}}));
    }
  `,
  );
  const refused = await connectGoogle(signal);
  assert.match(refused.error, /previous Google session/);
  assert(!refused.profile);
  console.log("Passed rejection of an inherited Google session");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
