let room = 0,
  spot = 0,
  mapPage = 0;
function frame(title, html) {
  main.innerHTML = `<section class="study"><div class="row">${btn("sets", "Session", "arrow-left")}<small>${esc(deck.title.slice(0, 62))}</small></div><h1>${title}</h1>${html}</section>`;
  paint();
  scrollTo(0, 0);
}
function toolsPanel() {
  return `<div class="panel"><h3>Practice tools</h3><div class="toolgrid">${[
    ["path", "Adaptive path", "route"],
    ["map", "Knowledge map", "network"],
    ["palace", "Memory palace", "castle"],
    ["lab", "Simulation lab", "activity"],
    ["rebuild", "Rebuild sequence", "list-ordered"],
    ["exam", "GTU mock paper", "graduation-cap"],
    ["full", "Full reconstruction", "scan-text"],
    ["coverage", "Source & coverage", "files"],
  ]
    .map(([a, t, i]) => btn(a, t, i, "outline"))
    .join("")}</div></div>`;
}
function city() {
  main.innerHTML = `<header><div><h1>Memory city</h1><p>Choose a building, enter a room, then recall what each object holds.</p></div></header><div class="city">${db.decks.map((d, i) => `<button class="building" data-act="building:${d.id}"><svg viewBox="0 0 180 155" aria-hidden="true"><path d="M5 118L89 82 175 118 90 154Z" fill="#b0d4ae"/><path d="M34 48L98 25 145 45 80 70Z" fill="#fef3d6"/><path d="M34 48V112L80 134V70Z" fill="${["#2b715e", "#b47c46", "#6662a0"][i % 3]}"/><path d="M145 45V109L80 134V70Z" fill="${["#78b09c", "#e8b67f", "#a6a4ce"][i % 3]}"/>${Array.from({ length: 9 }, (_, j) => `<path d="M${88 + (j % 3) * 20} ${76 + Math.floor(j / 3) * 18 - (j % 3) * 8}l11 -4v10l-11 4Z" fill="#fff4c9"/>`).join("")}<path d="M52 120V98L65 104V127Z" fill="#203e36"/></svg><b>${esc(d.title.slice(0, 45))}</b><small>${Math.ceil(d.cards.length / 8)} rooms · ${d.cards.length} objects</small></button>`).join("")}</div>`;
  paint();
}
function palace(reveal = false) {
  const cards = deck.cards.slice(room * 8, room * 8 + 8),
    c = cards[spot],
    pos = [
      [15, 35],
      [35, 65],
      [43, 22],
      [70, 21],
      [87, 44],
      [78, 75],
      [56, 51],
      [24, 84],
    ];
  const scene = `<div class="room"><svg viewBox="0 0 800 400" preserveAspectRatio="none"><path d="M0 0L144 64H656L800 0V400H0Z" fill="#f5ebd3"/><path d="M0 0L144 64V292L0 400M800 0L656 64V292L800 400" fill="#dfd5bc"/><path d="M0 400L144 292H656L800 400Z" fill="#c69970"/><ellipse cx="408" cy="346" rx="170" ry="34" fill="#a4c6ad"/><path d="M135 288L300 148H500L663 288Z" fill="#e9debf"/><polyline points="${pos
    .slice(0, cards.length)
    .map(([x, y]) => [x * 8, y * 4].join(","))
    .join(
      " ",
    )}" stroke="#427360" stroke-dasharray="6 8" stroke-width="3" fill="none"/></svg>${cards.map((_, i) => `<button class="object ${i === spot ? "selected" : ""}" style="left:${pos[i][0]}%;top:${pos[i][1]}%" data-act="spot:${i}">${icon(places[i][1])}${i + 1}</button>`).join("")}</div>`;
  frame(
    "Memory palace",
    `<div class="row section">${btn("City", "City", "building-2")}<select aria-label="Room" id="room">${Array.from({ length: Math.ceil(deck.cards.length / 8) }, (_, i) => `<option value="${i}" ${room === i ? "selected" : ""}>Room ${i + 1}</option>`).join("")}</select>${btn("walk", "Test room", "play", "primary")}</div>${scene}
 <div class="panel"><h3>${spot + 1}. ${places[spot][0]}</h3><p>${math(c.q)}</p>${reveal ? `<div class="hint">${math(retrieval(deck, c, "Visual story"))}</div><div class="content">${math(c.a)}</div><p>${math(c.why)}</p>${btn("story", "Personalise story", "pencil", "outline")}` : btn("reveal", "Reveal association", "eye", "outline")} ${btn("forward", "Next object", "arrow-right")}</div>`,
  );
  $("#room").onchange = (e) => {
    room = +e.target.value;
    spot = 0;
    palace();
  };
}
function signature(a) {
  if (!a.includes("=") || a.length > 110) return "";
  try {
    const parts = a.split("=").map(parseExpr);
    if (parts.length !== 2) return "";
    const names = new Map();
    return cleanExpr(a)
      .replace(/\s/g, "")
      .replace(/sin|cos|tan|exp|log|sqrt|pi|[a-zA-Z]/g, (v) => {
        if (v.length > 1) return v;
        if (!names.has(v)) names.set(v, String.fromCharCode(65 + names.size));
        return names.get(v);
      });
  } catch {
    return "";
  }
}
function mapView() {
  const d = deck,
    start = mapPage * 8,
    cards = d.cards.slice(start, start + 8);
  const groups = new Map(),
    themes = new Map(),
    others = [];
  for (const item of db.decks)
    for (const [i, c] of item.cards.entries()) {
      const key = signature(c.a);
      if (key) {
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push({ item, c, i });
      }
      if (d === item)
        for (const w of terms(c.a + " " + (c.concept || "")))
          themes.set(w, [...(themes.get(w) || []), i + 1]);
      else others.push({ item, c, words: terms(c.a) });
    }
  const concepts = [...themes]
    .filter(([, ids]) => ids.length > 1)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 10);
  const common = [...groups].filter(
    ([, v]) => v.length > 1 && v.some((x) => x.item === d),
  );
  const links = others
    .map((o) => ({ ...o, shared: o.words.filter((w) => themes.has(w)) }))
    .filter((o) => o.shared.length >= 2)
    .sort((a, b) => b.shared.length - a.shared.length)
    .slice(0, 4);
  frame(
    "Knowledge map",
    `<div class="panel"><h3>Shared principles</h3><p>Repeated terms point to steps you can study together. Formula patterns rename variables in order of appearance. Check units before transferring an analogy.</p>
 ${concepts.map(([w, ids]) => btn("group:" + ids[0], esc(w) + " · " + ids.slice(0, 6).join(", "), "", "chip")).join("")}
 ${common
   .slice(0, 8)
   .map(
     ([k, v]) =>
       `<div class="hint"><b>${esc(k)}</b>${v
         .slice(0, 6)
         .map(
           (x) => `<p>${math(x.c.a)} · ${esc(x.item.title.slice(0, 30))}</p>`,
         )
         .join("")}</div>`,
   )
   .join("")}
 ${links.map((x) => `<p>${esc(x.shared.join(" + "))} ↔ ${btn("deck:" + x.item.id, esc(x.item.title.slice(0, 45)), "arrow-up-right", "outline")}</p>`).join("")}
 ${!concepts.length && !common.length && !links.length ? "<p>No repeated terms or matching formula structures yet.</p>" : ""}</div>
 <div class="panel"><h3>Symbol key</h3><p>${dictionary.map(([s, t]) => s + " " + t).join(" · ")}</p></div>
 <div class="row">${mapPage ? btn("prevMap", "Earlier", "arrow-left") : ""}<b>Steps ${start + 1}–${start + cards.length}</b>${start + 8 < d.cards.length ? btn("nextMap", "Later", "arrow-right") : ""}</div>
 ${cards
   .map((c, j) => {
     const i = start + j,
       prev = d.cards[i - 1],
       deps = parents(d, i);
     return `<div class="panel"><div class="eyebrow">${deps.length ? "From " + deps.map((x) => x + 1).join(" + ") + " → " : "Start → "}${i + 1} · ${symbols(c)}</div><h3>${esc(c.concept || terms(c.a).slice(0, 3).join(" · ") || "Step " + (i + 1))}</h3><div class="content">${math(c.a)}</div><p>${math(c.why)}</p>${c.transfer ? `<div class="hint">${math(c.transfer)}</div>` : ""}
 ${prev && c.a.includes("=") && prev.a.includes("=") ? `<div class="hint">Compared with step ${i} · ${verdict(c.a, prev.a)}</div>` : ""}
 ${i ? btn("deps:" + i, "Edit prerequisites", "pencil", "outline") : ""}${c.a.includes("=") ? btn("plot:" + i, "Explore equation", "activity", "outline") : ""}</div>`;
   })
   .join("")}`,
  );
}
function editStep(i, story = false) {
  const c = deck.cards[i];
  pop(
    story ? "Create a visual association" : "Earlier step numbers",
    `${story ? "Imagine a vivid action at this object." : "Separate with commas. Leave blank for an independent idea."}<textarea id="custom">${esc(
      story
        ? retrieval(deck, c, "Visual story")
        : parents(deck, i)
            .map((j) => j + 1)
            .join(", "),
    )}</textarea>`,
    btn("close", "Cancel") +
      btn((story ? "storySave:" : "depsSave:") + i, "Save", "check", "primary"),
  );
}
