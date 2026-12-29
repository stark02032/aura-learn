const $ = (s) => document.querySelector(s),
  main = $("main"),
  modal = $("dialog");
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const math = (x) =>
  x
    .split(/(\$[^$\n]+\$)/g)
    .map((s, i) =>
      i % 2
        ? katex.renderToString(s.slice(1, -1), {
            throwOnError: false,
            maxExpand: 300,
            maxSize: 10,
          })
        : esc(s),
    )
    .join("");
const icon = (name) => `<i data-lucide="${name}"></i>`;
const btn = (act, text, ic = "", cls = "") =>
  `<button data-act="${act}" class="${cls}">${ic ? icon(ic) : ""}${text}</button>`;
const paint = () => lucide.createIcons();
function pop(title, body, buttons = btn("close", "Got it", "", "primary")) {
  modal.innerHTML = `<h2>${esc(title)}</h2><p>${body}</p><div class="line">${buttons}</div>`;
  modal.showModal();
  paint();
}
async function api(path, data = {}, signal) {
  const res = await fetch("/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal,
  });
  const result = await res.json();
  if (result.error) throw Error(result.error);
  return result;
}
const modes = ["Understand", "Derive", "Exact recall", "GTU exam"];
const examples = [
  [
    "Physics",
    "Kinematics",
    1,
    [
      [
        "Define constant acceleration.",
        "$a=(v-u)/t$",
        "Velocity changes at a steady rate over time t.",
        "Slope of a velocity–time graph.",
      ],
      [
        "Make final velocity the subject.",
        "$v=u+at$",
        "Multiply by t and add the starting velocity u.",
        "Start + change.",
      ],
      [
        "Find displacement from the graph.",
        "$s=ut+\\frac{1}{2}at^2$",
        "The area is a rectangle of height u plus a triangle of height at, each with width t.",
        "Rectangle + triangle.",
      ],
    ],
  ],
  [
    "Mathematics",
    "Integration by parts",
    1,
    [
      [
        "Start from the product rule.",
        "$d(uv)=u\\,dv+v\\,du$",
        "Differentiate one factor at a time.",
        "Two terms trade roles.",
      ],
      [
        "Isolate the first term.",
        "$u\\,dv=d(uv)-v\\,du$",
        "Subtract the second term from each side.",
        "Move and change sign.",
      ],
      [
        "Integrate both sides.",
        "$\\int u\\,dv=uv-\\int v\\,du$",
        "The integral of a differential recovers the product up to a constant.",
        "Product minus swapped integral.",
      ],
      [
        "Apply the rule to $\\int xe^x dx$.",
        "$xe^x-e^x+C$",
        "Choose u = x and dv = eˣ dx so du = dx and v = eˣ.",
        "Differentiate x away.",
      ],
    ],
  ],
  [
    "Computer science",
    "Binary search",
    0,
    [
      [
        "What condition allows binary search?",
        "The data must be sorted by the search key.",
        "The comparison at the midpoint must rule out a whole region.",
        "Think of a dictionary.",
      ],
      [
        "In ascending order, what if the midpoint value is too small?",
        "Set low = mid + 1.",
        "All values to the left are also too small.",
        "Keep the right half.",
      ],
      [
        "What is the worst-case time for a sorted array?",
        "$O(\\log n)$",
        "Each comparison roughly halves the remaining range.",
        "Count the halvings.",
      ],
    ],
  ],
].map(([subject, title, m, cards], id) => ({
  subject,
  title,
  id,
  mode: modes[m],
  cards: cards.map(([q, a, why, cue]) => ({ q, a, why, cue })),
}));
let db = (await getValue("sessions")) ||
  JSON.parse(localStorage.aura || "null") || {
    decks: examples,
    events: [],
  };
const save = () => {
  const transaction = storeValue("sessions", db);
  transaction.catch(warning);
  return transaction;
};
if (localStorage.aura) {
  await save();
  localStorage.removeItem("aura");
}
const checkpoints = (await getValue("positions")) || {};
if (localStorage.checkpoint) {
  const old = JSON.parse(localStorage.checkpoint);
  rememberPlace(old);
  await storeValue("positions", checkpoints);
  localStorage.removeItem("checkpoint");
}
const due = () =>
  db.decks
    .flatMap((d) =>
      d.cards.filter((c) => c.due <= Date.now()).map((c) => ({ c, d })),
    )
    .sort((a, b) => a.c.due - b.c.due);
let page = "Studio",
  mode = localStorage.mode || modes[0],
  source = savedDraft?.source ?? localStorage.draft ?? "",
  model = "",
  cloud = false;
