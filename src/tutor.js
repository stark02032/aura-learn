const conversations = new Map();
let currentTutor,
  sending = false;
function learnerHistory(d) {
  const recent = db.events.filter((e) => !d || e.deck === d.id).slice(-30);
  return {
    attempts: recent.length,
    recalled: recent.filter((e) => e.ok).length,
    delayed: recent.filter((e) => e.later).length,
    delayedRecalled: recent.filter((e) => e.later && e.ok).length,
    methods: profile(),
    weakPoints: d
      ? d.cards
          .filter((c) => c.error || c.misses)
          .slice(0, 25)
          .map((c) => ({ question: c.q, issue: c.error, misses: c.misses }))
      : db.decks
          .flatMap((x) =>
            x.cards
              .filter((c) => c.error || c.misses)
              .map((c) => ({
                lesson: x.title,
                concept: c.concept || c.q.slice(0, 80),
                issue: c.error,
                misses: c.misses || 0,
              })),
          )
          .sort((a, b) => b.misses - a.misses)
          .slice(0, 25),
  };
}
function tutorContext() {
  const active = $("main progress") ? queue?.[index] : null;
  const d = active?.d || ($("main .study") ? deck : null);
  const title = $("main h1")?.textContent || d?.title || page;
  const answer = $("#answer");
  const context = {
    screen: title,
    lesson: d?.title,
    mode: d?.mode || mode,
    performance: learnerHistory(d),
  };
  let prompts = [
    "Explain the main idea",
    "Give a harder application",
    "Create a memory story",
  ];
  if (active) {
    Object.assign(context, {
      chapter: chapterFor(d, active.c),
      problem: active.c.q,
      reference: active.c.a,
      reason: active.c.why,
      attempt: answer?.value,
    });
    prompts =
      answer && !answer.readOnly
        ? [
            "Give a hint without revealing the answer",
            "Explain the prerequisite",
            "Ask a guiding question",
          ]
        : [
            "Diagnose my answer",
            "Explain this step from first principles",
            "Give a similar challenge",
          ];
  } else if ($("#source")) {
    context.material = $("#source").value;
    prompts = [
      "Solve every part and check the result",
      "Teach this from first principles",
      "Build a study plan",
    ];
  } else if ($(".earned")) {
    context.paper = paper.map((x) => ({
      question: x.c.exam || x.c.q,
      reference: x.c.rubric || x.c.a,
      marks: x.marks,
      response: x.text,
    }));
    prompts = [
      "Review and mark my answers",
      "Explain my mistakes",
      "Build a targeted practice paper",
    ];
  } else if ($("#model")) {
    context.lab = $("#model").innerText;
    context.inputs = [
      ...document.querySelectorAll(
        "#model input,#model textarea,#model select,#before,#after",
      ),
    ].map((el) => [el.dataset.var || el.id, el.value]);
    prompts = [
      "Explain this model and its assumptions",
      "Predict what changing an input will do",
      "Check the equations for errors",
    ];
  } else if (d) {
    context.material = d.source || original(d);
    context.currentView = main.innerText;
    if ($("#whole")) context.attempt = $("#whole").value;
    if ($(".room"))
      prompts = [
        "Create a vivid story linking these objects",
        "Give me a recall cue",
        "Explain the sequence",
      ];
    if (title === "Knowledge map")
      prompts = [
        "Find the common principle",
        "Explain the dependencies",
        "Compare with another subject",
      ];
  } else {
    context.summary = main.innerText;
    prompts = [
      "Plan my next study session",
      "Interpret my recall history",
      "Suggest a better practice strategy",
    ];
  }
  return { context, prompts };
}
function matchingDraftTurns() {
  const last = db.draftDialogue?.at(-1);
  return last &&
    last.draftSource === source &&
    last.draftIDs === attachments.map((a) => a.id).join()
    ? db.draftDialogue
    : [];
}
function showTutor() {
  if (!cloud) return settings();
  if ($(".response"))
    return pop(
      "Practice paper",
      "Submit your paper when you are ready for AI feedback.",
    );
  const { context, prompts } = tutorContext();
  const owner = lessonOwner();
  Object.assign(context, savedMemory(owner));
  const draft = !!$("#source");

  const items = $("#source")
    ? attachments
    : $("main .study") && !$("main progress") && !$(".done")
      ? deck?.attachments || []
      : [];
  if (items.length)
    context.attached = items.map((x) => ({ name: x.file.name, kind: x.kind }));
  const key = JSON.stringify([model, context, items.map((x) => x.id)]);
  if (!conversations.has(key)) {
    if (conversations.size >= 50)
      conversations.delete(conversations.keys().next().value);
    conversations.set(key, []);
  }
  if (draft) db.draftDialogue = matchingDraftTurns();
  currentTutor = {
    key,
    context,
    prompts,
    items,
    owner,
    draft,
    turns: owner
      ? (owner.dialogue ??= [])
      : draft
        ? (db.draftDialogue ??= [])
        : conversations.get(key),
  };
  modal.innerHTML = `<div class="row"><h2>AI tutor</h2>${btn("close", "Close", "x")}</div><small>${isGemini(model) ? "Gemini" : esc(model) + " · ChatGPT plan"}</small>
 <details><summary>What gets sent?</summary><p>Your question, recent replies here and the context below go to ${isGemini(model) ? "Google Antigravity ACP" : "OpenAI"} when you ask. Listed images, documents and text are included. Audio and video are local only. Lesson chats are saved locally. Up to 20 recent exchanges plus your saved notes are included for continuity.</p><pre>${esc(JSON.stringify(context, null, 2))}</pre></details>
 <small>${owner ? "Saved with this lesson" : draft ? "Saved with your draft" : "Temporary conversation"}</small>${chatClearButton()}<div id="thread"></div><div class="line">${prompts.map((q, i) => btn("suggest:" + i, q, "", "chip")).join("")}</div>
 <textarea id="question" placeholder="Ask anything about this material or your answer…"></textarea>
 <div class="row">${btn("fresh", "Ask afresh", "rotate-ccw", "outline")}${btn("ask", "Ask tutor", "sparkles", "primary")}</div><p id="tutorStatus" role="status"></p>`;
  modal.showModal();
  paint();
  renderTurns();
}
function chatClearButton() {
  return currentTutor.draft
    ? btn("clearDraftChat", "Clear draft chat", "trash-2", "outline")
    : "";
}
function renderTurns() {
  const el = $("#thread");
  if (!el) return;
  el.innerHTML = currentTutor.turns
    .map(
      (t) =>
        `<div class="hint">${esc(t.question)}</div><div class="content">${math(t.text)}</div>`,
    )
    .join("");
  el.scrollTop = el.scrollHeight;
}
async function askTutor(fresh) {
  const q = $("#question"),
    status = $("#tutorStatus"),
    question = q.value.trim(),
    chat = currentTutor;
  if (!question || sending) return;
  const scope = JSON.stringify([
    chat.context.problem,
    chat.context.attempt,
    chat.context.screen,
    chat.context.preferences,
    chat.context.lessonNotes,
    chat.context.inputs,
    chat.context.paper,
    chat.context.lab,
    chat.items.map((i) => i.id),
    model,
  ]);
  const prior = chat.turns.findLast(
    (t) =>
      t.question === question &&
      t.scope === scope &&
      (!chat.draft || t.draftSource === chat.context.material),
  );
  if ($("#answer") && !$("#answer").readOnly) {
    usedHint = true;
    updateCheckpoint();
  }
  if (prior && !fresh) {
    chat.turns.splice(chat.turns.indexOf(prior), 1);
    chat.turns.push(prior);
    renderTurns();
    status.textContent =
      "Reused a previous answer. Choose Ask afresh for a new explanation.";
    return;
  }
  sending = true;
  status.textContent = "Thinking through your question…";
  try {
    const materialInput = await material(
      chat.context.material || "",
      chat.items.filter(
        (x) =>
          ["Office", "Image"].includes(x.kind) ||
          (x.kind === "PDF" &&
            ($("#source") ||
              !chat.context.material?.includes(
                "--- " + x.file.name + " ---",
              ))) ||
          (x.kind === "Text" &&
            x.file.size <= 18000 &&
            /\.(txt|md|csv|json)$/i.test(x.file.name)) ||
          ($("#source") && ["Note", "Text"].includes(x.kind)),
      ),
      true,
    );
    const { text } = await api("tutor", {
      model,
      question,
      context: { ...chat.context, material: materialInput.text },
      files: materialInput.files,
      history: chat.turns
        .slice(-20)
        .map(({ question, text }) => ({ question, text })),
    });
    chat.turns.push({
      question,
      text,
      scope,
      at: Date.now(),
      draftSource: chat.draft ? chat.context.material : undefined,
      draftIDs: chat.draft ? chat.items.map((a) => a.id).join() : undefined,
    });
    if (chat.owner || chat.draft) await save();
    if (currentTutor === chat) {
      renderTurns();
      status.textContent =
        "AI feedback can contain errors. Check important results.";
      if (q.value.trim() === question) q.value = "";
    }
  } catch (err) {
    status.textContent = err.message;
    if (usageError(err.message))
      status.insertAdjacentHTML("beforeend", " " + manageUsage());
  } finally {
    sending = false;
  }
}
