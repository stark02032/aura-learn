let paper = [],
  examTimer,
  deadline,
  items = [],
  chosen = [],
  special = null;
function sequence(reset = true) {
  if (reset) {
    const offset = Number($("#batch")?.value || 0) * 8;
    items = deck.cards.slice(offset, offset + 8);
    chosen = [];
  }
  const available = items.map((c, i) => i).filter((i) => !chosen.includes(i));
  if (reset) {
    for (let i = available.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [available[i], available[j]] = [available[j], available[i]];
    }
    items.order = available;
  }
  frame(
    "Rebuild the sequence",
    `<p>Choose each line in the original order, then check the entire chain.</p><div class="panel">${items.order
      .filter((i) => !chosen.includes(i))
      .map((i) => btn("pick:" + i, math(items[i].a), "", "outline pick"))
      .join("")}
 ${chosen.map((i, j) => `<div class="hint">${j + 1}. ${math(items[i].a)}</div>`).join("")}
 <div class="line">${chosen.length ? btn("undo", "Undo", "undo") : ""}${!available.length ? btn("sequenceCheck", "Check order", "check", "primary") : ""}</div><div id="sequenceResult"></div></div>`,
  );
}
function sequenceCheck() {
  const wrong = chosen
    .map((id, i) => (items[id].a !== items[i].a ? i : -1))
    .filter((i) => i >= 0);
  $("#sequenceResult").innerHTML = wrong.length
    ? `<p>Revisit positions ${wrong.map((i) => i + 1).join(", ")}.</p>${wrong.map((i) => `<div class="hint">${i + 1}. ${math(items[i].a)}<p>${math(items[i].why)}</p></div>`).join("")}${btn("redoOrder", "Try again", "repeat")}`
    : "<h3>Correct order</h3>";
  paint();
}
function mock() {
  const ranked = deck.cards
    .map((c, i) => ({ c, i }))
    .sort((a, b) => (retention(a.c) ?? 0) - (retention(b.c) ?? 0));
  paper = ranked.map(({ c, i }, j) => ({ c, i, marks: [3, 4, 7][j % 3] }));
  frame(
    "GTU practice paper",
    `<div class="panel"><p>Unofficial practice based on your session. Choose your own pace and mark your answers against the references.</p><label>Optional time reminder in minutes<input id="duration" type="number" min="1" placeholder="Untimed"></label><small>Only you can submit the paper. Your answers stay editable after a reminder.</small>
 ${paper.map(({ c, marks }, i) => `<label>Q${i + 1} · ${esc((c.exam || c.q).slice(0, 80))}<input class="marks" type="number" min="1" max="20" value="${marks}"></label>`).join("")}${btn("startPaper", "Start paper", "book-open", "primary")}</div>`,
  );
}
function startPaper() {
  const minutes = +$("#duration").value;
  if ($("#duration").value && (!Number.isSafeInteger(minutes) || minutes < 1))
    throw Error("Enter whole minutes or leave the field blank.");
  document.querySelectorAll(".marks").forEach((el, i) => {
    if (!Number.isInteger(+el.value) || +el.value < 1 || +el.value > 20)
      throw Error("Use 1–20 marks.");
    paper[i].marks = +el.value;
  });
  deck.paperDraft = {
    deadline: minutes ? Date.now() + minutes * minute : 0,
    rows: paper.map(({ i, marks }) => ({ i, marks, text: "" })),
  };
  save();
  resumePaper();
}
function resumePaper() {
  clearInterval(examTimer);
  const draft = deck.paperDraft;
  deadline = draft.deadline;
  const minutes = !!deadline;
  paper = draft.rows.map((r) => ({ ...r, c: deck.cards[r.i] }));
  frame(
    "Practice paper",
    `${minutes ? '<div class="hint" id="timer"></div>' : "<p>Untimed practice · Submit when ready</p>"}${paper.map(({ c, marks }, i) => `<div class="panel"><small>Q${i + 1} · ${marks} marks</small><h3>${math(c.exam || c.q)}</h3><textarea class="response" aria-label="Answer ${i + 1}"></textarea></div>`).join("")}${btn("finishPaper", "Submit answers", "check", "primary")}`,
  );
  document.querySelectorAll(".response").forEach((el, i) => {
    el.value = draft.rows[i].text;
    el.oninput = () => {
      draft.rows[i].text = el.value;
      save();
    };
  });
  function tick() {
    if (!$("#timer")) return clearInterval(examTimer);
    const t = Math.ceil((deadline - Date.now()) / 1000);
    if (t <= 0) {
      clearInterval(examTimer);
      $("#timer").textContent =
        "Your reminder time has passed. Keep writing or submit when ready.";
      return;
    }
    $("#timer").textContent =
      Math.floor(t / 60) + "m " + (t % 60) + "s remaining";
  }
  if (minutes) {
    tick();
    examTimer = setInterval(tick, 500);
  }
}
function finishPaper() {
  clearInterval(examTimer);
  document
    .querySelectorAll(".response")
    .forEach((el, i) => (paper[i].text = el.value));
  const submitted = {
    at: Date.now(),
    answers: paper.map(({ c, marks, text }) => ({
      question: c.exam || c.q,
      reference: c.rubric || c.a,
      marks,
      text,
    })),
  };
  delete deck.paperDraft;
  (deck.papers ??= []).unshift(submitted);
  save();
  frame(
    "Mark your paper",
    paper
      .map(
        ({ c, marks, text }, i) =>
          `<div class="panel"><h3>${math(c.exam || c.q)}</h3><div class="content">${esc(text || "No answer")}</div><div class="hint">${math(c.rubric || c.a)}<p>${math(c.why)}</p></div><label>Marks earned out of ${marks}<input class="earned" type="number" min="0" max="${marks}" value="${text === c.a ? marks : 0}"></label></div>`,
      )
      .join("") + btn("score", "Save result", "check", "primary"),
  );
}
function score() {
  const earned = [...document.querySelectorAll(".earned")].map((el) =>
    Number(el.value),
  );
  if (earned.some((v, i) => v < 0 || v > paper[i].marks))
    throw Error("Enter marks within each question’s range.");
  const score = earned.reduce((s, n) => s + n, 0),
    max = paper.reduce((s, x) => s + x.marks, 0);
  const weak = paper.filter((x, i) => earned[i] < x.marks);
  for (const { c } of weak) {
    c.due = Date.now();
    c.run = 0;
    c.misses = (c.misses || 0) + 1;
  }
  const latest = deck.papers[0];
  latest.score = score;
  latest.max = max;
  latest.answers.forEach((a, i) => (a.earned = earned[i]));
  (db.exams ??= []).push({ title: deck.title, at: Date.now(), score, max });
  save();
  frame(
    "Paper result",
    `<div class="panel"><h1>${score} / ${max}</h1><p>${weak.length} incomplete answers added to review.</p>${btn("Review", "Review mistakes", "layers", "primary")}</div>`,
  );
}
function focused(cards, palace = false, quiz = false) {
  resetClock();
  sessionResults = [];
  special = { cards, palace };
  const items = cards.map((c) => ({ c, d: deck }));
  review = false;
  attempts = 0;
  missed = 0;
  index = 0;
  setFlow(
    items,
    palace ? 8 : estimate(deck).size,
    palace || quiz ? "test" : "learn",
  );
}
function specialPrompt(d, c) {
  if (special?.palace) {
    const n = d.cards.indexOf(c);
    return (
      "Room " +
      (1 + Math.floor(n / 8)) +
      " · " +
      places[n % 8][0] +
      " — What did you place here?"
    );
  }
  if (queue[index]?.retry && c.gap && c.a.includes(c.gap))
    return (
      "Restore the missing part, then write the complete answer.\n" +
      c.a.replace(c.gap, "〔 … 〕")
    );
  return c.q;
}
function extra(act, arg) {
  const i = Number(arg);
  switch (act) {
    case "path":
      pathView();
      break;
    case "adaptive":
      focused(pathFor(deck).map((n) => deck.cards[n]));
      break;
    case "map":
      mapPage = 0;
      mapView();
      break;
    case "group":
      mapPage = Math.floor((i - 1) / 8);
      mapView();
      break;
    case "prevMap":
      mapPage--;
      mapView();
      break;
    case "nextMap":
      mapPage++;
      mapView();
      break;
    case "deps":
      editStep(i);
      break;
    case "depsSave": {
      const raw = $("#custom").value.trim(),
        list = raw ? raw.split(",").map(Number) : [];
      if (list.some((n) => !Number.isInteger(n) || n < 1 || n > i))
        throw Error("Choose earlier steps only.");
      deck.cards[i].requires = list;
      save();
      modal.close();
      mapView();
      break;
    }
    case "building":
      deck = db.decks.find((d) => d.id === i);
    case "palace":
      spot = room = 0;
      palace();
      break;
    case "spot":
      spot = i;
      palace();
      break;
    case "reveal":
      palace(true);
      break;
    case "forward": {
      const n = (room * 8 + spot + 1) % deck.cards.length;
      room = Math.floor(n / 8);
      spot = n % 8;
      palace();
      break;
    }
    case "story":
      editStep(room * 8 + spot, true);
      break;
    case "storySave":
      deck.cards[i].story = $("#custom").value;
      save();
      modal.close();
      palace(true);
      break;
    case "walk":
      focused(deck.cards.slice(room * 8, room * 8 + 8), true);
      break;
    case "lab":
      lab();
      break;
    case "plot":
      lab(cleanExpr(deck.cards[i].a));
      break;
    case "preset":
      formula(presets[i]);
      paint();
      break;
    case "custom":
      formula([
        "Custom equation",
        "y=a*x^2+b",
        "x",
        { a: 1, b: 2 },
        "Edit the equation, then plot it.",
      ]);
      paint();
      break;
    case "graph":
      plot();
      paint();
      break;
    case "chain":
      chain();
      break;
    case "solveChain":
      solveChain();
      break;
    case "exampleChain":
      $("#system").value = "a=F/m\nv=u+a*t\ns=u*t+a*t^2/2";
      solveChain();
      break;
    case "binary":
      binary();
      paint();
      break;
    case "run":
      trace();
      break;
    case "traceBack":
      searchIndex--;
      traceView();
      break;
    case "traceNext":
      searchIndex++;
      traceView();
      break;
    case "verify":
      $("#verdict").textContent = verdict(
        $("#before").value,
        $("#after").value,
      );
      break;
    case "rebuild":
      sequence();
      break;
    case "pick":
      chosen.push(i);
      sequence(false);
      break;
    case "undo":
      chosen.pop();
      sequence(false);
      break;
    case "sequenceCheck":
      sequenceCheck();
      break;
    case "redoOrder":
      chosen = [];
      sequence(false);
      break;
    case "resumePaper":
      resumePaper();
      break;
    case "exam":
      if (deck.paperDraft) resumePaper();
      else mock();
      break;
    case "startPaper":
      startPaper();
      break;
    case "finishPaper":
      finishPaper();
      break;
    case "score":
      score();
      break;
  }
}
