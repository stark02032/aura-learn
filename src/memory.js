const minute = 60000,
  day = 1440 * minute;
const routesOfRecall = ["Visual story", "Symbols", "Reasoning", "Initials"];
function retention(c, at = Date.now()) {
  if (!c.last) return null;
  return (
    2 **
    (-Math.max(0, at - c.last) /
      (c.half || Math.max(minute, (c.due - c.last) * 4)))
  );
}
function estimate(d) {
  const data = db.events.filter((e) => e.deck === d.id).slice(-24);
  const speed = data.reduce((s, e) => s + e.seconds, 0);
  const accuracy = (data.filter((e) => e.ok).length + 3) / (data.length + 4);
  const seconds = (speed + 90) / (data.length + 3);
  return {
    accuracy,
    seconds,
    size: Math.max(
      2,
      Math.min(12, Math.floor((300 * accuracy) / Math.max(10, seconds))),
    ),
  };
}
function record(c, d, ok, seconds, hinted) {
  const now = Date.now(),
    gap = now - c.last,
    forecast = retention(c);
  db.events.push({
    deck: d.id,
    step: d.cards.indexOf(c),
    mode: d.mode,
    ok,
    seconds,
    hinted,
    at: now,
    later: gap >= day,
    forecast,
    route: c.pendingRoute,
    delay: c.last ? gap : 0,
  });
  const baseline = c.half || 4 * 60 * minute;
  const slow = seconds > estimate(d).seconds * 1.6;
  const gain = 1 + (1 - (forecast ?? 1)) * 10;
  c.half = ok
    ? Math.min(365 * day, baseline * gain * (slow ? 0.85 : 1.15))
    : Math.max(22 * minute, baseline * 0.22);
  c.last = now;
  c.run = ok ? (c.run || 0) + 1 : 0;
  c.due =
    now +
    (ok
      ? Math.max(5 * minute, Math.round(-Math.log2(0.85) * c.half))
      : 5 * minute);
  c.pendingRoute = c.route || null;
  c.route = null;
}
function profile() {
  const e = db.events.filter((x) => x.delay >= 60 * minute && x.route);
  return routesOfRecall.map((route) => {
    const obs = e.filter((x) => x.route === route);
    return { route, n: obs.length, k: obs.filter((x) => x.ok).length };
  });
}
function assignRoute(c) {
  if (c.route) return;
  const variants = profile();
  const scored = variants.sort(
    (a, b) => (b.k + 1) / (b.n + 2) - (a.k + 1) / (a.n + 2),
  );
  c.route =
    Math.min(...variants.map((x) => x.n)) < 4 || Math.random() < 0.25
      ? routesOfRecall[Math.floor(Math.random() * 4)]
      : scored[0].route;
  save();
}
const dictionary = [
  ["Δ", "change", /change|difference|delta|Δ/i],
  ["∑", "accumulate", /sum|integr|accumul|∫|∑/i],
  ["⇄", "balance", /balance|equilib|equal|=/i],
  ["⊗", "interact", /product|interact|multiply|[*×]/i],
  ["∞", "limit", /limit|infinity|∞/i],
  ["→", "transform", /transform|convert|then|become|next|→/i],
];
const places = [
  ["Door", "door-open"],
  ["Desk", "lamp-desk"],
  ["Window", "panels-top-left"],
  ["Clock", "clock"],
  ["Shelf", "library-big"],
  ["Plant", "sprout"],
  ["Globe", "earth"],
  ["Chest", "box"],
];
function terms(s) {
  const stop = new Set(
    "a an and as at be by can do for from in is it of on or that the this to with your what how why where then into when are use step next each find which frac left right begin end times".split(
      " ",
    ),
  );
  return [
    ...new Set(
      (s.toLowerCase().match(/[\p{L}]{3,}/gu) || []).filter(
        (x) => !stop.has(x),
      ),
    ),
  ];
}
function symbols(c) {
  const keys = dictionary
    .filter((x) => x[2].test(c.a + " " + c.why))
    .map((x) => x[0]);
  return keys.join(" ") || "→";
}
function retrieval(d, c, route) {
  const i = d.cards.indexOf(c),
    place = places[i % 8][0],
    words = terms(c.a);
  const anchor = c.concept || words[0] || c.a.slice(0, 16);
  if (route === "Visual story")
    return (
      c.story ||
      `Picture “${anchor}” on the ${place.toLowerCase()} in room ${1 + Math.floor(i / 8)}. ${c.why ? c.cue : "Imagine it pulling " + (words[1] || "the next symbol") + " into view."}`
    );
  if (route === "Symbols")
    return (
      symbols(c) +
      "  ·  " +
      (c.a.match(/[+\-=*/^∫∑→Δ]+/g) || []).join("  ") +
      "  " +
      words.slice(0, 3).join(" → ")
    );
  if (route === "Reasoning")
    return (
      c.why ||
      (i
        ? "Rebuild from the previous result. " + d.cards[i - 1].a
        : "Start with the given quantities or definition. " + c.cue)
    );
  if (c.a.includes("=") && !/[a-zA-Z]{2,}/.test(c.a))
    return (
      c.a.replace(/=.*/, "= …").replaceAll("$", "") +
      " · Rebuild the right side from the units and operations."
    );
  return c.a.replace(
    /[\p{L}\p{N}]+/gu,
    (w) => Array.from(w)[0] + "·".repeat(Math.min(w.length - 1, 10)),
  );
}
function coaching(d, c) {
  assignRoute(c);
  return `<div class="hint"><div class="eyebrow">${c.route}</div>${math(retrieval(d, c, c.route))}</div><details><summary>Try another memory cue</summary>${routesOfRecall
    .filter((r) => r !== c.route)
    .map((r) => `<p><b>${r}</b> · ${math(retrieval(d, c, r))}</p>`)
    .join("")}</details>`;
}
function parents(d, i) {
  const c = d.cards[i];
  if (Array.isArray(c.requires))
    return [
      ...new Set(
        c.requires
          .filter((n) => Number.isInteger(n) && n > 0 && n <= i)
          .map((n) => n - 1),
      ),
    ];
  if (!i) return [];
  if (["Derive", "Exact recall"].includes(d.mode)) return [i - 1];
  const words = terms(c.a + " " + c.q);
  for (let j = i - 1; j >= Math.max(0, i - 40); j--)
    if (terms(d.cards[j].a).some((w) => words.includes(w))) return [j];
  return [];
}
function pathFor(d) {
  const cards = d.cards,
    ordered = [],
    visited = new Set();
  function visit(i) {
    if (visited.has(i)) return;
    visited.add(i);
    const c = cards[i];
    if (c.last && c.due > Date.now() && c.run > 0) return;
    for (const j of parents(d, i)) visit(j);
    ordered.push(i);
  }
  const priority = (c) => (c.last ? 1 - retention(c) + (c.run ? 0 : 2) : 0.5);
  cards
    .map((c, i) => i)
    .sort((i, j) => priority(cards[j]) - priority(cards[i]))
    .forEach(visit);
  return ordered;
}
function pathView() {
  const d = deck,
    plan = pathFor(d),
    { seconds, size } = estimate(d);
  const count = Math.min(size, plan.length);
  frame(
    "Adaptive path",
    `<div class="panel"><h2>${count ? count + " steps · about " + Math.ceil((seconds * count) / 60) + " min" : "All steps current"}</h2><p>Missed and overdue steps come first, with their prerequisites. ${d.cards.length - plan.length} current steps skipped. The time estimate uses your recent pace.</p>
 <div class="line foot">${count ? btn("adaptive", "Start focused set", "play", "primary") : btn("test", "Practise anyway", "play", "primary")}${btn("map", "Inspect dependencies", "network", "outline")}</div></div>
 ${plan
   .slice(0, 100)
   .map((i, j) => {
     const c = d.cards[i];
     return `<div class="panel"><div class="eyebrow">${j < count ? "Now" : "Later"} · Step ${i + 1} · ${c.last ? Math.round(retention(c) * 100) + "% estimated recall" : "New"}</div><h3>${math(c.q)}</h3><p>${
       parents(d, i).length
         ? "Builds on " +
           parents(d, i)
             .map((n) => n + 1)
             .join(", ")
         : "Starting point"
     } ${c.error ? " · Last difficulty — " + esc(c.error) : ""}</p></div>`;
   })
   .join("")}`,
  );
}
function dashboard() {
  const cards = db.decks.flatMap((d) => d.cards).filter((c) => c.last),
    samples = db.events.filter(
      (e) => e.forecast != null && e.delay >= 60 * minute,
    );
  const forecast = [0, 1, 6, 24, 72, 168].map((h) =>
    cards.length
      ? Math.round(
          (cards.reduce(
            (s, c) => s + retention(c, Date.now() + h * 60 * minute),
            0,
          ) *
            100) /
            cards.length,
        )
      : 0,
  );
  const score = samples.length
    ? Math.round(
        (100 *
          samples.reduce((s, e) => s + (e.forecast - Number(e.ok)) ** 2, 0)) /
          samples.length,
      )
    : null;
  return `<section class="panel section"><h2>Estimated recall without review</h2>${cards.length ? `<div class="bars">${forecast.map((v, i) => `<div><small>${v}%</small><div class="bar" style="height:${v}px"></div>${["Now", "1h", "6h", "1d", "3d", "7d"][i]}</div>`).join("")}</div>` : "<p>Complete a recall attempt to see a forecast.</p>"}<p>Experimental estimates from each step’s difficulty, time and recall history. ${score === null ? "Calibration starts after a one-hour gap." : "Mean squared prediction error " + (score / 100).toFixed(2) + " on " + samples.length + " delayed attempts. Lower is better."}</p></section>
 <h2 class="section">Which cues help you remember?</h2><div class="panel"><p>Study alternates cues while evidence is limited. Only tests at least an hour after the previous attempt count here. These results are exploratory.</p>${profile()
   .map(
     (r) =>
       `<div class="row hint"><b>${r.route}</b><span>${r.k} / ${r.n} recalled</span></div>`,
   )
   .join("")}</div>
 <h2 class="section">Exam history</h2>${
   (db.exams || [])
     .slice(-24)
     .reverse()
     .map(
       (x) =>
         `<p>${esc(x.title)} · ${new Date(x.at).toLocaleDateString()} · ${x.score} / ${x.max} self-marked</p>`,
     )
     .join("") || "<p>Start a mock paper from a session.</p>"
 }`;
}
function mistakes(c, text) {
  if (!text || text === c.a) return "";
  const split = (x) => x.match(/[\p{L}]+|\d+|\s+|./gu) || [];
  const a = split(text),
    b = split(c.a);
  if (a.length * b.length > 160000) return "";
  const dp = Array.from(
    { length: a.length + 1 },
    () => new Uint16Array(b.length + 1),
  );
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      dp[i][j] =
        a[i] === b[j]
          ? 1 + dp[i + 1][j + 1]
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
  let i = 0,
    j = 0,
    out = "",
    missing = [];
  while (i < a.length || j < b.length) {
    if (a[i] === b[j]) {
      out += esc(a[i++]);
      j++;
    } else if (i < a.length && (j === b.length || dp[i + 1][j] >= dp[i][j + 1]))
      out += "<del>" + esc(a[i++]) + "</del>";
    else {
      missing.push(b[j]);
      out += "<ins>" + esc(b[j++]) + "</ins>";
    }
  }
  c.error = missing.some((t) => /[+\-*/^=]/.test(t))
    ? "operator or sign"
    : missing.some((t) => /\d/.test(t))
      ? "number or exponent"
      : missing.length
        ? "word, spacing or symbol"
        : "extra text";
  c.gap = missing.find((t) => t.trim()) || "";
  return `<div class="hint"><small>Text comparison · deleted / inserted</small><div class="content">${out}</div></div>`;
}
