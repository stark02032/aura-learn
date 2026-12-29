// A chapter keeps its own explanation, original material and range of practice cards.
function chapterRecord(part, source, files, start = 0) {
  const fields = {};
  for (const key of [
    "title",
    "solution",
    "checks",
    "limitations",
    "foundation",
    "example",
    "pitfalls",
    "reconstruction",
    "connections",
  ])
    fields[key] = typeof part[key] === "string" ? part[key] : "";
  const sim = part.simulation;
  return {
    ...fields,
    syllabus: Array.isArray(part.syllabus)
      ? part.syllabus
          .filter((t) => typeof t?.name === "string" && t.name.trim())
          .map((t) => ({
            name: t.name,
            topic: typeof t.topic === "string" ? t.topic : fields.title,
            kind: [
              "Concept",
              "Formula",
              "Derivation",
              "Application",
              "Definition",
              "Procedure",
            ].includes(t.kind)
              ? t.kind
              : "Concept",
            steps: Array.isArray(t.steps)
              ? t.steps.filter(Number.isInteger)
              : [],
            gap: typeof t.gap === "string" ? t.gap : "",
          }))
      : [],
    source,
    files: files.map((f) => f.name),
    start,
    count: part.cards.length,
    simulation:
      typeof sim?.formula === "string"
        ? {
            formula: sim.formula,
            note: typeof sim.note === "string" ? sim.note : "",
          }
        : null,
  };
}
function chaptersFor(d) {
  return d.chapters?.length
    ? d.chapters
    : [
        chapterRecord(
          d,
          d.source || "",
          (d.attachments || []).map((a) => a.file),
        ),
      ];
}
function chapterFor(d, c) {
  const i = d.cards.indexOf(c);
  return d.chapters?.find((p) => i >= p.start && i < p.start + p.count);
}
const chapterFields = [
  ["foundation", "Before you begin"],
  ["solution", "Worked solution"],
  ["example", "Worked example"],
  ["pitfalls", "Common mistakes"],
  ["reconstruction", "Rebuild it from memory"],
  ["connections", "Connections and applications"],
  ["checks", "Model’s checks"],
  ["limitations", "Assumptions and limits"],
];
function teachingText(ch) {
  return chapterFields
    .map(([k, label]) =>
      ch[k]
        ? "<h3>" + label + '</h3><div class="content">' + math(ch[k]) + "</div>"
        : "",
    )
    .join("");
}
function chapterHelp(d, c) {
  const chapter = chapterFor(d, c);
  if (!chapter || !chapter.solution) return "";
  const opening = d.cards[chapter.start] === c;
  return (
    '<details class="lessonText" ' +
    (opening ? "open" : "") +
    "><summary>" +
    esc(chapter.title) +
    " · Full explanation</summary>" +
    teachingText(chapter) +
    "</details>"
  );
}
function passageList(ch) {
  const rows = [];
  let rest = ch.source || "";
  while (rest.length) {
    let n = rest.length;
    if (n > 1600) {
      n = rest.lastIndexOf("\n", 1600) + 1;
      if (n < 650) n = rest.lastIndexOf(" ", 1600) + 1;
      if (n < 650) n = 1600;
    }
    if (/[\uD800-\uDBFF]/.test(rest[n - 1]) && n < rest.length) n--;
    if (rest.slice(0, n).trim()) rows.push(rest.slice(0, n));
    rest = rest.slice(n);
  }
  return rows;
}
function chapterMarkup(d, ch, i, full = i === (d.readingChapter || 0)) {
  const cards = d.cards.slice(ch.start, ch.start + ch.count);
  const attempts = cards.filter((c) => c.last).length;
  const rows = full ? passageList(ch) : [];
  const matches = rows.map((row) =>
    cards.filter((c) => c.evidence?.trim() && row.includes(c.evidence)),
  );
  const references = matches.filter((m) => m.length).length;
  return (
    '<details class="chapter" ' +
    (full ? "" : "data-pending ") +
    'id="chapter-' +
    i +
    '" ' +
    (i === (d.readingChapter || 0) ? "open" : "") +
    "><summary><small>" +
    (i + 1) +
    " · " +
    attempts +
    " / " +
    ch.count +
    " steps attempted</small><strong>" +
    esc(ch.title) +
    "</strong></summary>" +
    '<div class="line">' +
    btn("readPart:" + i, "Study chapter", "book-open", "primary") +
    btn("quizPart:" + i, "Recall", "brain", "outline") +
    (ch.simulation
      ? btn("simulatePart:" + i, "Simulate", "activity", "outline")
      : "") +
    (cloud
      ? btn("deepen:" + i, "Teach in more detail", "sparkles", "outline")
      : "") +
    "</div>" +
    (ch.files.length
      ? "<p>Attached sources · " + esc(ch.files.join(" · ")) + "</p>"
      : "") +
    (full ? teachingText(ch) : "") +
    (rows.length
      ? '<details class="passages"><summary>Compare with source · ' +
        references +
        " of " +
        rows.length +
        " passages have a matching quote</summary><p>Quotes link practice steps to text. A match does not establish completeness or correctness. Check diagrams and formatting in the original files.</p>" +
        rows
          .map(
            (row, j) =>
              '<div class="passage"><small>Passage ' +
              (j + 1) +
              " · " +
              (matches[j].length
                ? "Quoted in steps " +
                  matches[j].map((c) => d.cards.indexOf(c) + 1).join(", ")
                : "No matching quote") +
              '</small><div class="content">' +
              esc(row) +
              "</div>" +
              (cloud
                ? btn(
                    "passage:" + i + "-" + j,
                    "Teach this passage",
                    "sparkles",
                    "outline",
                  )
                : "") +
              "</div>",
          )
          .join("") +
        "</details>"
      : "") +
    "</details>"
  );
}
function sessionBook(d) {
  if (!d.solution && !d.chapters?.length)
    return cloud && d.source
      ? '<div class="panel"><h3>Session guide</h3><p>Add explanations and worked examples to this session using your selected AI engine.</p>' +
          btn("teachSource", "Teach the entire source", "sparkles", "primary") +
          "</div>"
      : "";
  const chapters = chaptersFor(d);
  return (
    '<section class="panel course"><div class="row"><h3>Session guide</h3><small>' +
    chapters.length +
    " " +
    (chapters.length === 1 ? "chapter" : "chapters") +
    " · " +
    d.cards.length +
    " steps</small></div>" +
    (chapters.length > 1
      ? '<label>Jump to chapter<select id="chapterSelect">' +
        chapters
          .map(
            (ch, i) =>
              '<option value="' +
              i +
              '" ' +
              (i === d.readingChapter ? "selected" : "") +
              ">" +
              (i + 1) +
              " · " +
              esc(ch.title) +
              "</option>",
          )
          .join("") +
        "</select></label>"
      : "") +
    chapters.map((ch, i) => chapterMarkup(d, ch, i)).join("") +
    "</section>"
  );
}
function showChapter(i) {
  const el = $("#chapter-" + i);
  if (!el) return;
  el.open = true;
  if ($("#chapterSelect")) $("#chapterSelect").value = String(i);
  el.scrollIntoView({ block: "start" });
}
function bindBook(d) {
  const picker = $("#chapterSelect");
  const chapters = chaptersFor(d);
  if (picker) picker.onchange = () => showChapter(+picker.value);
  document.querySelectorAll(".chapter").forEach((el, i) => {
    el.ontoggle = () => {
      if (el.isConnected && el.open && el.hasAttribute("data-pending")) {
        const temp = document.createElement("template");
        temp.innerHTML = chapterMarkup(d, chapters[i], i, true);
        el.replaceChildren(...temp.content.firstElementChild.childNodes);
        el.removeAttribute("data-pending");
        paint();
      }
      if (el.isConnected && el.open && i !== (d.readingChapter || 0)) {
        d.readingChapter = i;
        if (picker) picker.value = String(i);
        save();
      }
    };
  });
}
async function bookAction(act, arg, targetTopic) {
  const [i, j] = arg.split("-").map(Number);
  const ch = chaptersFor(deck)[i];
  const cards = deck.cards.slice(ch.start, ch.start + ch.count);
  if (act === "simulatePart")
    return lab(ch.simulation.formula, ch.simulation.note);
  if (act === "readPart" || act === "quizPart") {
    deck.readingChapter = i;
    await save();
    return focused(cards, false, act === "quizPart");
  }
  const files =
    act === "passage"
      ? []
      : (deck.attachments || []).filter(
          (x) =>
            ch.files.includes(x.file.name) &&
            ["PDF", "Office", "Image", "Text"].includes(x.kind),
        );
  const source =
    act === "passage"
      ? passageList(ch)[j]
      : ch.source ||
        (!files.length ? cards.map((c) => c.q + "\n" + c.a).join("\n") : "");
  await create(undefined, {
    source,
    items: files,
    mode: deck.mode,
    cloud: true,
    appendTo: deck,
    detail: {
      chapter: ch.title,
      focus: targetTopic
        ? "Teach this particular subtopic in full detail and include a practice sequence for it: " +
          targetTopic
        : act === "passage"
          ? "Explain every line of this passage."
          : "Go deeper. Address gaps, show every intermediate transformation, and supply a different example.",
      previous: ch.solution,
      limitations: ch.limitations,
    },
  });
}
async function extendSession(target, entry, storageKey, adding = false) {
  const offset = target.cards.length;
  const chapters = chaptersFor(target);
  const extra = chaptersFor(entry).map((ch) => ({
    ...ch,
    start: ch.start + offset,
  }));
  const next = {
    ...target,
    ...(adding
      ? {
          source: [target.source, entry.source].filter(Boolean).join("\n\n"),
          prompt: [target.prompt ?? target.source, entry.prompt]
            .filter(Boolean)
            .join("\n\n"),
          dialogue: [...(target.dialogue || []), ...entry.dialogue],
        }
      : {}),
    attachments: [
      ...(target.attachments || []),
      ...(entry.attachments || []).filter(
        (a) => !target.attachments?.some((b) => b.id === a.id),
      ),
    ],
    readingChapter: chapters.length,
    chapters: [...chapters, ...extra],
    cards: [
      ...target.cards,
      ...entry.cards.map((c) => ({
        ...c,
        requires: c.requires?.map((n) => n + offset),
      })),
    ],
  };
  for (const k of ["solution", "checks", "limitations"])
    next[k] = [target[k], entry[k]].filter(Boolean).join("\n\n");
  next.simulation = target.simulation || entry.simulation;
  const old = { ...target };
  const draftChat = db.draftDialogue;
  if (adding) db.draftDialogue = [];
  Object.assign(target, next);
  try {
    await save();
  } catch (e) {
    for (const k of Object.keys(next)) if (!(k in old)) delete target[k];
    Object.assign(target, old);
    if (adding) db.draftDialogue = draftChat;
    throw e;
  }
  if (adding) clearDraft();
  if (storageKey) await storeValue(storageKey, undefined).catch(warning);
  openDeck(target);
  showChapter(chapters.length);
}
function paperArchive(d) {
  const list = d.papers || [];
  return list.length
    ? '<details class="panel papers"><summary>GTU practice history · ' +
        list.length +
        "</summary>" +
        list
          .map(
            (p) =>
              "<details><summary>" +
              esc(new Date(p.at).toLocaleString()) +
              " · " +
              (p.score == null ? "Submitted" : p.score + " / " + p.max) +
              "</summary>" +
              p.answers
                .map(
                  (a, i) =>
                    "<h3>Q" +
                    (i + 1) +
                    " · " +
                    (a.earned ?? "–") +
                    " / " +
                    a.marks +
                    '</h3><div class="content">' +
                    math(a.question) +
                    '</div><div class="hint">' +
                    esc(a.text || "No answer") +
                    '</div><div class="content">' +
                    math(a.reference) +
                    "</div>",
                )
                .join("") +
              "</details>",
          )
          .join("") +
        "</details>"
    : "";
}
