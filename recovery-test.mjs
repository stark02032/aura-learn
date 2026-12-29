import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(8000);
  const errors = [];
  p.on("pageerror", (e) => {
    console.error(e);
    errors.push(e);
  });
  const click = (a) =>
    p
      .locator('[data-act="' + a + '"]:visible')
      .first()
      .click();
  if (process.env.PREVIEW)
    await p.route("**/app.js", (r) =>
      r.fulfill({ path: "public/app.js", contentType: "text/javascript" }),
    );
  for (const [path, json] of Object.entries({
    status: { chatPaired: true, enabled: true, signed: true },
    models: { models: [["test", "Test"]] },
    tutor: { text: "Remember the units." },
    transcribe: { text: "Check the transcript." },
  }))
    await p.route("**/" + path, (r) => r.fulfill({ json }));
  await p.route("**/import-link", (r) =>
    r.fulfill({
      headers: {
        "X-Aura-File": encodeURIComponent(
          JSON.stringify({ name: "page.txt", type: "text/plain" }),
        ),
      },
      body: "Study text",
    }),
  );
  const received = [];
  let fail = true,
    block = false,
    oversize = false;
  await p.route("**/generate", async (r) => {
    const body = r.request().postDataJSON();
    const i = Number(body.learner.currentPart.split(" ")[0]);
    received.push(i);
    if (block) return;
    if (oversize) {
      oversize = false;
      return r.fulfill({ json: { error: "too large", split: true } });
    }
    if (fail && i === 2) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      return r.fulfill({ json: { error: "DNS unavailable" } });
    }
    if (fail && i > 2) return;
    const result = {
      title: "Lesson " + i,
      foundation: "Prerequisite " + i,
      example: "Example " + i,
      simulation: { formula: "I=V/R", note: "Model " + i },
      solution: "Worked example " + i,
      cards: [{ q: "Q" + i, a: "Answer " + i, why: "Reason", cue: "Cue" }],
    };
    return r.fulfill({
      contentType: "application/x-ndjson",
      body:
        JSON.stringify({ progress: "Connected" }) +
        "\n" +
        JSON.stringify({ result }) +
        "\n",
    });
  });
  async function chooseAI() {
    await click("settings");
    await click("openai");
    await click("ai");
  }
  await p.goto("http://127.0.0.1:13971/");
  await chooseAI();
  await click("links");
  await p.fill("#urls", "https://example.com");
  await click("importLinks");
  await p.locator(".sourceLink").waitFor();
  await click("detach:0");
  await p.locator("#filePicker").setInputFiles({
    name: "lecture.wav",
    mimeType: "audio/wav",
    buffer: Buffer.alloc(20),
  });
  await click("transcribe:0");
  await click("speech:0");
  await p.fill("#transcript", "Edited transcript");
  await click("attachTranscript");
  await click("preview:1");
  await p.waitForFunction(
    () => document.querySelector("#noteText")?.value === "Edited transcript",
  );
  await click("close");
  await click("detach:1");
  await click("detach:0");
  const text = "mass ".repeat(28000);
  await p.fill("#source", text);
  await p.locator('#count[data-saved="yes"]').waitFor();
  await click("create");
  await p.getByText(/DNS unavailable.*1 of 8/).waitFor();
  assert.deepEqual(received.slice().sort(), [1, 2, 3]);
  fail = false;
  await p.reload();
  await chooseAI();
  assert.equal(await p.inputValue("#source"), text);
  await p.getByText("Study saved parts", { exact: true }).click();
  await p
    .locator(".earlyBody")
    .getByText("Worked example 1", { exact: true })
    .waitFor();
  await p.locator(".earlyBody summary").first().click();
  await p
    .locator(".earlyBody")
    .getByText("Answer 1", { exact: true })
    .waitFor();
  assert.equal(received.length, 3);
  await click("close");
  await click("create");
  await p.locator(".savedAI").waitFor();
  assert.equal(received.filter((i) => i === 1).length, 1);
  assert.equal(received.filter((i) => i === 8).length, 1);
  assert.equal(await p.locator(".chapter").count(), 8);
  await p.selectOption("#chapterSelect", "7");
  await p
    .locator("#chapter-7")
    .getByText("Prerequisite 8", { exact: true })
    .waitFor();
  await click("simulatePart:7");
  await p.getByText("Model 8", { exact: true }).waitFor();
  await click("sets");
  await p.selectOption("#chapterSelect", "7");
  await click("deepen:7");
  await p.locator("#chapter-8").waitFor();
  assert.equal(await p.locator(".chapter").count(), 9);
  await click("quizPart:8");
  await p.locator("#answer").waitFor();
  await click("Studio");
  await p.locator(".tile").first().click();
  await click("tutor");
  await p.fill("#question", "What to remember?");
  await click("ask");
  await p.locator("#thread").getByText("Remember the units.").waitFor();
  await click("close");
  await p.reload();
  await chooseAI();
  await p.locator(".tile").first().click();
  assert.equal(await p.locator(".chapter").count(), 9);
  await click("tutor");
  await p.locator("#thread").getByText("Remember the units.").waitFor();
  await click("close");
  await click("Studio");
  await click("deck:1");
  await click("tutor");
  assert.equal(await p.innerText("#thread"), "");
  await click("close");
  await click("Studio");
  block = true;
  for (const action of ["escape", "cancelGen"]) {
    await p.fill("#source", "cancel test " + action);
    const waiting = p.waitForRequest("**/generate");
    await click("create");
    await waiting;
    if (action === "escape") await p.keyboard.press("Escape");
    else await click(action);
    await p.locator("dialog").waitFor({ state: "hidden" });
    assert.match(await p.inputValue("#source"), /cancel test/);
  }
  block = false;
  oversize = true;
  await p.fill("#source", "abc ".repeat(2000));
  const n = received.length;
  await click("create");
  await p.locator(".savedAI").waitFor();
  assert.equal(received.length - n, 3);
  assert.equal(await p.locator(".chapter").count(), 2);
  await click("Studio");
  // Simulate the 22-part PDF workload with the legacy cache and one delayed part.
  const large = "unit ".repeat(78000);
  await p.fill("#source", large);
  await p.locator('#count[data-saved="yes"]').waitFor();
  const originalCount = received.length;
  let release;
  const hold = new Promise((resolve) => (release = resolve));
  let pending = false;
  await p.route("**/generate", async (r) => {
    const body = r.request().postDataJSON();
    assert.equal(body.learner.studyGoal, undefined);
    const i = Number(body.learner.currentPart.split(" ")[0]);
    received.push(i);
    if (!pending && ![1, 2, 3, 4, 5, 7].includes(i)) return;
    if (pending && i === 6) await hold;
    return r.fulfill({
      json: {
        title: "Unit " + i,
        solution: "Teach unit " + i,
        cards: [
          { q: "Question " + i, a: "Answer " + i, why: "Reason", cue: "Hint" },
        ],
      },
    });
  });
  await click("create");
  await p.getByText(/6 of 22 parts ready/).waitFor();
  await click("cancelGen");
  await p.evaluate(async () => {
    const db = await new Promise((resolve) => {
      const req = indexedDB.open("AuraLearn");
      req.onsuccess = () => resolve(req.result);
    });
    const tx = db.transaction("library", "readwrite");
    const req = tx
      .objectStore("library")
      .openCursor(IDBKeyRange.bound("generation:", "generation:\\uffff"));
    req.onsuccess = () => {
      const cur = req.result;
      if (cur) {
        const { key, parts } = cur.value;
        cur.update({ key, parts });
        cur.continue();
      }
    };
    await new Promise((resolve) => (tx.oncomplete = resolve));
  });
  await p.reload();
  await chooseAI();
  await p.getByText("Study saved parts", { exact: true }).click();
  await p.selectOption(".earlyNav select", "6");
  await p.getByText("Teach unit 7", { exact: true }).waitFor();
  await click("close");
  pending = true;
  const restart = received.length;
  await click("create");
  await p.getByText(/21 of 22 parts ready/).waitFor();
  await p.selectOption(".earlyNav select", "6");
  await p.getByText("Teach unit 7", { exact: true }).waitFor();
  assert.equal(received.length - restart, 16);
  assert(!received.slice(restart).some((i) => [1, 2, 3, 4, 5, 7].includes(i)));
  release();
  await p.locator("#chapter-21").waitFor();
  assert.equal(await p.locator(".chapter").count(), 22);
  console.log(
    "Passed legacy 6/22, offline reading, live study, 16 remaining requests and ordered merge",
  );
  await click("Studio");
  const checks = [];
  await p.route("**/generate", (r) => {
    const { learner } = r.request().postDataJSON();
    const second = !!learner.missingTopics;
    checks.push(learner.missingTopics);
    const missing = {
      topic: "Circuits",
      name: "Power equation",
      kind: "Formula",
      steps: second ? [1] : [],
      gap: second ? "" : "Missing proof",
    };
    return r.fulfill({
      json: {
        title: second ? "Power" : "Circuit theory",
        solution: second ? "Power derivation" : "Resistance lesson",
        cards: [
          {
            q: second ? "Power?" : "Resistance?",
            a: second ? "P=VI" : "R=V/I",
            why: "Explanation",
            cue: "Cue",
          },
        ],
        syllabus: second
          ? [missing]
          : [
              {
                topic: "Circuits",
                name: "Resistance",
                kind: "Concept",
                steps: [1],
              },
              missing,
            ],
      },
    });
  });
  await p.fill("#source", "Teach circuits and power");
  await click("create");
  await p.locator("#chapter-1").waitFor();
  assert.equal(checks.length, 2);
  assert.equal(checks[1][0].name, "Power equation");
  await p.locator(".syllabus summary").click();
  await p.selectOption("#topicKind", "Formula");
  assert.equal(await p.locator(".topicItem").count(), 1);
  await p.fill("#topicQuery", "P=VI");
  await p.locator("#testMatches").click();
  await p.locator("#answer").fill("P=VI");
  await click("check");
  await click("hit");
  await click("Studio");
  await p.locator(".tile").first().click();
  await p.locator(".attempts summary").first().click();
  await p.locator("#attemptRows summary").first().click();
  assert.equal(await p.innerText("#attemptRows .hint"), "P=VI");
  await click("exam");
  await click("startPaper");
  await p.locator(".response").first().fill("Unsubmitted answer");
  await click("Studio");
  await p.reload();
  await chooseAI();
  await p.locator(".tile").first().click();
  await click("resumePaper");
  assert.equal(
    await p.locator(".response").first().inputValue(),
    "Unsubmitted answer",
  );
  console.log(
    "Passed automatic subtopic supplement, formula practice, session history and draft paper restore",
  );
  await click("sets");
  await click("addChapter");
  await p.fill("#source", "Teach impedance");
  await p.locator('#count[data-saved="yes"]').waitFor();
  await p.reload();
  await chooseAI();
  await p.getByText("Adding to Circuit theory").waitFor();
  await p.route("**/generate", (r) =>
    r.fulfill({
      json: {
        title: "Impedance",
        solution: "Teach reactance",
        cards: [
          {
            q: "Define impedance",
            a: "Z",
            why: "Complex resistance",
            cue: "Z",
          },
        ],
      },
    }),
  );
  await click("create");
  await p.locator("#chapter-2").getByText("Teach reactance").waitFor();
  assert.equal(await p.innerText(".study h2.content"), "Circuit theory");
  assert.equal(await p.locator(".chapter").count(), 3);
  await p.locator(".cardReference summary").last().click();
  await p
    .locator(".cardReference")
    .last()
    .getByText("Complex resistance")
    .waitFor();
  await click("resumePaper");
  assert.equal(
    await p.locator(".response").first().inputValue(),
    "Unsubmitted answer",
  );
  console.log(
    "Passed destination restore, adding a chapter and preserving earlier work",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Passed imports, transcript editing, eight-part failure/resume, tutor persistence, lesson isolation, cancellation and size fallback",
  );
} finally {
  await browser.close();
}
