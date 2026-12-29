// Keep practice sets small enough to recall, with no time or set limit.
let flow = null;
function setFlow(rows, size, kind) {
  flow = {
    rows: rows.map(({ c, d }) => [d.id, d.cards.indexOf(c)]),
    size,
    kind,
    cursor: 0,
    completed: 0,
  };
  loadRound();
}
function loadRound() {
  const group = flow.rows.slice(flow.cursor, flow.cursor + flow.size);
  queue = group
    .map(([id, i]) => {
      const d = db.decks.find((x) => x.id === id);
      return { d, c: d?.cards[i] };
    })
    .filter((x) => x.c);
  flow.cursor += group.length;
  index = 0;
  if (queue.length) {
    deck = queue[0].d;
    batch = Math.floor(deck.cards.indexOf(queue[0].c) / 8);
    step(flow.kind === "learn");
  } else if (group.length && flow.cursor < flow.rows.length) loadRound();
  else if (!attempts) draw();
  else step();
}
function remaining() {
  return flow ? flow.rows.length - flow.cursor : 0;
}
function advanceRound() {
  if (!remaining() || localStorage.joinSets === "off") return false;
  flow.completed += queue.filter((x) => !x.retry).length;
  loadRound();
  return true;
}
function startAgain(weak = false) {
  const all =
    flow?.rows ||
    queue.filter((x) => !x.retry).map(({ c, d }) => [d.id, d.cards.indexOf(c)]);
  const unique = new Set();
  const items = [];
  for (const [id, i] of all) {
    const d = db.decks.find((x) => x.id === id),
      c = d?.cards[i];
    if (!c || unique.has(c) || (weak && c.run > 0)) continue;
    unique.add(c);
    items.push({ c, d });
  }
  if (!items.length)
    return pop(
      "All caught up",
      "You recalled those steps on the last attempt. Try another round or a new topic.",
    );
  resetClock();
  sessionResults = [];
  attempts = missed = 0;
  review = true;
  special = null;
  setFlow(items, 8, "test");
}
function finishView() {
  const count = daily().count,
    score = attempts - missed;
  const missedLast = flow?.rows.some(
    ([id, i]) => db.decks.find((d) => d.id === id)?.cards[i]?.run === 0,
  );
  const total = remaining();
  const headline = total
    ? "Set complete"
    : missed
      ? "Practice complete"
      : "Nicely done.";
  const primary = total
    ? btn("more", "Continue learning " + icon("arrow-right"), "", "primary")
    : missedLast
      ? btn("weakRound", "Retry missed steps", "rotate-ccw", "primary")
      : btn("again", "Practise again", "rotate-ccw", "primary");
  return `<section class="study finishView"><div class="panel done">
 <div class="finishHeader">${(sceneMarkup ??= scenery())}<div class="eyebrow">${icon("circle-check")}${total ? "More to explore" : "Session complete"}${localStorage.showTime === "yes" ? " · " + timeLabel() : ""}</div><h1>${headline}</h1></div>
 <div class="totals"><div><strong>${score} / ${attempts}</strong>Unaided attempts</div><div><strong>${count}</strong>Distinct steps recalled today</div></div>
 <div class="line choice">${primary}${missedLast && !total ? btn("again", "Repeat all", "repeat", "outline") : ""}${btn("Studio", "Back home", "house", "outline")}</div>
 ${cloud ? `<div class="followup">${btn("followup", missed ? "Practise missed steps with AI" : "Try a harder AI challenge", "sparkles", "outline")}<small>Sends ${missed ? "missed" : "completed"} questions, references and attempts to your selected AI provider.</small></div>` : ""}
 ${guideBox([["recap", "Plan my next practice"]])}
 <div class="line">${!review ? btn("sets", "Back to session", "book-open") : ""}${btn("Review", "See schedule", "calendar")}</div></div></section>`;
}
function applyRoom() {
  const root = document.documentElement;
  root.dataset.room = localStorage.readingRoom || "paper";
  root.dataset.text = localStorage.readSize || "standard";
  root.dataset.time = localStorage.showTime === "yes" ? "on" : "off";
}
function roomSettings() {
  const chosen = (k, v, f) => ((localStorage[k] || f) === v ? "selected" : "");
  pop(
    "Reading preferences",
    `<label>Atmosphere<select id="theme">${[
      ["paper", "Warm paper"],
      ["mist", "Morning mist"],
      ["night", "Night forest"],
    ]
      .map(
        ([v, t]) =>
          `<option value="${v}" ${chosen("readingRoom", v, "paper")}>${t}</option>`,
      )
      .join("")}</select></label>
 <label>Reading size<select id="size">${["standard", "large", "larger"].map((v) => `<option value="${v}" ${chosen("readSize", v, "standard")}>${v[0].toUpperCase() + v.slice(1)}</option>`).join("")}</select></label>
 <label class="toggle"><input type="checkbox" id="continuous" ${localStorage.joinSets === "off" ? "" : "checked"}> Continue through sets automatically</label>
 <label class="toggle"><input type="checkbox" id="showTime" ${localStorage.showTime === "yes" ? "checked" : ""}> Show elapsed study time</label>
 <small>Study at your own pace. Pause whenever you choose. There’s no countdown or forced break.</small>`,
    btn("close", "Cancel") +
      btn("saveRoom", "Save preferences", "check", "primary"),
  );
  modal.classList.add("preferences");
  modal.addEventListener("close", () => modal.classList.remove("preferences"), {
    once: true,
  });
}
function flowActions(act) {
  if (act === "roomSettings") roomSettings();
  if (act === "saveRoom") {
    localStorage.readingRoom = $("#theme").value;
    localStorage.readSize = $("#size").value;
    localStorage.joinSets = $("#continuous").checked ? "on" : "off";
    localStorage.showTime = $("#showTime").checked ? "yes" : "no";
    applyRoom();
    modal.close();
  }
  if (act === "more") {
    flow.completed += queue.filter((x) => !x.retry).length;
    loadRound();
  }
  if (act === "again" || act === "weakRound") startAgain(act === "weakRound");
}
function roomHeader(learn) {
  const number = (flow?.completed || 0) + Math.min(index + 1, queue.length);
  const rows = flow?.rows.length || queue.length;
  const phase = learn ? "Study" : review ? "Review" : "Recall";
  const label = queue[index].retry ? "Retry" : phase;
  const info =
    remaining() || flow?.completed
      ? `${label} · Set ${Math.ceil(flow.cursor / flow.size)} · ${index + 1} / ${queue.length}`
      : `${label} · ${index + 1} / ${queue.length}`;
  return `<div class="row focusbar">${btn("Studio", "Save & exit", "arrow-left")}<span class="phase">${info}</span><div class="line">${btn("roomSettings", '<span class="srOnly">Reading preferences</span>', "sliders-horizontal", "outline")}${btn("pause", '<span id="clock">' + timeLabel() + '</span><span class="pauseLabel">Pause</span>', "pause", "outline")}</div></div>
 <div class="pathDots" aria-hidden="true">${queue.map((item, i) => `<i class="${i < index ? "passed" : i === index ? "present" : ""}"></i>`).join("")}</div>`;
}
