import { join } from "node:path";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await browser.newPage({ viewport: { width: 1350, height: 850 } });
  p.setDefaultTimeout(5000);
  if (process.env.PREVIEW)
    for (const [file, contentType] of [
      ["app.js", "text/javascript"],
      ["style.css", "text/css"],
    ])
      await p.route("**/" + file, (r) =>
        r.fulfill({ path: "public/" + file, contentType }),
      );
  if (process.env.PREVIEW)
    await p.route(
      (u) => u.pathname === "/" || u.pathname === "/connect",
      (r) => r.fulfill({ path: "public/index.html", contentType: "text/html" }),
    );
  const events = () =>
    p.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const req = indexedDB.open("AuraLearn");
          req.onsuccess = () => {
            const load = req.result
              .transaction("library")
              .objectStore("library")
              .get("sessions");
            load.onsuccess = () => resolve(load.result.events);
            load.onerror = () => reject(load.error);
          };
        }),
    );
  await p.route("**/status", (r) =>
    r.fulfill({ json: { chatPaired: true, enabled: false, signed: false } }),
  );
  await p.route("**/generate", (r) => r.abort());
  await p.route("**/login", (r) =>
    r.fulfill({
      json: {
        url: "https://auth.openai.com/api/accounts/authorize?code_challenge_method=S256&redirect_uri=http://127.0.0.1:13971/auth/callback",
      },
    }),
  );
  let calls = 0;
  await p.route("**/tutor", (r) => {
    calls++;
    return r.fulfill({ json: { text: "Try subtracting six." } });
  });
  const errors = [];
  p.on("pageerror", (err) => {
    errors.push(err);
    console.log(err);
  });
  const click = (act) =>
    p
      .locator('[data-act="' + act + '"]:visible')
      .first()
      .click();
  await p.goto("http://127.0.0.1:13971");
  await p.waitForSelector("#source");
  await p.screenshot({ path: join(process.env.AURA_STATE_DIR, "aura.png") });
  await click("goal");
  await p.fill("#daily", "7");
  await click("saveGoal");
  await click("quickSet:0");
  assert(!(await p.isVisible("#clock")));
  await click("roomSettings");
  await p.selectOption("#theme", "night");
  await p.selectOption("#size", "large");
  await p.check("#showTime");
  await click("saveRoom");
  assert(await p.isVisible("#clock"));
  await p.screenshot({
    path: join(process.env.AURA_STATE_DIR, "aura-reading.png"),
    animations: "disabled",
  });
  await click("pause");
  await click("close");
  await click("next");
  await click("Studio");
  await p.reload();
  await click("continue");
  assert.match(await p.innerText(".focusbar"), /2 \/ 3/);
  await click("Studio");
  await click("deck:1");
  await click("learn");
  await click("next");
  assert(await p.locator(".katex").count());
  await click("Studio");
  await p.fill("#source", "Newton’s second law\nF = ma");
  await click("mode:2");
  await click("create");
  await click("test");
  await p.fill("#answer", "Newtons");
  await click("Studio");
  await click("continue");
  assert.equal(await p.inputValue("#answer"), "Newtons");
  await click("check");
  await p.waitForSelector("del");
  await click("miss");
  await p.fill("#answer", "F = ma");
  await click("check");
  await click("hit");
  await click("hint");
  await click("check");
  await click("miss");
  await p.reload();
  await click("Progress");
  await p.getByText("Attempts", { exact: true }).waitFor();
  await click("Studio");
  await p.setViewportSize({ width: 390, height: 840 });
  await p.screenshot({
    path: join(process.env.AURA_STATE_DIR, "mobile-real.png"),
  });
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
  await p.fill(
    "#source",
    Array.from({ length: 10 }, (_, i) => "Step number " + i).join("\n"),
  );
  await click("create");
  await click("test");
  for (let i = 0; i < 8; i++) {
    await p.fill("#answer", "Step number " + i);
    await click("check");
    await click("hit");
  }
  assert.match(await p.innerText(".phase"), /Set 2/);
  await click("Studio");
  await click("continue");
  assert.match(await p.innerText(".phase"), /Set 2/);
  await click("Studio");
  await p.locator(".tile").first().click();
  await p.selectOption("#batch", "1");
  await click("learn");
  await p.getByText("Step number 8", { exact: true }).waitFor();
  await click("Studio");
  const stream =
    "BT /F1 12 Tf 20 100 Td (The force equals mass times acceleration.) Tj 0 -20 Td (Use standard SI units.) Tj ET";
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 150] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream",
  ];
  let pdf = "%PDF-1.4\n",
    xref = "xref\n0 6\n0000000000 65535 f \n";
  objs.forEach((o, i) => {
    xref += String(pdf.length).padStart(10, "0") + " 00000 n \n";
    pdf += i + 1 + " 0 obj\n" + o + "\nendobj\n";
  });
  pdf +=
    xref +
    "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" +
    pdf.length +
    "\n%%EOF";
  const pdfFile = {
    name: "test.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(pdf),
  };
  const imageFile = {
    name: "photo.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2FYAAAAASUVORK5CYII=",
      "base64",
    ),
  };
  await p.fill("#source", "Keep this prompt");
  await p.locator("#filePicker").setInputFiles([
    pdfFile,
    imageFile,
    {
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Notes text"),
    },
    {
      name: "recording.wav",
      mimeType: "audio/wav",
      buffer: Buffer.alloc(96),
    },
  ]);
  await p.locator(".fileRow").nth(3).waitFor();
  await click("note");
  await p.fill("#noteText", "Second passage");
  await click("saveNote:-1");
  assert.equal(await p.inputValue("#source"), "Keep this prompt");
  await p.locator('#count[data-saved="yes"]').waitFor();
  assert.equal(await p.locator(".fileRow").count(), 5);
  await p.reload();
  await p.locator(".fileRow").nth(4).waitFor();
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
  await p.screenshot({
    path: join(process.env.AURA_STATE_DIR, "aura-materials.png"),
    fullPage: true,
  });
  await click("preview:0");
  await p.getByText("1 / 1", { exact: true }).waitFor();
  await click("close");
  await click("preview:3");
  await p.locator("audio").waitFor();
  await click("close");
  await click("detach:3");
  await click("create");
  await p.locator(".materials summary").click();
  await click("resource:2");
  await p
    .locator("#fileView")
    .getByText("Notes text", { exact: true })
    .waitFor();
  await click("close");
  await click("coverage");
  await p.getByText("Original text", { exact: true }).click();
  assert(
    (await p.locator("details .content").last().innerText()).includes(
      "mass times acceleration",
    ),
  );
  await click("Studio");
  const long = "ab ".repeat(31000) + "Last line";
  await p.fill("#source", long);
  await p.locator('#count[data-saved="yes"]').waitFor();
  await p.reload();
  await p.waitForSelector("#source");
  assert.equal(await p.inputValue("#source"), long);
  await click("create");
  await click("coverage");
  await p.locator("details summary").last().click();
  assert.equal(await p.locator("details .content").last().textContent(), long);
  await click("Studio");
  await p.fill("#source", "");
  await p.setViewportSize({ width: 1280, height: 850 });
  await click("City");
  await click("building:2");
  await click("spot:1");
  await click("reveal");
  await click("story");
  await p.fill("#custom", "Cut the shelf in two");
  await click("storySave:1");
  await p.getByText("Cut the shelf in two").waitFor();
  await click("walk");
  await p.getByText(/Room 1 · Door/).waitFor();
  await click("Studio");
  await click("Lab");
  await click("binary");
  await click("traceNext");
  await click("chain");
  await click("exampleChain");
  await p.locator('[data-var="F"]').fill("6");
  assert.equal(await p.locator("#outputs strong").first().textContent(), "3");
  assert.equal(await p.locator(".changed").count(), 3);
  await p.fill("#system", "a=b+1\nb=a-1");
  await click("solveChain");
  assert.match(await p.innerText("#chainResult"), /Circular/);
  await click("preset:1");
  await click("play");
  await click("play");
  await p.fill("#before", "(x+1)^2");
  await p.fill("#after", "x^2+2*x+1");
  await click("verify");
  assert.match(await p.innerText("#verdict"), /Verified/);
  await p.fill("#after", "x^2+1");
  await click("verify");
  assert.match(await p.innerText("#verdict"), /Different/);
  await p.fill("#after", "1/x");
  await click("verify");
  assert.match(await p.innerText("#verdict"), /Outside/);
  await click("Studio");
  await p.fill("#source", "2*x + 6 = 10\n2*x = 4\nx = 2");
  await click("mode:1");
  await click("create");
  await click("map");
  await p
    .getByText(/Verified polynomial/)
    .first()
    .waitFor();
  await click("deps:2");
  await p.fill("#custom", "1,2");
  await click("depsSave:2");
  await click("sets");
  await click("path");
  await click("adaptive");
  await click("next");
  await click("next");
  await click("next");
  await p.fill("#answer", "x=2");
  await click("check");
  await p.getByText(/Verified equivalent/).waitFor();
  await click("hit");
  await click("Studio");
  await p.locator(".tile").first().click();
  await click("coverage");
  await click("section:0");
  await click("Studio");
  await p.locator(".tile").first().click();
  await click("full");
  await p.fill("#whole", "2*x + 6 = 10\n2*x = 4\nx = 3");
  await click("compareAll");
  await p.getByText(/First difference at line 3/).waitFor();
  await p.fill("#whole", "2*x + 6 = 10\n2*x = 4\nx = 2");
  await click("compareAll");
  await p.getByText(/Exact match across/).waitFor();
  await click("sets");
  await click("rebuild");
  for (let i = 0; i < 3; i++) await click("pick:" + i);
  await click("sequenceCheck");
  await p.getByText("Correct order").waitFor();
  await click("sets");
  await click("exam");
  await click("startPaper");
  assert.equal(await p.locator("#timer").count(), 0);
  await click("finishPaper");
  await click("score");
  await click("Progress");
  await p.getByText("Estimated recall without review").waitFor();
  await click("Review");
  await click("reviewNow");
  await click("Studio");
  await click("settings");
  await p.waitForSelector("dialog");
  const login = await p.evaluate(
    async () =>
      await (
        await fetch("/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        })
      ).json(),
  );
  assert.equal(
    new URL(login.url).searchParams.get("code_challenge_method"),
    "S256",
  );
  await p.evaluate(() => sessionStorage.setItem("pendingLogin", "openai"));
  await p.goto("http://127.0.0.1:13971/auth/callback?state=invalid");
  await p.getByText("AI connection unavailable").waitFor();
  await p.route("**/status", (r) =>
    r.fulfill({ json: { chatPaired: true, enabled: true, signed: true } }),
  );
  await p.route("**/models", (r) =>
    r.fulfill({ json: { models: [["mock", "Mock"]] } }),
  );
  await p.route("**/generate", (r) =>
    r.fulfill({
      json: {
        title: "Circuit",
        solution: "I=V/R",
        checks: "Units checked",
        limitations: "Ideal resistor",
        simulation: { formula: "I=V/R", note: "Use positive resistance." },
        cards: [
          {
            q: "What is current?",
            a: "I=V/R",
            why: "Ohm law",
            cue: "Flow",
            story: "A river",
            transfer: "Water flow",
            exam: "State the relationship",
            rubric: "Correct formula",
            requires: [],
          },
        ],
      },
    }),
  );
  await p.goto("http://127.0.0.1:13971");
  await click("settings");
  await click("openai");
  await p.getByText("Auto feedback off", { exact: true }).waitFor();
  await click("autoCoach:openai");
  await click("ai");
  await p.screenshot({
    path: join(process.env.AURA_STATE_DIR, "desk-mobile.png"),
  });
  await click("tutor");
  await p.fill("#question", "Hint");
  await click("ask");
  await p.getByText("Try subtracting six.").waitFor();
  await p.fill("#question", "Hint");
  await click("ask");
  await p.getByText(/Reused a previous/).waitFor();
  assert.equal(calls, 1);
  await click("close");
  // Six padded PDFs exercise the same extraction path as a large chapter bundle.
  const chapter = pdf;
  const padded = chapter
    .replace("xref\n0 6", " ".repeat(1700000) + "xref\n0 6")
    .replace(
      "startxref\n" + chapter.indexOf("xref"),
      "startxref\n" + (chapter.indexOf("xref") + 1700000),
    );
  await p.locator("#filePicker").setInputFiles(
    Array.from({ length: 6 }, (_, i) => ({
      ...pdfFile,
      name: "Unit" + i + ".pdf",
      buffer: Buffer.from(padded),
    })),
  );
  await p.locator(".fileRow").nth(5).waitFor();
  const bundle = p.waitForRequest("**/generate", { timeout: 15000 });
  await click("create");
  const bundleBody = (await bundle).postDataJSON();
  assert.equal(bundleBody.source.match(/mass times acceleration/g)?.length, 6);
  assert.equal(bundleBody.files.length, 0);
  await p.locator(".materials summary").click();
  assert.equal(await p.locator(".materials .fileRow").count(), 6);
  await click("resource:0");
  const pageJob = p.waitForRequest("**/generate");
  await p.locator("#teachPage").click();
  assert.match(
    (await pageJob).postDataJSON().files[0].data,
    /^data:image\/png/,
  );
  await p.locator("#chapter-1").waitFor();
  assert.equal(await p.locator(".materials .fileRow").count(), 7);
  await click("Studio");
  await p.fill("#source", "Ohm law");
  await p.locator("#filePicker").setInputFiles([
    pdfFile,
    imageFile,
    {
      name: "extra.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("An attached text file"),
    },
  ]);
  const generated = p.waitForRequest((req) => req.url().endsWith("/generate"));

  await click("create");
  await p.getByText("Units checked").waitFor();
  const sent = (await generated).postDataJSON();
  assert.equal(sent.source, "Ohm law");
  assert.equal(sent.files.length, 3);
  assert.equal(
    sent.files[0].data.split(",")[1],
    pdfFile.buffer.toString("base64"),
  );
  await click("guide:audit");
  await p
    .locator(".guideText")
    .filter({ hasText: "Try subtracting six." })
    .waitFor();
  await p.locator("#account").waitFor();
  await click("lab");
  await p.getByText("Use positive resistance.").waitFor();
  await click("sets");
  await click("learn");
  await p.screenshot({
    path: join(process.env.AURA_STATE_DIR, "desk-focus.png"),
  });
  await click("guide:explain");
  await p
    .locator(".guideText")
    .filter({ hasText: "Try subtracting six." })
    .waitFor();
  await click("next");
  await p.fill("#answer", "I=V/R");
  await click("check");
  await click("hit");
  await p.locator('[data-act="followup"]').waitFor();
  await p.clock.install({ time: new Date(Date.now() + 86400000 * 2) });
  await click("Studio");
  await p.locator(".tile").first().click();
  await click("test");
  await p.fill("#answer", "I=V/R");
  await click("check");
  await p.clock.fastForward(120000);
  await click("hit");
  const history = await events();
  assert(history.at(-1).route && history.at(-1).later);
  assert(history.at(-1).seconds < 120);
  await click("again");
  await p.fill("#answer", "I=V/R");
  await click("check");
  await click("hit");
  assert.equal((await events()).at(-1).route, null);
  const before = calls;
  await click("Studio");
  await p.locator(".tile").first().click();
  await click("test");
  await p.fill("#answer", "I=V*R");
  await click("check");
  await p
    .locator(".guideText")
    .filter({ hasText: "Try subtracting six." })
    .waitFor();
  assert.equal(calls, before + 1);
  await click("guide:feedback");
  await click("Studio");
  await click("continue");
  assert(await p.locator("#answer").evaluate((el) => el.readOnly));
  assert.equal(calls, before + 1);
  await click("miss");
  await click("guide:nudge");
  await p
    .locator(".guideText")
    .filter({ hasText: "Try subtracting six." })
    .waitFor();
  await click("check");
  assert.equal(await p.locator('[data-act="hit"]').count(), 0);
  await click("Studio");
  await p.locator(".tile").first().click();
  await click("exam");
  await p.fill("#duration", "1");
  await click("startPaper");
  await p.locator(".response").first().fill("My answer");
  await p.clock.fastForward(125000);
  assert.equal(await p.locator(".response").first().inputValue(), "My answer");
  await p.locator(".response").first().fill("Revised answer");
  await click("finishPaper");
  await p.getByText("Revised answer").waitFor();
  await click("score");
  await click("sets");
  await p.locator(".papers > summary").click();
  await p.locator(".papers details summary").first().click();
  await p.locator(".papers").getByText("Revised answer").waitFor();
  const requests = [];
  p.on("request", (r) => {
    if (/\/(login|status|models|gemini-models|generate|tutor)$/.test(r.url()))
      requests.push(r.url());
  });
  for (const path of ["", "connect", "?learn", "?connected", "?failed"]) {
    await p.goto("http://127.0.0.1:13971/" + path);
    await p
      .locator('[data-act="engine"]')
      .filter({ hasText: "Local mode" })
      .waitFor();
    assert.equal(await p.locator("dialog[open]").count(), 0);
    assert.doesNotMatch(
      await p.locator("body").innerText(),
      /ChatGPT|Gemini|Antigravity/,
    );
  }
  await click("settings");
  assert.deepEqual(requests, []);
  await p.route("**/status", (r) =>
    r.fulfill({
      json: {
        chatPaired: true,
        enabled: true,
        signed: true,
        acp: { available: true, paired: true },
      },
    }),
  );
  await p.route("**/gemini-models", (r) =>
    r.fulfill({ json: { models: [["antigravity-acp:mock", "Gemini test"]] } }),
  );
  await click("google");
  await p.getByText("Auto feedback off", { exact: true }).waitFor();
  await click("acp");
  await p
    .locator('[data-act="engine"]')
    .filter({ hasText: "Gemini" })
    .waitFor();
  assert.deepEqual(
    requests.map((u) => new URL(u).pathname),
    ["/status", "/gemini-models"],
  );
  await p.reload();
  await p
    .locator('[data-act="engine"]')
    .filter({ hasText: "Local mode" })
    .waitFor();
  await p.evaluate(() => sessionStorage.setItem("pendingLogin", "openai"));
  await p.goto("http://127.0.0.1:13971/?connected");
  await click("ai");
  await p
    .locator('[data-act="engine"]')
    .filter({ hasText: "ChatGPT plan" })
    .waitFor();
  await p.route("**/status", (r) =>
    r.fulfill({ json: { chatPaired: true, enabled: false, signed: false } }),
  );
  await p.route("https://auth.openai.com/**", (r) =>
    r.fulfill({ body: "Login redirect" }),
  );
  await p.goto("http://127.0.0.1:13971/connect");
  await click("settings");
  await click("openai");
  await click("login");
  await p.waitForURL("https://auth.openai.com/api/accounts/authorize**");
  assert.equal(
    new URL(p.url()).searchParams.get("redirect_uri"),
    "http://127.0.0.1:13971/auth/callback",
  );
  assert.deepEqual(errors, []);
  console.log("Passed");
} finally {
  await browser.close();
}
