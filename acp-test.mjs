import { strict as assert } from "node:assert";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { acpInference, listGeminiModels } from "./acp.mjs";

const dir = mkdtempSync(join(tmpdir(), "aura-mock-"));
try {
  process.env.AGY_BIN = join(dir, "mock.mjs");
  writeFileSync(
    process.env.AGY_BIN,
    `#!/usr/bin/env node
import { createInterface } from 'node:readline';
let currentValue="other";
for await (const line of createInterface({input: process.stdin})) {
  const {id,method,params}=JSON.parse(line);
  let result={};
  if (method==="session/set_config_option" && params.configId==="model") currentValue=params.value;
  if (method==="session/new" || method==="session/set_config_option") {
    result={sessionId:"mock",configOptions:[{id:"model",currentValue,options:[
      {value:"other",name:"Other"},{value:"g-test",name:"Gemini test"}
    ]}]};
  }
  if (method==="session/prompt") result={text:currentValue};
  console.log(JSON.stringify({jsonrpc:"2.0",id,result}));
}`,
    { mode: 0o700 },
  );
  const signal = AbortSignal.timeout(5000);
  const { models } = await listGeminiModels(signal);
  assert.deepEqual(models, [["antigravity-acp:g-test", "Gemini test"]]);
  const ask = (id) => acpInference("test", {}, [], signal, undefined, id);
  assert.equal((await ask(models[0][0])).text, "g-test");
  assert.match((await ask("antigravity-acp:unavailable")).error, /not found/);
  console.log(
    "Passed Gemini discovery, explicit selection and missing model handling",
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
