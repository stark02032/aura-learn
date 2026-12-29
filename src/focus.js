let sceneMarkup,
  focusElapsed = 0,
  focusTick = 0,
  pauseAt = 0;
const goal = () => Number(localStorage.dailyGoal) || 5;
const dayKey = (date) => new Date(date).toDateString();
function daily() {
  const today = new Date();
  const dates = Array.from(
    { length: 7 },
    (_, i) =>
      new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + i),
  );
  const sets = dates.map(() => new Set());
  for (const e of db.events) {
    if (!e.at || e.at < dates[0].getTime() || !e.ok || e.hinted) continue;
    const j = dates.findIndex((d) => dayKey(d) === dayKey(e.at));
    if (j !== -1) sets[j].add(e.deck + ":" + e.step);
  }
  return { dates, sets, count: sets[6].size };
}
function rhythm() {
  const { dates, sets, count } = daily();
  return `<section class="panel rhythm"><div class="row"><h3>Daily goal</h3>${btn("goal", "Edit", "sliders-horizontal", "edit")}</div>
 <div class="row tally"><div><strong>${count}</strong> / ${goal()}<p>Steps recalled unaided</p></div><div class="meter" style="--fill:${Math.min(100, (count / goal()) * 100)}%"><span>${icon(count >= goal() ? "check" : "target")}</span></div></div>
 <div class="week">${dates.map((d, i) => `<div title="${dayKey(d)} · ${sets[i].size} recalled" class="${i === 6 ? "today" : ""}"><small>${d.toLocaleDateString("en", { weekday: "short" }).slice(0, 2)}</small><b class="${sets[i].size >= goal() ? "complete" : sets[i].size ? "some" : ""}">${sets[i].size >= goal() ? icon("check") : d.getDate()}</b></div>`).join("")}</div>
 <div class="row dueLine">${icon("layers")}<span>${due().length} due for review</span>${btn("Review", "Review " + icon("arrow-right"))}</div></section>`;
}
function rememberPlace(cp) {
  const id = cp.review ? "review" : String(cp.rows[cp.index][0]);
  checkpoints[id] = { ...cp, savedAt: Date.now() };
  storeValue("positions", checkpoints).catch(warning);
}
function removePlace(id) {
  delete checkpoints[id];
  storeValue("positions", checkpoints).catch(warning);
}
function readCheckpoint(id) {
  const cp =
    id == null
      ? Object.values(checkpoints).sort((a, b) => b.savedAt - a.savedAt)[0]
      : checkpoints[id];
  if (!cp) return;
  const items = cp.rows.map(([id, i, retry]) => {
    const d = db.decks.find((x) => x.id === id);
    return { d, c: d?.cards[i], retry };
  });
  if (items[cp.index] && items.every((x) => x.c)) return { ...cp, items };
}
function nextSession() {
  const cp = readCheckpoint(),
    ready = due();
  const recent =
    db.decks.find((d) => d.id > 2 && d.cards.some((c) => !c.last)) ||
    db.decks.find((d) => d.cards.some((c) => !c.last)) ||
    db.decks[0];
  if (cp)
    return {
      tag: "Pick up where you left off",
      title: cp.items[cp.index].d.title,
      sub:
        (cp.learn ? "Learn" : "Recall") +
        " · Step " +
        (cp.index + 1) +
        " of " +
        cp.rows.length,
      action: "continue",
      label: "Continue session",
    };
  if (ready.length)
    return {
      tag: "Ready for review",
      title: ready[0].d.title,
      sub: ready.length + " review steps · Oldest first",
      action: "reviewNow",
      label: "Review now",
    };
  const count = pathFor(recent).length || recent.cards.length;
  return {
    tag: recent.id > 2 ? "Your next session" : "Suggested practice",
    title: recent.title,
    sub: recent.mode + " · " + count + " steps · At your own pace",
    action: "quickSet:" + recent.id,
    label: "Start focus session",
  };
}
function banner() {
  const item = nextSession();
  sceneMarkup ??= scenery();
  return `<section class="horizon">${sceneMarkup}<div class="heroCopy"><div class="eyebrow">${icon("compass")}${item.tag}</div><h2>${esc(item.title)}</h2><p>${esc(item.sub)}</p><div class="line">${btn(item.action, item.label + " " + icon("arrow-right"), "", "sunBtn")}${btn("newTopic", "New topic", "plus", "newTopic")}</div></div></section>`;
}
function deskHeader() {
  const now = new Date(),
    h = now.getHours(),
    greeting =
      h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  const name = localStorage.learnerName ?? "Yash";
  return `<header class="welcome"><h1>${greeting}${name ? ", " + esc(name) : ""}.</h1><div class="line">${btn("roomSettings", "<span class='srOnly'>Reading preferences</span>", "sliders-horizontal", "outline")}<span class="date">${icon("calendar-days")}${now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</span>${btn("profile", esc((name[0] || "A").toUpperCase()), "", "avatar")}</div></header>`;
}
function timeLabel() {
  const sec = Math.floor(
    (focusElapsed + (focusTick ? Date.now() - focusTick : 0)) / 1000,
  );
  return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
}
function savePlace(learn) {
  const rows = queue.map(({ d, c, retry }) => [
    d.id,
    d.cards.indexOf(c),
    !!retry,
  ]);
  if (!focusTick) focusTick = Date.now();
  rememberPlace({
    flow,
    rows,
    index,
    attempts,
    missed,
    learn,
    batch,
    review,
    palace: special?.palace,
    results: sessionResults,
    elapsed: focusElapsed + Date.now() - focusTick,
  });
}
function stopClock() {
  if (focusTick) focusElapsed += Date.now() - focusTick;
  focusTick = 0;
}
function resetClock() {
  focusElapsed = 0;
  focusTick = 0;
  pauseAt = 0;
}
function updateCheckpoint() {
  if (!$("#clock")) return;
  const cp = checkpoints[review ? "review" : queue[index]?.d.id];
  if (!cp) return;
  if (cp.rows[cp.index][0] !== queue[index]?.d.id) return;
  cp.elapsed = focusElapsed + (focusTick ? Date.now() - focusTick : 0);
  cp.draft = $("#answer")?.value || "";
  cp.hinted = usedHint;
  cp.checked = !!$("#answer")?.readOnly;
  cp.seconds = responseSeconds;
  rememberPlace(cp);
}
setInterval(() => {
  const el = $("#clock");
  if (el && focusTick) el.textContent = timeLabel();
}, 1000);
window.addEventListener("pagehide", updateCheckpoint);
function pauseStudy() {
  if (!$("#clock") || pauseAt || modal.open) return;
  pauseAt = Date.now();
  stopClock();
  updateCheckpoint();
  pop(
    "Study paused",
    "Your place is saved. Come back when you’re ready.",
    btn("Studio", "Save & exit") + btn("close", "Resume", "play", "primary"),
  );
  modal.addEventListener(
    "close",
    () => {
      if ($("#clock") && pauseAt) {
        start += Date.now() - pauseAt;
        focusTick = Date.now();
      }
      pauseAt = 0;
    },
    { once: true },
  );
}
function deskActions(act, arg) {
  if (act === "pause") pauseStudy();
  if (act === "newTopic") {
    $("#source").focus();
    $("#source").scrollIntoView({ block: "center" });
  }
  if (act === "profile")
    pop(
      "Your study space",
      `<label>Display name<input id="name" maxlength="25" value="${esc(localStorage.learnerName ?? "Yash")}"></label>`,
      btn("close", "Cancel") + btn("saveName", "Save", "", "primary"),
    );
  if (act === "saveName") {
    localStorage.learnerName = $("#name").value.trim();
    modal.close();
    draw();
  }
  if (act === "goal")
    pop(
      "Set a daily goal",
      `Each distinct step recalled without a hint counts once per day.<label>Steps per day<input id="daily" type="number" min="1" value="${goal()}"></label>`,
      btn("close", "Cancel") + btn("saveGoal", "Save goal", "", "primary"),
    );
  if (act === "saveGoal") {
    if (!$("#daily").value || !$("#daily").reportValidity()) return;
    localStorage.dailyGoal = $("#daily").value;
    modal.close();
    draw();
  }
  if (act === "quickSet") {
    deck = db.decks.find((x) => x.id === Number(arg));
    const ids = pathFor(deck);
    focused(ids.length ? ids.map((i) => deck.cards[i]) : deck.cards);
  }
  if (act === "continue") {
    const cp = readCheckpoint(arg);
    if (!cp) return draw();
    resetClock();
    flow = cp.flow || null;
    focusElapsed = cp.elapsed;
    queue = cp.items;
    index = cp.index;
    review = cp.review;
    attempts = cp.attempts;
    missed = cp.missed;
    batch = cp.batch;
    sessionResults = cp.results;
    deck = queue[index].d;
    special = { cards: queue.map((x) => x.c), palace: cp.palace };
    step(cp.learn);
    if ($("#answer")) {
      $("#answer").value = cp.draft || "";
      usedHint = !!cp.hinted;
      if (cp.checked) {
        responseSeconds = cp.seconds;
        check(true);
      }
      updateCheckpoint();
    }
  }
}
document.addEventListener("keydown", (e) => {
  if (modal.open || e.isComposing) return;
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
    const b =
      $('[data-act="check"]') ||
      $('[data-act="next"]') ||
      $('[data-act="create"]');
    if (b) {
      e.preventDefault();
      b.click();
    }
  }
  if (e.key === "Escape" && $("#clock")) pauseStudy();
});
async function followUpLesson() {
  const difficulties = sessionResults.filter((r) => !r.recalled);
  const input = difficulties.length ? difficulties : sessionResults;
  const task = difficulties.length
    ? "Teach the failed steps from a different angle. Diagnose the attempts, then give progressively harder new problems covering the same principles."
    : "Create a challenging transfer lesson using unfamiliar examples. Test understanding of the same ideas without repeating the original questions.";
  const content = [
    task,
    ...input.map((r) =>
      [
        r.question,
        "Reference: " + r.reference,
        "Attempt: " + (r.attempt || "Recalled aloud or blank"),
      ].join("\n"),
    ),
  ].join("\n\n");
  await create(
    input.map((r) => r.question),
    {
      source: content,
      mode: deck.mode,
      cloud: true,
      appendTo: flow?.rows.every(([id]) => id === deck.id) ? deck : undefined,
    },
  );
}