function nav() {
  $("nav").innerHTML = [
    "Studio",
    "Library",
    "Review",
    "Progress",
    "City",
    "Lab",
  ]
    .map((n, i) =>
      btn(
        n,
        [
          "Home",
          "Library",
          "Review",
          "Progress",
          "Memory city",
          "Simulation lab",
        ][i],
        [
          "panels-top-left",
          "library-big",
          "layers",
          "chart-no-axes-column",
          "castle",
          "activity",
        ][i],
        n === page ? "active" : "",
      ),
    )
    .join("");
  $("#account").innerHTML =
    (cloud ? btn("tutor", "AI tutor", "sparkles", "primary") : "") +
    btn("preferences", "Study memory", "brain") +
    btn("exportData", "Export data", "download") +
    btn("settings", "AI settings", "settings-2") +
    (cloud && !isGemini(model)
      ? `<small>Using ChatGPT plan · ${manageUsage()}</small>`
      : "");
}
function art(type) {
  let shapes = "",
    color = ["#266950", "#8a5628", "#545693", "#cef590"][type];
  for (let i = 0; i < (type === 3 ? 78 : 30); i++) {
    const a = (i * Math.PI) / 39;
    if (type === 3)
      shapes += `<ellipse cx="${150 + 69 * Math.cos(a)}" cy="${85 + 32 * Math.sin(a * 2)}" rx="52" ry="39" transform="rotate(${(a * 180) / Math.PI} ${150 + 69 * Math.cos(a)} ${85 + 32 * Math.sin(a * 2)})"/>`;
    if (type === 0)
      shapes += `<ellipse cx="150" cy="60" rx="99" ry="31" transform="rotate(${i * 4 - 69} 150 60)"/>`;
    if (type === 1)
      shapes += `<path d="M-10 ${106 + i * 2} C80 ${-190 + i * 10} 185 ${290 - i * 3} 310 ${i * 5 - 42}"/>`;
    if (type === 2)
      shapes += `<rect x="${45 + i * 4}" y="18" width="84" height="84" rx="7" transform="rotate(${i * 3} ${87 + i * 4} 60)"/>`;
  }
  return `<svg class="art" viewBox="0 0 300 ${type === 3 ? 170 : 120}" preserveAspectRatio="${type === 3 ? "xMidYMid meet" : "xMidYMid slice"}" aria-hidden="true"><g fill="none" stroke="${color}" stroke-width="0.85" opacity=".85">${shapes}</g></svg>`;
}
function tiles(decks) {
  return `<div class="tiles">${decks.map((d) => `<button class="tile" data-act="deck:${d.id}"><div class="cover" style="background:${["#d2e8d6", "#fae4bd", "#e0def6"][d.id % 3]}">${art(d.id % 3)}</div><article><div class="eyebrow">${esc(d.subject)}</div><h3>${esc(d.title)}</h3><div class="row"><small>${d.cards.length} steps · ${d.mode}</small>${icon("arrow-up-right")}</div></article></button>`).join("")}</div>`;
}
function draw() {
  nav();
  const n = due().length,
    events = db.events,
    hits = events.filter((e) => e.ok).length;
  const head = (title, sub) =>
    `<header><div><h1>${title}</h1><p>${sub}</p></div><div class="date">${icon("calendar-days")}${new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</div></header>`;
  if (page === "City") city();
  if (page === "Lab") {
    deck = deck || db.decks[0];
    lab();
  }
  if (page === "Studio") {
    const owner = db.decks.find((d) => d.id === destination);
    if (!owner) destination = undefined;
    main.innerHTML =
      deskHeader() +
      banner() +
      `
 <div id="unfinished"></div><div class="grid"><section class="panel composer"><div class="line">${icon("sparkles")}<h3>What do you want to learn?</h3></div>
 ${owner ? '<div class="hint"><b>Adding to ' + esc(owner.title) + "</b><p>The current draft, new files and matching draft chat will join this session. Existing chapters stay in place.</p>" + btn("separate", "Use a new session", "", "outline") + "</div>" : ""}
 <textarea id="source" placeholder="${cloud ? "Ask a question, paste your notes or drop in a derivation…" : "Paste notes, a formula or a derivation…"}">${esc(source)}</textarea>
 <div class="row attach"><div class="line">${btn("upload", "Add files", "paperclip")}${btn("note", "Add note", "notebook-pen")}${btn("links", "Add link", "link")}</div><small id="count">${source.length.toLocaleString()} characters</small></div><div id="tray" aria-live="polite"></div>
 <div class="line">${owner ? "<small>Session mode · " + esc(owner.mode) + "</small>" : modes.map((m, i) => btn("mode:" + i, m, ["lightbulb", "sigma", "scan-text", "graduation-cap"][i], "chip " + (mode === m ? "on" : ""))).join("")}</div>
 <div class="row foot">${btn("engine", cloud ? (isGemini(model) ? "Gemini" : "ChatGPT plan") : "Local mode", cloud ? "sparkles" : "laptop", "outline")}${btn("create", (owner ? (cloud ? "Add AI chapter " : "Add local chapter ") : cloud ? "Learn with AI " : "Start learning ") + icon("arrow-right"), "", "primary")}</div></section>
 ${rhythm()}</div>
 <div class="row section"><h2>${db.decks.some((d) => d.id > 2) ? "Recent sessions" : "Try a sample"}</h2>${btn("Library", "View all " + icon("arrow-right"))}</div>${tiles(db.decks.slice(0, 6))}`;
    bindComposer();
    listPartials().catch(warning);
    $("#source").oninput = (e) => {
      source = e.target.value;
      saveDraft();
      $("#count").textContent = source.length.toLocaleString() + " characters";
    };
  }
  if (page === "Library")
    main.innerHTML =
      head("Library", "Your sessions and practice examples on this browser.") +
      tiles(db.decks) +
      `<div class="foot">${btn("Studio", "New session", "plus", "primary")}</div>`;
  if (page === "Review") {
    const upcoming = db.decks
      .flatMap((d) => d.cards.map((c) => ({ c, d })))
      .filter((x) => x.c.due)
      .sort((a, b) => a.c.due - b.c.due);
    main.innerHTML =
      head("Review", n + " steps due now") +
      (readCheckpoint("review")
        ? btn("continue:review", "Resume review", "play", "primary")
        : n
          ? btn("reviewNow", "Start review", "play", "primary")
          : btn("Library", "Practise a session", "library-big", "primary")) +
      `<div class="section"><h2>Schedule</h2></div>` +
      (upcoming
        .map(
          ({ c, d }) =>
            `<div class="panel"><small>${esc(d.title)} · ${new Date(c.due).toLocaleString()}</small><div>${math(c.q)}</div></div>`,
        )
        .join("") || "<p>Rate your first answer to schedule a review.</p>");
  }
  if (page === "Progress")
    main.innerHTML =
      head(
        "Progress",
        "Based on your ratings and exact matches in this browser.",
      ) +
      `<div class="tiles">${[
        ["Attempts", events.length],
        ["Recalled", hits],
        ["Due now", n],
      ]
        .map(
          ([l, v]) =>
            `<div class="panel"><small>${l}</small><h1>${v}</h1></div>`,
        )
        .join("")}</div><h2 class="section">Recall by method</h2>` +
      modes
        .map((m) => {
          const all = events.filter((e) => e.mode === m),
            later = all.filter((e) => e.later);
          return `<div class="panel"><h3>${m}</h3><p>${all.filter((e) => e.ok).length} / ${all.length} recalled · ${later.filter((e) => e.ok).length} / ${later.length} after at least a day · ${all.length ? Math.round(all.reduce((s, e) => s + e.seconds, 0) / all.length) + " s average" : "No attempts yet"}</p></div>`;
        })
        .join("");
  if (page === "Progress") main.innerHTML += dashboard();
  paint();
}

