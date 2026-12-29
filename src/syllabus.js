// Keep the index tied to stable session card positions. It also works for old lessons.
function sessionTopics(d) {
  const rows = [];
  const latest = new Map();
  for (const e of db.events) if (e.deck === d.id) latest.set(e.step, e);
  for (const [i, ch] of chaptersFor(d).entries()) {
    const linked = new Set();
    function add(title, topic, kind, ids, reason = "") {
      const cards = ids.map((id) => d.cards[id]);
      const delayed = ids.filter((id) => {
        const e = latest.get(id);
        return e?.ok && e.later && !e.hinted && d.cards[id].run > 0;
      }).length;
      const state = !ids.length
        ? "Needs teaching"
        : cards.some((c) => c.last && !c.run)
          ? "Retry"
          : cards.some((c) => !c.last)
            ? "Untested"
            : cards.some((c) => c.due <= Date.now())
              ? "Due"
              : delayed === ids.length
                ? "Recalled later"
                : "Recalled";
      rows.push({ title, topic, kind, ids, state, chapter: i, reason });
    }
    for (const item of ch.syllabus || []) {
      const ids = [
        ...new Set(
          item.steps
            .filter((n) => Number.isInteger(n) && n > 0 && n <= ch.count)
            .map((n) => n - 1 + ch.start),
        ),
      ];
      ids.forEach((n) => linked.add(n));
      add(item.name, item.topic, item.kind, ids, item.gap);
    }
    for (let n = ch.start; n < ch.start + ch.count; n++) {
      if (linked.has(n)) continue;
      const c = d.cards[n];
      const kind = /deriv|prove|proof|deduce/i.test(c.q)
        ? "Derivation"
        : /[=∫∑]/.test(c.a)
          ? "Formula"
          : "Concept";
      add(c.concept || c.q, ch.title, kind, [n]);
    }
  }
  return rows;
}
function topicPanel(d) {
  return '<details class="panel syllabus"><summary>Topics, formulas &amp; derivations</summary><div id="topicContent"></div></details>';
}
function bindTopics(d) {
  const root = $(".syllabus");
  if (!root) return;
  root.ontoggle = () => {
    if (!root.open || root.dataset.ready) return;
    root.dataset.ready = "1";
    const rows = sessionTopics(d);
    const done = rows.filter((r) => r.state === "Recalled later").length;
    const states = [...new Set(rows.map((r) => r.state))];
    const kinds = [...new Set(rows.map((r) => r.kind))];
    const menu = (choices) =>
      choices.map((v) => "<option>" + esc(v) + "</option>").join("");
    $("#topicContent").innerHTML =
      "<p>" +
      rows.length +
      " entries · " +
      done +
      " recalled unaided after at least a day on the latest attempt. These are practice results, not proof of expertise.</p>" +
      '<div class="topicFilters"><input type="search" id="topicQuery" aria-label="Search this session" placeholder="Search a topic, symbol or equation"><select aria-label="Choose topic type" id="topicKind"><option value="">All types</option>' +
      menu(kinds) +
      '</select><select aria-label="Choose recall status" id="topicState"><option value="">All stages</option>' +
      menu(states) +
      '</select></div><div class="line" id="topicActions"></div><section id="topicRows"></section>';
    const query = $("#topicQuery"),
      kind = $("#topicKind"),
      state = $("#topicState"),
      out = $("#topicRows"),
      actions = $("#topicActions");
    let selected = [];
    function render() {
      const term = query.value.trim().toLowerCase();
      selected = rows.filter(
        (r) =>
          (!kind.value || kind.value === r.kind) &&
          (!state.value || state.value === r.state) &&
          (!term ||
            [
              r.title,
              r.topic,
              r.reason,
              ...r.ids.map((n) => d.cards[n].q + " " + d.cards[n].a),
            ]
              .join(" ")
              .toLowerCase()
              .includes(term)),
      );
      const ids = [...new Set(selected.flatMap((r) => r.ids))];
      actions.innerHTML =
        "<small>" +
        selected.length +
        " shown</small>" +
        (ids.length
          ? '<button id="studyMatches" class="primary">Study selection</button><button id="testMatches" class="outline">Recall selection</button>'
          : "");
      if (ids.length) {
        $("#studyMatches").onclick = () => focused(ids.map((n) => d.cards[n]));
        $("#testMatches").onclick = () =>
          focused(
            ids.map((n) => d.cards[n]),
            false,
            true,
          );
      }
      out.innerHTML =
        selected
          .map(
            (r, i) =>
              '<div class="topicItem"><small>Chapter ' +
              (r.chapter + 1) +
              " · " +
              esc(r.kind) +
              " · " +
              esc(r.state) +
              "</small><div>" +
              esc(r.topic) +
              "</div><strong>" +
              esc(r.title) +
              "</strong>" +
              (r.reason ? "<p>" + esc(r.reason) + "</p>" : "") +
              '<div class="line"><button data-topic="open" data-row="' +
              i +
              '">Read chapter</button>' +
              (r.ids.length
                ? '<button data-topic="practice" data-row="' +
                  i +
                  '">Practise</button>'
                : "") +
              (cloud
                ? '<button data-topic="extra" data-row="' +
                  i +
                  '">Teach in depth</button>'
                : "") +
              "</div></div>",
          )
          .join("") || "<p>No matches. Try a different search or filter.</p>";
    }
    query.oninput = kind.onchange = state.onchange = render;
    out.onclick = async (e) => {
      const b = e.target.closest("[data-topic]");
      if (!b) return;
      const r = selected[+b.dataset.row];
      if (b.dataset.topic === "open") {
        if ($("#chapter-" + r.chapter)) showChapter(r.chapter);
        else if (r.ids.length) focused(r.ids.map((n) => d.cards[n]));
        return;
      }
      if (b.dataset.topic === "practice")
        return focused(r.ids.map((n) => d.cards[n]));
      try {
        await bookAction(
          "deepen",
          String(r.chapter),
          r.topic + " — " + r.title + " " + r.reason,
        );
      } catch (error) {
        pop("Couldn’t finish", esc(error.message));
      }
    };
    render();
  };
}
function studyHistory(d) {
  const entries = d.practiceLog || [];
  if (!entries.length) return "";
  return (
    '<details class="panel attempts"><summary>Recall history · ' +
    entries.length +
    ' attempts</summary><div id="attemptRows"></div></details>'
  );
}
function bindStudyHistory(d) {
  const panel = $(".attempts");
  if (!panel) return;
  panel.ontoggle = () => {
    if (!panel.open || panel.dataset.ready) return;
    panel.dataset.ready = "1";
    $("#attemptRows").innerHTML = [...d.practiceLog]
      .reverse()
      .map((a) => {
        const c = d.cards[a.step];
        return (
          "<details><summary>" +
          esc(new Date(a.at).toLocaleString()) +
          " · Step " +
          (a.step + 1) +
          " · " +
          (a.hint ? "With hint" : a.ok ? "Recalled" : "Retry") +
          "</summary><p>" +
          math(c.q) +
          '</p><div class="hint">' +
          esc(a.text || "No typed answer") +
          '</div><h4>Reference</h4><div class="content">' +
          math(c.a) +
          "</div></details>"
        );
      })
      .join("");
  };
}
