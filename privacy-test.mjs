import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import JSZip from "jszip";

const origin = "http://127.0.0.1:13971";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const a = await browser.newPage(),
    b = await browser.newPage();
  for (const page of [a, b]) {
    page.setDefaultTimeout(6000);
    page.on("pageerror", console.error);
    await page.goto(origin);
    await page.locator("#source").waitFor();
  }
  const post = (p, path, body = {}) =>
    p.evaluate(
      async ([path, body]) =>
        (
          await fetch("/" + path, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          })
        ).json(),
      [path, body],
    );
  const callback = async (page, id) => {
    const { url } = await post(page, "login");
    const q = new URL(url).searchParams;
    assert(!q.has("id_token_hint"));
    return (
      origin +
      "/auth/callback?" +
      new URLSearchParams({
        state: q.get("state"),
        client_id: id,
        code: q.get("nonce"),
      })
    );
  };
  assert.match((await post(a, "models")).error, /Reconnect/);
  assert.match((await post(a, "generate", { model: "mock" })).error, /Sign in/);
  assert.match((await post(a, "gemini-models")).error, /Sign in/);
  const action = (act) =>
    a
      .locator('[data-act="' + act + '"]:visible')
      .first()
      .click();
  await action("settings");
  await action("openai");
  await a.locator('[data-act="login"]').waitFor();
  assert.equal(await a.locator("dialog input").count(), 0);
  assert.equal((await post(a, "status")).acp.connected, false);
  const one = await callback(a, "one"),
    two = await callback(b, "two");
  await a.goto(one);
  assert.equal(new URL(a.url()).search === "?failed", false);
  assert.equal((await post(a, "status")).signed, true);
  assert.equal((await post(b, "status")).signed, false);
  assert.match((await post(b, "models")).error, /Reconnect/);
  await b.goto(two);
  assert.deepEqual((await post(a, "models")).models, [["one", "one"]]);
  assert.deepEqual((await post(b, "models")).models, [["two", "two"]]);
  await post(b, "logout");
  assert.equal((await post(a, "status")).signed, true);
  assert.equal((await post(b, "status")).signed, false);
  const before = Date.now();
  await action("settings");
  await action("google");
  await a.locator('[data-act="googleLogin"]').waitFor();
  assert.equal((await post(a, "status")).acp.connected, false);
  await action("googleLogin");
  await a.locator('[data-act="acp"]').waitFor();
  assert.equal((await post(a, "status")).acp.connected, true);
  const remaining = (await post(a, "status")).expiresAt - before;
  assert(remaining > 11 * 3600000 && remaining <= 12 * 3600000);
  assert.equal((await post(b, "status")).acp.connected, false);
  assert.match((await post(b, "gemini-models")).error, /Sign in/);
  assert.match(
    (
      await post(b, "tutor", {
        model: "antigravity-acp:mock",
        question: "Test",
      })
    ).error,
    /Sign in/,
  );
  await action("acp");
  await a.reload();
  assert.equal((await post(a, "status")).acp.connected, true);
  await post(a, "google-logout");
  assert.equal((await post(a, "status")).signed, true);
  assert.equal((await post(a, "status")).acp.connected, false);
  console.log(
    "Passed code-free Google and ChatGPT sign-in, session lifetime and isolation",
  );

  await a.evaluate(() => {
    localStorage.access_token = "private-canary";
    localStorage.learnerName = "Learner";
  });
  await a.fill("#source", "Draft for export");
  await a.locator("#filePicker").setInputFiles({
    name: "lesson.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Original bytes"),
  });
  await a.locator(".fileRow").waitFor();
  const click = (act) =>
    a
      .locator('[data-act="' + act + '"]:visible')
      .first()
      .click();
  for (const format of ["exportZip", "exportJson"]) {
    await click("exportData");
    const event = a.waitForEvent("download");
    await click(format);
    const result = await event;
    const bytes = readFileSync(await result.path());
    const zip = format === "exportZip" ? await JSZip.loadAsync(bytes) : null;
    const raw = zip
      ? await zip.file("study-data.json").async("text")
      : bytes.toString();
    const data = JSON.parse(raw);
    assert.equal(data.preferences.learnerName, "Learner");
    assert.equal(data.library.draft.source, "Draft for export");
    const file = data.library.draft.attachments[0].file;
    assert.equal(file.name, "lesson.txt");
    if (zip)
      assert.equal(await zip.file(file.path).async("text"), "Original bytes");
    else assert.equal(file.path, undefined);
    assert.doesNotMatch(
      raw,
      /private-canary|private-one|access_token|refresh_token|id_token/,
    );
    assert(!raw.includes("test-login"));
    await click("close");
  }
  assert((await post(a, "google-login")).connected);
  await action("settings");
  await action("disconnectAll");
  await Promise.all([a.waitForEvent("load"), action("endConnections")]);
  const after = await post(a, "status");
  assert.equal(after.signed, false);
  assert.equal(after.acp.connected, false);
  await a.locator("#source").waitFor();
  assert.equal(await a.inputValue("#source"), "Draft for export");
  console.log("Passed disconnect all and draft preservation");
  console.log(
    "Passed ZIP and JSON exports, original bytes and credential exclusions",
  );
} finally {
  await browser.close();
}