function currentDraft() {
  return { source, mode, cloud, items: [...attachments] };
}
function clearDraft() {
  localStorage.removeItem("draft");
  source = "";
  destination = undefined;
  attachments = [];
  saveDraft();
}
function localDeck(source, mode) {
  const lines = source
    .replace(/\r\n?/g, "\n")
    .split(/\n+/)
    .filter((x) => x.trim())
    .flatMap((x) => x.match(/[\s\S]{1,320}(?:\s|$)|[\s\S]{1,320}/gu) || []);
  const parts = lines
    .flatMap((x) =>
      x.length > 115 && mode !== "Exact recall"
        ? x.split(/(?<=[.!?])\s+/)
        : [x],
    )
    .filter((x) => x.trim());
  const cards = parts.map((a, i) => {
    const prev = parts[i - 1],
      at = a.search(/=|:| is | means | refers to /);
    let q = prev
      ? "What comes after “" + prev.slice(-100) + "”?"
      : "Reproduce the opening line from memory.";
    if (mode === "Derive" && prev)
      q = "Reconstruct the next step from\n" + prev;
    else if (at > 0 && mode !== "Exact recall")
      q =
        "Complete this statement\n" +
        a.slice(0, at) +
        a.slice(at).match(/^(?:=|:| is | means | refers to )/)[0] +
        " …";
    else if (mode !== "Exact recall" && a.trim().split(" ").length > 3)
      q = "Complete the idea\n" + a.split(" ").slice(0, 3).join(" ") + " …";
    if (mode === "GTU exam")
      q = "Practice question " + (i + 1) + " · Write the full answer. " + q;
    const cue = a.replace(
      /[\p{L}\p{N}]+/gu,
      (w) =>
        Array.from(w)[0] + "·".repeat(Math.min(9, Array.from(w).length - 1)),
    );
    let why = "";
    if (mode === "Derive" && prev && prev.includes("=") && a.includes("=")) {
      why = verdict(prev, a);
      if (compareMath(prev, a) === true) {
        const left = prev.split("=")[0].trim(),
          next = a.split("=")[0].trim();
        why +=
          " " +
          (next.length < left.length
            ? "Isolate " +
              next +
              " by applying inverse operations on both sides."
            : "Compare the expanded terms on each side.");
      }
    }
    return { q, a, why, cue };
  });
  return { title: parts[0].slice(0, 54), cards };
}
let batch = 0,
  deck,
  queue,
  index,
  attempts,
  start,
  responseSeconds,
  usedHint,
  missed,
  review;
function openDeck(d) {
  deck = d;
  batch = Math.max(0, Math.floor(d.cards.findIndex((c) => !c.last) / 8));
  main.innerHTML = `<section class="study"><div class="row">${btn("Library", "Library", "arrow-left")}${d.id > 2 ? btn("delete", "Delete", "trash-2") : ""}</div>
 <div class="panel"><div class="eyebrow">${d.subject} · ${d.mode}</div><h2 class="content">${esc(d.title)}</h2>
 <p>${d.cards.length} steps · ${d.subject === "Local notes" ? "Local prompts follow your text. Choose an AI model for explanations and new problems." : d.subject === "AI session" ? "Check generated steps against your source before memorising." : "Sample lesson"}</p>
 ${d.cards.length > 8 ? `<p>Start with <select id="batch" aria-label="Study set">${Array.from({ length: Math.ceil(d.cards.length / 8) }, (_, i) => `<option value="${i}" ${batch === i ? "selected" : ""}>Steps ${8 * i + 1}–${Math.min(8 * i + 8, d.cards.length)}</option>`).join("")}</select></p>` : ""}
 <div class="line foot">${readCheckpoint(d.id) ? btn("continue:" + d.id, "Resume saved step", "play", "primary") : ""}${btn("learn", "Study steps", "book-open", "primary")}${btn("test", "Test recall", "brain", "outline")}${d.source || d.attachments?.length ? btn("reuse", "Edit source", "pencil", "outline") : ""}${(d.source || d.attachments?.length) && cloud && d.cards.some((c) => c.misses) ? btn("focus", "Practice misses with AI", "sparkles", "outline") : ""}</div></div>
 ${d.id > 2 ? btn("addChapter", "Add material to this session", "plus", "outline") : ""} ${resources(d)}\n ${memoryPanel(d)}
 ${d.paperDraft ? btn("resumePaper", "Resume GTU paper", "graduation-cap", "outline") : ""} ${topicPanel(d)} ${studyHistory(d)} ${sessionBook(d)} ${paperArchive(d)}
 ${d.solution ? guideBox([["audit", "Check solution with AI"]]) : ""}
 ${toolsPanel()}
 ${d.cards.map((c, i) => `<details class="panel cardReference"><summary>${i + 1}. ${math(c.q)}</summary></details>`).join("")}</section>`;
  main.querySelectorAll(".cardReference").forEach((el, i) => {
    el.ontoggle = () => {
      if (!el.open || el.dataset.loaded) return;
      el.dataset.loaded = "1";
      const c = d.cards[i];
      el.insertAdjacentHTML(
        "beforeend",
        `<div class="content">${math(c.a)}</div><p>${math(c.why)}</p>${c.story ? `<div class="hint"><b>Memory story</b> · ${math(c.story)}</div>` : ""}${c.transfer ? `<p><b>Apply & transfer</b> · ${math(c.transfer)}</p>` : ""}${c.evidence ? `<div class="hint">From your input · ${esc(c.evidence)}</div>` : ""}`,
      );
    };
  });
  bindBook(d);
  bindTopics(d);
  bindStudyHistory(d);
  paint();
  scrollTo(0, 0);
}
function begin(kind) {
  resetClock();
  special = null;
  review = kind === "reviewNow";
  if ($("#batch")) batch = Number($("#batch").value);
  const all = review
    ? due()
    : deck.cards.slice(8 * batch).map((c) => ({ c, d: deck }));
  sessionResults = [];
  attempts = 0;
  missed = 0;
  index = 0;
  setFlow(all, review ? 12 : 8, kind === "learn" ? "learn" : "test");
}
function step(learn = false) {
  if (index >= queue.length) {
    if (learn) {
      index = 0;
      return step();
    }
    if (advanceRound()) return;
    stopClock();
    removePlace(review ? "review" : deck.id);
    main.innerHTML = finishView();
    scrollTo(0, 0);
    paint();
    return;
  }
  const { c, d } = queue[index];
  start = Date.now();
  usedHint = false;
  savePlace(learn);
  main.innerHTML = `<section class="study focusStudy">${roomHeader(learn)}<progress hidden value="${index + 1}" max="${queue.length}"></progress>
 <div class="panel"><div class="eyebrow">${learn ? "Learn" : review ? "Review" : "Recall"} · ${learn ? esc(d.title) : d.mode}</div>
 <h2 class="content">${math(learn ? c.q : specialPrompt(d, c))}</h2>
 ${
   learn
     ? `<div class="content">${math(c.a)}</div><p>${math(c.why)}</p>${chapterHelp(d, c)}${coaching(d, c)}${c.transfer ? `<p>Apply the idea · ${math(c.transfer)}</p>` : ""}${guideBox(
         [
           ["explain", "Teach this step"],
           ["simpler", "Simplify"],
           ["example", "New example"],
         ],
       )}<div class="row">${index ? btn("back", "Previous", "arrow-left") : "<span></span>"}${btn("next", index === queue.length - 1 ? "Test recall" : "Next step", "arrow-right", "primary")}</div>`
     : `<textarea id="answer" placeholder="Type your answer or recall it aloud…"></textarea><div id="result">${guideBox([["nudge", "AI hint"]], autoFeedback(d))}<div class="row">${btn("hint", "Show cue", "lightbulb")}${btn("check", "Check answer", "check", "primary")}</div></div>`
 }</div></section>`;
  paint();
  if ($("#answer")) $("#answer").oninput = updateCheckpoint;
  scrollTo(0, 0);
}
function check(restored = false) {
  const { c, d } = queue[index],
    input = $("#answer"),
    a = input.value;
  if (!restored)
    responseSeconds = Math.max(0, Math.round((Date.now() - start) / 1000));
  input.readOnly = true;
  updateCheckpoint();
  let i = 0;
  while (i < a.length && a[i] === c.a[i]) i++;
  const same = a === c.a;
  const exact = d.mode === "Exact recall";
  const verified =
    !same && !exact && a && /[=+*/^]/.test(c.a) && compareMath(a, c.a) === true;
  const analysis = verified
    ? '<div class="hint">Verified equivalent by polynomial comparison.</div>'
    : exact
      ? mistakes(c, a)
      : "";
  const diff =
    exact && !verified && !same && a
      ? `<div class="hint">First text difference at character ${i + 1}<br>Typed <del>${esc(JSON.stringify(a.slice(i, i + 25)))}</del><br>Expected <ins>${esc(JSON.stringify(c.a.slice(i, i + 25)))}</ins></div>`
      : "";
  $("#result").innerHTML =
    `<h3>${same ? "Exact match" : "Reference answer"}</h3><div class="content">${exact ? esc(c.a) : math(c.a)}</div>${contrast(c, d, a)}${analysis}${diff}<p>${math(c.why)}</p><div class="hint">${math(c.cue)}</div>
 ${guideBox([
   ["feedback", "Review my answer"],
   ["simpler", "Explain differently"],
   ["example", "New example"],
 ])}
 <small>${usedHint ? "Cued attempt · try again unaided." : exact ? "Exact recall includes punctuation and spacing." : "Judge meaning and assumptions yourself. Polynomial matches are marked separately."}</small><div class="line foot">${btn("miss", "Try again", "rotate-ccw", "outline")}${usedHint || (exact && !same) ? "" : btn("hit", "Recalled", "check", "primary")}</div>`;
  paint();
  if (!restored && autoFeedback(d) && !same && !verified && a.trim())
    void runGuide("feedback");
}
function rate(ok) {
  const { c, d } = queue[index];
  sessionResults.push({
    question: c.q,
    reference: c.a,
    recalled: ok,
    hint: usedHint,
    attempt: $("#answer")?.value,
  });
  (d.practiceLog ??= []).push({
    step: d.cards.indexOf(c),
    at: Date.now(),
    text: $("#answer")?.value,
    ok,
    hint: usedHint,
  });
  record(c, d, ok, responseSeconds, usedHint);
  if (!ok && d.mode !== "Exact recall" && !usedHint)
    c.error = "Revisit the reasoning";
  if (ok) {
    delete c.error;
    delete c.gap;
  }
  attempts++;
  if (!ok) {
    missed++;
    c.misses = (c.misses || 0) + 1;
    if (!queue[index].retry) queue.splice(index + 3, 0, { c, d, retry: true });
  }
  save();
  index++;
  step();
}
async function create(weak, options) {
  const {
    source: prompt,
    mode,
    cloud,
    parent,
    section,
    items = [],
  } = options || currentDraft();
  if (cloud && !model) return settings();
  if (
    !items.length &&
    /^https:\/\/\S+(?:\s+https:\/\/\S+)*$/i.test(prompt.trim())
  ) {
    linkDialog();
    $("#urls").value = prompt.trim().split(/\s+/).join("\n");
    return;
  }
  if (items.length)
    pop(
      "Preparing attachments",
      '<span id="readingFiles">Reading files…</span>',
      "",
    );
  const { text: source, files } = await material(
    prompt,
    items,
    cloud,
    mode === "Exact recall",
  );
  if (items.length) {
    if (!modal.open) return;
    modal.close();
    modal.replaceChildren();
  }
  if (!items.length && !cloud && !options && mode !== "Exact recall") {
    const match = db.decks.find(
      (d) => d.id <= 2 && d.title.toLowerCase() === source.trim().toLowerCase(),
    );
    if (match) return openDeck(match);
  }
  if (!source.trim() && !files.length)
    return pop(
      "Add study material",
      cloud
        ? "Enter a topic, question or passage."
        : "Paste a passage or the steps of a derivation. For a topic alone, choose a model in AI settings.",
    );
  if (
    !cloud &&
    source.trim().length < 3 &&
    mode !== "Exact recall" &&
    !source.includes("=")
  )
    return pop(
      "Add more detail",
      "Local mode needs the actual material to practise. Open AI settings to generate from a topic.",
    );
  if (cloud && !weak && !options) {
    const existing = db.decks.find(
      (d) =>
        d.model === model &&
        d.source === source &&
        JSON.stringify((d.attachments || []).map((x) => x.id)) ===
          JSON.stringify(items.map((x) => x.id)) &&
        d.mode === mode &&
        !d.targeted,
    );
    if (existing)
      return pop(
        "Study this again?",
        "You have this lesson saved with the same model. Resume your progress or generate a new explanation.",
        btn("resume:" + existing.id, "Resume lesson", "book-open", "primary") +
          btn("regenerate", "Generate again", "sparkles", "outline"),
      );
  }

  const learner = cloud
    ? {
        ...learnerHistory(
          options?.appendTo || (weak && !options ? deck : undefined),
        ),
        detail: options?.detail,
        ...savedMemory(
          options?.appendTo || (weak && !options ? deck : undefined),
        ),
      }
    : undefined;
  let d;
  try {
    d = cloud
      ? await prepareLesson({
          source,
          files,
          items,
          prompt,
          mode,
          weak,
          learner,
          fresh: options?.fresh,
        })
      : localDeck(source, mode);
  } catch (e) {
    if (!e.retry) throw e;
    listPartials().catch(warning);
    pop(
      "Generation paused",
      esc(e.message),
      (usageError(e.message) ? manageUsage() : "") +
        btn("close", "Close") +
        btn("discardParts", "Discard progress", "trash-2", "outline") +
        btn(
          "retryParts",
          "Retry",
          "refresh-cw",
          usageError(e.message) ? "outline" : "primary",
        ),
    );
    if (e.parts && readyParts(e.parts).length) {
      const host = document.createElement("section");
      host.className = "earlyStudy";
      modal.append(host);
      earlyReader(host, e.parts);
    }
    modal.querySelector('[data-act="retryParts"]').onclick = async () => {
      modal.close();
      try {
        await create(
          weak,
          options?.fresh ? { ...options, fresh: false } : options,
        );
      } catch (err) {
        pop("Couldn’t finish", esc(err.message));
      }
    };
    modal.querySelector('[data-act="discardParts"]').onclick = async () => {
      await storeValue(e.storageKey, undefined).catch(warning);
      listPartials().catch(warning);
      modal.close();
    };
    return;
  }
  if (!d) return;
  if (
    cloud &&
    mode === "Exact recall" &&
    d.cards.some(
      (c) =>
        !source.replace(/\r\n?/g, "\n").includes(c.a.replace(/\r\n?/g, "\n")),
    )
  )
    throw Error(
      "A generated answer differed from the original. Use local mode for exact copying.",
    );
  const meta = (x) => (typeof x === "string" ? x : "");
  const entry = {
    parent,
    section,
    model: cloud ? model : null,
    targeted: !!weak,
    chapters: d.chapters,
    readingChapter: d.readingChapter || 0,
    title: d.title,
    solution: meta(d.solution),
    checks: meta(d.checks),
    limitations: meta(d.limitations),
    simulation:
      d.simulation && typeof d.simulation.formula === "string"
        ? { formula: d.simulation.formula, note: meta(d.simulation.note) }
        : null,
    cards: d.cards.map(
      ({
        a,
        q,
        cue,
        why,
        story,
        concept,
        transfer,
        requires,
        exam,
        rubric,
        evidence,
      }) => ({
        a,
        q,
        cue,
        why,
        story: meta(story),
        concept: meta(concept),
        transfer: meta(transfer),
        requires: Array.isArray(requires) ? requires : undefined,
        exam: meta(exam),
        rubric: meta(rubric),
        evidence: meta(evidence),
      }),
    ),
    id: Date.now(),
    source,
    mode,
    prompt,
    attachments: items,
    dialogue: options && !options.adding ? [] : [...matchingDraftTurns()],
    subject: cloud ? "AI session" : "Local notes",
  };
  if (options?.appendTo)
    return extendSession(options.appendTo, entry, d.storageKey, options.adding);
  db.decks.unshift(entry);
  if (!options) db.draftDialogue = [];
  try {
    await save();
  } catch (e) {
    db.decks.shift();
    if (!options) db.draftDialogue = entry.dialogue;
    throw e;
  }
  if (
    (!options || options.fresh) &&
    prompt === currentDraft().source &&
    items.map((x) => x.id).join() === attachments.map((x) => x.id).join()
  )
    clearDraft();
  if (cloud) await storeValue(d.storageKey, undefined).catch(warning);
  openDeck(entry);
  if (entry.readingChapter) showChapter(entry.readingChapter);
}
const picker = $('input[type="file"]');
picker.multiple = true;
picker.removeAttribute("accept");
picker.onchange = async (e) => {
  const list = [...e.target.files];
  e.target.value = "";
  await attachFiles(list);
};
document.onclick = async (e) => {
  const b = e.target.closest("button");
  if (!b?.dataset.act) return;
  const [act, arg] = b.dataset.act.split(":");
  try {
    if (
      ["note", "preview", "detach", "resource", "saveNote", "capture"].includes(
        act,
      )
    )
      return await attachmentAction(act, arg);
    if (act === "links") return linkDialog();
    if (act === "importLinks") return await importLinks();
    if (act === "transcribe") return transcribeDialog(Number(arg));
    if (act === "speech") return await transcribe(Number(arg));
    if (act === "attachTranscript") return await keepTranscript();
    if (
      [
        "preferences",
        "lessonNotes",
        "saveLessonNote",
        "savePreference",
        "forgetChat",
        "confirmForget",
      ].includes(act)
    )
      return await memoryAction(act);
    flowActions(act);
    deskActions(act, arg);

    if (
      ["Studio", "Library", "Review", "Progress", "City", "Lab"].includes(act)
    ) {
      if ($("#clock")) {
        stopClock();
        updateCheckpoint();
      }
      if (modal.open) modal.close();
      page = act;
      draw();
      scrollTo(0, 0);
    }
    if (act === "clearDraftChat" && !sending) {
      db.draftDialogue = [];
      currentTutor.turns = db.draftDialogue;
      renderTurns();
      await save();
      return;
    }
    if (act === "tutor") return await showTutor();
    if (act === "suggest") {
      $("#question").value = currentTutor.prompts[Number(arg)];
      $("#question").focus();
      return;
    }
    if (act === "ask" || act === "fresh")
      return await askTutor(act === "fresh");
    if (
      ["readPart", "quizPart", "simulatePart", "passage", "deepen"].includes(
        act,
      )
    )
      return await bookAction(act, arg);
    if (act === "full") fullTest();
    if (act === "compareAll" || act === "nextError")
      compareAll(act === "nextError");
    if (act === "coverage") coverage();
    if (act === "section") {
      batch = +arg;
      begin("learn");
    }
    if (act === "expand") await expandSection(+arg);
    if (act === "teachSource" || act === "allLocal")
      await create(undefined, {
        source: deck.prompt ?? deck.source,
        items: deck.attachments || [],
        mode: deck.mode,
        appendTo: deck,
        cloud: act === "teachSource",
      });
    extra(act, arg);
    if (act === "close") modal.close();
    if (act === "upload") picker.click();
    if (act === "mode") {
      localStorage.mode = mode = modes[arg];
      draw();
    }
    if (act === "engine" || act === "settings") await settings();
    if (act === "openai" || act === "google")
      return await providerSettings(act === "google");
    if (act === "exportData") return exportDialog();
    if (act === "exportZip" || act === "exportJson")
      return await exportStudy(act === "exportZip");
    if (act === "copyCommand") {
      try {
        await navigator.clipboard.writeText($("#pairCommand").textContent);
        b.textContent = "Copied";
      } catch {
        $("#pairNotice").textContent =
          "Select the command and copy it manually.";
      }
      return;
    }
    if (act === "pairProvider") return await pairBrowser(arg, b);
    if (act === "unpair") {
      await api("unpair");
      localStorage.removeItem("preferredGemini");
      localStorage.removeItem(feedbackKey(true));
      return location.reload();
    }
    if (act === "login") {
      const { url } = await api("login");
      sessionStorage.setItem("pendingLogin", "openai");
      location.assign(url);
    }
    if (act === "disconnectAll")
      return pop(
        "Disconnect all AI?",
        "This ends both AI connections for this browser and returns to local mode. Your library stays here. Other tabs using this profile will also lose access. To sign out of Google, use Antigravity separately.",
        btn("settings", "Cancel", "", "outline") +
          btn("endConnections", "Disconnect all AI", "unplug", "primary"),
      );
    if (act === "logout" || act === "endConnections") {
      if (act === "endConnections") {
        localStorage.removeItem("preferredGemini");
        localStorage.removeItem(feedbackKey(true));
      }
      localStorage.removeItem("preferredModel");
      localStorage.removeItem(feedbackKey(false));
      const r = await api(act === "endConnections" ? "disconnect" : "logout");
      if (!r.revoked)
        alert("Signed out locally. Disconnect the app in ChatGPT settings.");
      location.reload();
    }
    if (act === "ai" || act === "local" || act === "acp") {
      const selected = act === "local" ? "" : $("#providerModel")?.value;
      if (selected === undefined) return;
      model = selected;
      cloud = !!model;
      if (cloud)
        localStorage.setItem(
          act === "acp" ? "preferredGemini" : "preferredModel",
          model,
        );
      modal.close();
      page = "Studio";
      draw();
    }
    if (act === "resume") {
      modal.close();
      openDeck(db.decks.find((d) => d.id === Number(arg)));
    }
    if (act === "regenerate") {
      modal.close();
      await create(undefined, { ...currentDraft(), fresh: true });
    }
    if (act === "followup") return await followUpLesson();
    if (act === "addChapter" || act === "separate") {
      destination = act === "addChapter" ? deck.id : undefined;
      if (destination) mode = deck.mode;
      page = "Studio";
      draw();
      await saveDraft();
      $("#source").focus();
      return;
    }
    if (act === "create") {
      const owner = db.decks.find((d) => d.id === destination);
      if (owner)
        await create(undefined, {
          ...currentDraft(),
          mode: owner.mode,
          appendTo: owner,
          adding: true,
          detail: {
            session: owner.title,
            chapters: chaptersFor(owner).map((ch) => ch.title),
            focus:
              "Teach the new material in full and connect it to previous chapters.",
          },
        });
      else await create();
    }
    if (act === "sets") openDeck(deck);
    if (act === "deck") openDeck(db.decks.find((d) => d.id == arg));
    if (act === "reuse") {
      destination = undefined;
      source = deck.prompt ?? deck.source;
      attachments = [...(deck.attachments || [])];
      saveDraft();
      mode = localStorage.mode = deck.mode;
      page = "Studio";
      draw();
    }
    if (act === "focus") {
      if (!cloud) return await settings();
      const missed = deck.cards.filter((c) => c.misses);
      return await create(
        missed.map((c) => c.q),
        {
          source: missed.map((c) => [c.q, c.a, c.why].join("\n")).join("\n\n"),
          cloud: true,
          mode: deck.mode,
          appendTo: deck,
          detail: {
            focus:
              "Correct the failed steps with examples and targeted exercises.",
          },
        },
      );
    }
    if (act === "delete")
      pop(
        "Delete session?",
        "This removes the source, steps and schedule. Aggregate attempt history stays.",
        btn("close", "Cancel") + btn("remove", "Delete", "", "primary"),
      );
    if (act === "remove") {
      removePlace(deck.id);
      if (
        checkpoints.review?.flow?.rows?.some((r) => r[0] === deck.id) ||
        checkpoints.review?.rows.some((r) => r[0] === deck.id)
      )
        removePlace("review");
      guideCache.clear();
      conversations.clear();
      currentTutor = null;
      const removed = deck;
      deck = null;
      db.decks = db.decks.filter((d) => d !== removed);
      save();
      modal.close();
      page = "Library";
      draw();
    }
    if (["test", "learn", "reviewNow"].includes(act)) begin(act);
    if (act === "next" || act === "back") {
      index += act === "next" ? 1 : -1;
      step(true);
    }
    if (act === "guide") return await runGuide(arg);
    if (act === "autoCoach") {
      const key = feedbackKey(arg === "google");
      const active = localStorage.getItem(key) !== "on";
      localStorage.setItem(key, active ? "on" : "off");
      b.textContent = active ? "Auto feedback on" : "Auto feedback off";
    }
    if (act === "hint") {
      usedHint = true;
      updateCheckpoint();
      const { d, c } = queue[index];
      b.outerHTML = coaching(d, c);
    }
    if (act === "check") check();
    if (act === "hit" || act === "miss") rate(act === "hit");
  } catch (err) {
    if (err.name !== "AbortError") pop("Couldn’t finish", esc(err.message));
  }
};
main.innerHTML =
  '<div class="panel" role="status">Preparing your learning workspace…</div>';
applyRoom();
const flag = location.search;
const returning = sessionStorage.getItem("pendingLogin") === "openai";
sessionStorage.removeItem("pendingLogin");
history.replaceState(null, "", "/");
draw();
if (returning && flag === "?connected") await providerSettings(false);
else if (returning && (flag === "?failed" || flag === "?denied"))
  pop(
    "AI connection unavailable",
    "Sign-in or plan permission was not completed. You can retry in AI settings.",
  );
