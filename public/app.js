// Small expression language. No dynamic code execution or property access.
const funcs = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  abs: Math.abs,
  sqrt: Math.sqrt,
  exp: Math.exp,
  log: Math.log,
};
function cleanExpr(s) {
  s = s
    .replace(/\$|\\left|\\right|\\,|\\!/g, "")
    .replace(/[×·]/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/\\(cdot|times)/g, "*")
    .replace(/\\(sin|cos|sqrt|pi)/g, "$1");
  for (let i = 0; i < 5; i++)
    s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "(($1)/($2))");
  return s.replaceAll("{", "(").replaceAll("}", ")").trim();
}
function parseExpr(raw) {
  const s = cleanExpr(raw),
    t =
      s.match(
        /(?:\d+\.?\d*|\.\d+)|sin|cos|tan|abs|sqrt|exp|log|pi|[a-zA-Z]|[^\s]/g,
      ) || [];
  if (t.length > 120) throw Error("Shorten the expression to 120 tokens.");
  let i = 0;
  function expr(min = 0) {
    const k = t[i++];
    let left;
    if (k === "-" || k === "+") {
      left = expr(3);
      if (k === "-") left = ["*", "-1", left];
    } else if (k === "(" || Object.hasOwn(funcs, k)) {
      if (k !== "(" && t[i++] !== "(")
        throw Error("Use parentheses after functions.");
      left = expr();
      if (t[i++] !== ")") throw Error("Check parentheses.");
      if (k !== "(") left = [k, left];
    } else if (k && /^(?:[a-zA-Z]|pi|\d+\.?\d*|\.\d+)$/.test(k)) left = k;
    else throw Error("Use numbers, one-letter variables and + − * / ^.");
    while (i < t.length && t[i] !== ")") {
      const implicit = /^[a-zA-Z(]/.test(t[i]),
        op = implicit ? "*" : t[i],
        prec = { "+": 1, "-": 1, "*": 2, "/": 2, "^": 3 }[op];
      if (!prec) throw Error("Unsupported operator.");
      if (prec < min) break;
      if (!implicit) i++;
      left = [op, left, expr(prec + (op === "^" ? 0 : 1))];
    }
    return left;
  }
  const node = expr();
  if (i !== t.length) throw Error("Check parentheses.");
  return node;
}
function value(node, vars) {
  if (typeof node === "string")
    return node === "pi" ? Math.PI : (vars[node] ?? Number(node));
  const [op, l, r] = node,
    a = value(l, vars);
  if (!r) return funcs[op](a);
  const b = value(r, vars);
  return op === "+"
    ? a + b
    : op === "-"
      ? a - b
      : op === "*"
        ? a * b
        : op === "/"
          ? a / b
          : a ** b;
}
function variables(node) {
  return [
    ...new Set([node].flat(Infinity).filter((x) => /^[a-zA-Z]$/.test(x))),
  ];
}
// Exact sparse polynomial operations. For equations compare residuals up to a nonzero constant.
function polynomial(node) {
  let cost = 0;
  function combine(a, b, op) {
    const out = new Map(op === "*" ? [] : a);
    function put(k, v) {
      if (++cost > 30000 || k.length > 48 || v.toString().length > 512)
        throw Error();
      v += out.get(k) || 0n;
      if (v) out.set(k, v);
      else out.delete(k);
    }
    for (const [k, v] of b)
      if (op === "*") {
        for (const [j, w] of a) put([...(j + k)].sort().join(""), v * w);
      } else put(k, op === "-" ? -v : v);
    return out;
  }
  const constant = (n) => new Map(n ? [["", n]] : []);
  function walk(x) {
    if (typeof x === "string") {
      if (/^[a-zA-Z]$/.test(x)) return [new Map([[x, 1n]]), 1n];
      if (!/^-?\d*\.?\d*$/.test(x) || x.length > 32) throw Error();
      return [
        constant(BigInt(x.replace(".", ""))),
        10n ** BigInt(x.split(".")[1]?.length || 0),
      ];
    }
    const [op, l, r] = x,
      [a, b] = walk(l);
    if (op === "^") {
      if (
        b.toString().length > 256 ||
        typeof r !== "string" ||
        !/^\d+$/.test(r) ||
        +r > 12
      )
        throw Error();
      let p = constant(1n);
      for (let i = 0; i < +r; i++) p = combine(p, a, "*");
      return [p, b ** BigInt(r)];
    }
    if (!r) throw Error();
    const [c, d] = walk(r);
    if (op === "/") {
      if (c.size !== 1 || !c.get("")) throw Error();
      return [combine(a, constant(d), "*"), b * c.get("")];
    }
    if (op === "*") return [combine(a, c, "*"), b * d];
    return [
      combine(combine(a, constant(d), "*"), combine(c, constant(b), "*"), op),
      b * d,
    ];
  }
  return walk(node);
}
function compareMath(a, b) {
  try {
    if (
      [a, b].some(
        (s) =>
          /[a-zA-Z]{3,}/.test(cleanExpr(s)) ||
          /\b0\s*\^\s*0\b/.test(cleanExpr(s)),
      )
    )
      return null;
    const sides = (s) => s.split("=").map(parseExpr),
      x = sides(a),
      y = sides(b);
    if (x.length !== y.length || x.length > 2) return null;
    const eq = x.length === 2,
      res = (v) => (eq ? ["-", ...v] : v[0]);
    let [p, m] = polynomial(res(x)),
      [q, n] = polynomial(res(y));
    if (p.size !== q.size) return false;
    if (eq && p.size) {
      const k = p.keys().next().value;
      m = p.get(k);
      n = q.get(k);
      if (!n) return false;
    }
    for (const [k, v] of p)
      if (!q.has(k) || q.get(k) * m !== v * n) return false;
    return true;
  } catch {
    return null;
  }
}
function verdict(a, b) {
  const result = compareMath(a, b);
  return result === true
    ? "Verified polynomial identity or constant rescaling of an equation."
    : result === false
      ? "Different polynomials. This test cannot establish the transformation."
      : "Outside the polynomial checker. Check assumptions and domains manually.";
}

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

let labMode = "",
  searchSteps = [],
  searchIndex = 0,
  labTimer;
const presets = [
  [
    "Motion",
    "s=u*t+a*t^2/2",
    "t",
    { u: 3, a: 2 },
    "Displacement in metres for constant acceleration. Change the starting velocity u or acceleration a.",
  ],
  [
    "Ohm’s law",
    "I=V/R",
    "V",
    { R: 5 },
    "Current in amperes. With resistance R fixed, double the voltage V. What happens to current?",
  ],
  [
    "Induction",
    "E=N*B*A*w*sin(w*t)",
    "t",
    { N: 10, B: 1, A: 2, w: 2 },
    "A rotating coil has flux per turn BA cos(ωt). Here w is angular speed. Watch the sign reverse.",
  ],
  [
    "Oscillator",
    "x=A*cos(w*t)",
    "t",
    { A: 5, w: 2 },
    "Ideal harmonic motion. Compare displacement in a spring with charge in an ideal LC circuit.",
  ],
];
function lab(input, note) {
  const raw = deck.source || deck.title;
  const id = /binary search/i.test(raw)
    ? 4
    : /ohm|resist/i.test(raw)
      ? 1
      : /induct|flux/i.test(raw)
        ? 2
        : /oscillat/i.test(raw)
          ? 3
          : 0;
  const candidates = deck.cards
    .map((c) => cleanExpr(c.a))
    .filter((s) => /^[a-zA-Z]\s*=/.test(s));
  const initial = input ?? deck.simulation?.formula ?? candidates.at(-1);
  frame(
    "Simulation lab",
    `<div class="panel"><div class="line">${presets.map(([n], i) => btn("preset:" + i, n, "", "chip")).join("")}${btn("binary", "Binary search", "", "chip")}${btn("custom", "Custom formula", "", "chip")}${btn("chain", "Linked equations", "", "chip")}</div><div id="model"></div></div>
 <div class="panel"><h2>Verify a transformation</h2><p>Use single-letter variables and explicit products. The checker supports polynomial identities and equivalent equations up to nonzero constant scaling. Keep any domain restrictions.</p><label>Before<input id="before" value="${esc(candidates[0] || "2*(x+3)")}"></label><label>After<input id="after" value="${esc(candidates[1] || "2*x+6")}"></label>${btn("verify", "Compare", "check", "primary")}<div id="verdict" role="status"></div></div>`,
  );
  if (initial)
    formula([
      "Your model",
      initial,
      "",
      {},
      note ||
        deck.simulation?.note ||
        "Choose the horizontal axis and adjust the remaining variables.",
    ]);
  else if (id === 4) binary();
  else formula(presets[id]);
}
function formula([title, formulaText, axis, defaults, note]) {
  clearInterval(labTimer);
  labTimer = null;
  $("#model").innerHTML =
    `<h2 class="section">${esc(title)}</h2><p>${esc(note)}</p><label>Equation<input id="expression" maxlength="220" value="${esc(formulaText)}"></label><small>Use one letter per variable, * for multiplication, ^ for powers, sin, cos, tan, sqrt, abs, log or exp.</small><div class="line">${btn("graph", "Plot equation", "chart-line", "primary")}</div><div id="graph"></div>`;
  plot(axis, defaults);
}
function plot(axis, defaults = {}) {
  clearInterval(labTimer);
  labTimer = null;
  const target = $("#graph");
  try {
    const parts = cleanExpr($("#expression").value).split("=");
    if (
      parts.length > 2 ||
      (parts.length === 2 && !/^[a-zA-Z]$/.test(parts[0].trim()))
    )
      throw Error("Isolate one variable on the left first.");
    const tree = parseExpr(parts.at(-1)),
      names = variables(tree),
      output = parts.length === 2 ? parts[0].trim() : "f";
    if (
      !names.length ||
      names.length > 10 ||
      (parts.length === 2 && names.includes(output))
    )
      throw Error(
        "Use 1–10 independent input variables and isolate the output.",
      );
    if (!names.includes(axis))
      axis = names.includes("t") ? "t" : names.includes("x") ? "x" : names[0];
    target.innerHTML = `<div class="row"><label>Horizontal axis <select id="axis">${names.map((n) => `<option ${n === axis ? "selected" : ""}>${n}</option>`).join("")}</select></label><span id="readout"></span></div><svg id="plot" viewBox="0 0 620 250"></svg>
 ${[axis, ...names.filter((n) => n !== axis)].map((n) => `<label class="slider"><b>${n}</b><input type="range" min="${n === "t" ? 0 : -10}" max="20" step=".1" data-var="${n}" value="${defaults[n] ?? (n === axis ? 1 : 2)}"><output></output></label>`).join("")}<div class="line">${btn("play", "Play / pause", "play", "outline")}<small>Move the sliders to explore cause and effect.</small></div>`;
    const controls = [...target.querySelectorAll("input")],
      vars = {};
    function refresh() {
      for (const el of controls) {
        vars[el.dataset.var] = +el.value;
        el.nextElementSibling.value = el.value;
      }
      const lo = +controls[0].min,
        hi = +controls[0].max,
        current = vars[axis],
        v = value(tree, vars);
      const points = Array.from({ length: 301 }, (_, i) =>
          value(tree, { ...vars, [axis]: lo + (i * (hi - lo)) / 300 }),
        ),
        finite = points.filter(Number.isFinite);
      const bottom = Math.min(0, ...finite),
        top = Math.max(0.01, ...finite),
        y = (z) => 212 - (186 * (z - bottom)) / (top - bottom),
        x = (z) => 55 + (535 * (z - lo)) / (hi - lo);
      const pretty = (z) =>
        Number.isFinite(z) ? Number(z.toPrecision(4)) : "undefined";
      $("#readout").textContent = output + " = " + pretty(v);
      let path = "",
        pen = false;
      points.forEach((z, i) => {
        if (!Number.isFinite(z)) {
          pen = false;
          return;
        }
        path += (pen ? "L" : "M") + (55 + (i * 535) / 300) + " " + y(z);
        pen = true;
      });
      $("#plot").innerHTML =
        `<path stroke="#94ac9f" d="M55 ${y(0)}H590M${x(0)} 26V212"/><path stroke="#146149" stroke-width="3" fill="none" d="${path}"/><g font-size="13" fill="#315d4f"><text x="5" y="20">${pretty(top)}</text><text x="5" y="218">${pretty(bottom)}</text><text x="55" y="238">${lo}</text><text x="580" y="238">20</text><text x="320" y="238">${axis}</text></g>${Number.isFinite(v) ? `<circle cx="${x(current)}" cy="${y(v)}" r="7" fill="#ea884c"/>` : ""}`;
    }
    controls.forEach((el) => (el.oninput = refresh));
    $("#axis").onchange = (e) => plot(e.target.value, vars);
    target.querySelector('[data-act="play"]').onclick = () => {
      if (labTimer) {
        clearInterval(labTimer);
        labTimer = null;
        return;
      }
      labTimer = setInterval(() => {
        if (!controls[0].isConnected) {
          clearInterval(labTimer);
          labTimer = null;
          return;
        }
        const el = controls[0];
        el.value = +el.value >= hiLimit(el) ? el.min : +el.value + 0.1;
        refresh();
      }, 45);
    };
    refresh();
  } catch (e) {
    target.textContent = e.message;
  }
}
function hiLimit(el) {
  return Number(el.max);
}
function binary() {
  clearInterval(labTimer);
  labTimer = null;
  $("#model").innerHTML =
    `<h2 class="section">Binary search</h2><label>Sorted numbers<input id="numbers" value="2, 5, 7, 11, 18, 23, 30, 45, 51"></label><label>Target<input id="needle" type="number" value="23"></label>${btn("run", "Run search", "play", "primary")}<div id="trace"></div>`;
  trace();
}
function trace() {
  const a = $("#numbers")
      .value.split(/[,\s]+/)
      .filter(Boolean)
      .map(Number),
    t = Number($("#needle").value);
  if (
    !a.length ||
    a.length > 60 ||
    a.some((v, i) => !Number.isFinite(v) || v < a[i - 1]) ||
    !$("#needle").value
  )
    throw Error("Enter 1–60 numbers in ascending order and a target.");
  searchSteps = [];
  searchIndex = 0;
  let l = 0,
    r = a.length - 1;
  while (l <= r) {
    const mid = Math.floor((l + r) / 2),
      v = a[mid];
    searchSteps.push({
      a,
      l,
      r,
      mid,
      why:
        v === t
          ? "Found at index " + mid
          : v < t
            ? v + " < " + t + " → low becomes " + (mid + 1)
            : v + " > " + t + " → high becomes " + (mid - 1),
    });
    if (v === t) break;
    if (v < t) l = mid + 1;
    else r = mid - 1;
  }
  if (l > r)
    searchSteps.push({
      a,
      l,
      r,
      mid: -1,
      why: "No candidates remain. Target absent.",
    });
  traceView();
}
function traceView() {
  const { a, l, r, mid, why } = searchSteps[searchIndex];
  $("#trace").innerHTML =
    `<div class="line section">${a.map((n, i) => `<b class="cell ${i === mid ? "mid" : i < l || i > r ? "out" : ""}">${n}</b>`).join("")}</div><p>low ${l} · high ${r} · mid ${mid < 0 ? "—" : mid}</p><div class="hint">${esc(why)}</div><div class="row">${searchIndex ? btn("traceBack", "Previous", "arrow-left") : ""}${searchIndex + 1 < searchSteps.length ? btn("traceNext", "Next comparison", "arrow-right", "primary") : btn("run", "Restart", "rotate-ccw")}</div>`;
  paint();
}

function chain() {
  clearInterval(labTimer);
  labTimer = null;
  const lines = deck.cards
    .map((c) => cleanExpr(c.a))
    .filter((s) => /^[A-Za-z]\s*=[^=]+$/.test(s));
  $("#model").innerHTML =
    `<h2 class="section">Linked equations</h2><p>Give each result its own letter. The lab resolves dependencies and recalculates downstream values. Only independent inputs get sliders.</p><textarea id="system" maxlength="3000" spellcheck="false">${esc(lines.length ? lines.slice(0, 20).join("\n") : "a=F/m\nv=u+a*t\ns=u*t+a*t^2/2")}</textarea><div class="line">${btn("solveChain", "Build model", "network", "primary")}${btn("exampleChain", "Load motion example", "activity", "outline")}</div><div id="chainResult"></div>`;
  solveChain();
}
function solveChain() {
  const target = $("#chainResult");
  try {
    const rows = $("#system")
      .value.split(/\n+/)
      .filter((s) => s.trim());
    if (!rows.length || rows.length > 20) throw Error("Use 1–20 equations.");
    const definitions = new Map(),
      order = [],
      inputs = new Set(),
      finished = new Set(),
      pending = new Set();
    for (const row of rows) {
      const [name, text, ...more] = row.split("=").map((s) => s.trim());
      if (
        !/^[A-Za-z]$/.test(name) ||
        !text ||
        more.length ||
        definitions.has(name)
      )
        throw Error(
          "Isolate a different single letter on the left of each equation.",
        );
      const tree = parseExpr(text);
      definitions.set(name, { tree, text, deps: variables(tree) });
    }
    function resolve(name) {
      if (finished.has(name)) return;
      if (pending.has(name))
        throw Error(
          "Circular dependency at " +
            name +
            ". Express one quantity as an independent input.",
        );
      if (!definitions.has(name)) {
        inputs.add(name);
        return;
      }
      pending.add(name);
      definitions.get(name).deps.forEach(resolve);
      pending.delete(name);
      finished.add(name);
      order.push(name);
    }
    for (const key of definitions.keys()) resolve(key);
    target.innerHTML = `<div class="section"><h3>Inputs</h3>${[...inputs].map((n) => `<label class="slider"><b>${n}</b><input type="range" min="-20" max="20" step=".1" data-var="${n}" value="2"><output></output></label>`).join("") || "<p>All inputs are constants.</p>"}</div><h3>Calculation order</h3><div id="outputs"></div><small>Arithmetic model only. Check physical limits and units separately.</small>`;
    const controls = [...target.querySelectorAll("input")];
    function update(changed) {
      const vars = {},
        affected = new Set([changed]);
      controls.forEach((el) => {
        vars[el.dataset.var] = +el.value;
        el.nextElementSibling.value = el.value;
      });
      $("#outputs").innerHTML = order
        .map((n, i) => {
          const { deps, tree, text } = definitions.get(n);
          if (deps.some((x) => affected.has(x))) affected.add(n);
          const v = deps.some((x) => !Number.isFinite(vars[x]))
            ? NaN
            : value(tree, vars);
          vars[n] = v;
          return `<div class="hint ${affected.has(n) ? "changed" : ""}"><small>${i + 1} · ${deps.join(" + ") || "Constant"} → ${n}</small><div class="row"><b>${n} = ${esc(text)}</b><strong>${Number.isFinite(v) ? Number(v.toPrecision(6)) : "undefined"}</strong></div></div>`;
        })
        .join("");
    }
    controls.forEach((el) => (el.oninput = () => update(el.dataset.var)));
    update();
  } catch (err) {
    target.textContent = err.message;
  }
  paint();
}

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

function original(d) {
  return (d.source || d.cards.map((c) => c.a).join("\n")).replace(
    /\r\n?/g,
    "\n",
  );
}
function fullTest() {
  frame(
    "Full reconstruction",
    `<div class="panel"><p>Reproduce the complete source, including spaces and blank lines. Line endings are normalised. Compare and correct as often as needed.</p><textarea id="whole" rows="14" spellcheck="false" placeholder="Write from memory…"></textarea><div class="line">${btn("compareAll", "Compare to original", "scan-text", "primary")}${btn("nextError", "Jump to first difference", "locate", "outline")}</div><div id="allResult"></div></div>`,
  );
  const owner = deck;
  const field = $("#whole");
  field.value = owner.reconstructionDraft || "";
  field.oninput = () => {
    owner.reconstructionDraft = field.value;
    save();
  };
}
function compareAll(jump) {
  const field = $("#whole"),
    text = field.value,
    target = original(deck);
  let pos = 0;
  while (pos < target.length && text[pos] === target[pos]) pos++;
  if (text === target) {
    $("#allResult").innerHTML =
      '<div class="hint">Exact match across the whole source.</div>';
    return;
  }
  const before = text.slice(0, pos).split("\n");
  if (jump) {
    field.focus();
    field.setSelectionRange(pos, pos + 1);
  }
  const a = text.split("\n"),
    b = target.split("\n"),
    out = [];
  for (let i = 0; i < Math.max(a.length, b.length) && out.length < 12; i++) {
    if (a[i] === b[i]) continue;
    const show = (s) =>
      s === undefined
        ? "[missing line]"
        : s === ""
          ? "[empty line]"
          : s.replaceAll(" ", "·").replaceAll("\t", "⇥");
    out.push(
      `<div class="hint">Line ${i + 1}<br><del>${esc(show(a[i]))}</del><br><ins>${esc(show(b[i]))}</ins></div>`,
    );
  }
  $("#allResult").innerHTML =
    `<p>First difference at line ${before.length}, column ${before.at(-1).length + 1}. Showing up to 12 differing lines. Dots represent spaces.</p>${out.join("")}`;
}
function coverage() {
  const d = deck;
  const total = Math.ceil((d.chapters?.[0]?.count || d.cards.length) / 8);
  const detail =
    d.subject === "Local notes"
      ? `<h3>Chapter coverage</h3><p>All ${d.cards.length} prompts remain linked to your original text. Open a set or add detailed AI teaching to this session for a single section. Each generation sends the selected text to your selected AI provider.</p>
 ${Array.from({ length: total }, (_, i) => {
   const cards = d.cards.slice(
       i * 8,
       Math.min(i * 8 + 8, d.chapters?.[0]?.count || d.cards.length),
     ),
     complete = cards.filter((c) => c.last).length;
   const child = db.decks.find((x) => x.parent === d.id && x.section === i);
   return `<div class="row hint"><div><b>Set ${i + 1}</b> · ${complete}/${cards.length} attempted<br><small>${esc(cards[0].a.slice(0, 50))}</small></div><div class="line">${btn("section:" + i, "Study", "play", "outline")}${child ? btn("deck:" + child.id, "AI lesson", "book-open", "outline") : cloud ? btn("expand:" + i, "Generate AI set", "sparkles", "outline") : ""}</div></div>`;
 }).join("")}`
      : `<p>Use the original passage for complete practice. AI lessons select key ideas and may omit details.</p>${d.source || d.attachments?.some((x) => ["PDF", "Text", "Note"].includes(x.kind)) ? btn("allLocal", "Add complete local set", "layers", "outline") : ""}`;
  frame(
    "Source & coverage",
    `<div class="panel">${detail}<details><summary>Original text</summary><div class="content">${esc(original(d))}</div></details></div>`,
  );
}
async function expandSection(i) {
  const d = deck;
  if (!cloud) return settings();
  const passage = d.cards
    .slice(i * 8, Math.min(i * 8 + 8, d.chapters?.[0]?.count || d.cards.length))
    .map((c) => c.a)
    .join("\n");
  await create(undefined, {
    source: passage,
    mode: d.mode,
    cloud: true,
    appendTo: d,
    parent: d.id,
    section: i,
  });
}
function contrast(c, d, a) {
  if (!a.trim() || c.a === a) return "";
  const other = d.cards.find((x) => x !== c && x.a.trim() === a.trim());
  if (!other) return "";
  return `<div class="hint"><b>This answer belongs to step ${d.cards.indexOf(other) + 1}.</b><p>${math(other.q)}</p><p>Here the prompt is ${math(c.q)}</p></div>`;
}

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

const guideCache = new Map();
const guideRequests = {
  audit:
    "Review this worked solution critically. Solve the original problem independently, compare every important step, verify assumptions, units, signs and boundary cases. Point out omitted subparts or uncertain claims, and give corrections with supporting calculations. Do not claim verification you cannot perform.",
  explain:
    "Teach the idea behind the current step from first principles. Connect it to the preceding step if relevant. Give a fully worked example and finish with a question that tests understanding.",
  simpler:
    "Use a different, simpler explanation of this step with a concrete analogy and its limits. Break down the hardest part. Do not skip reasoning.",
  example:
    "Create and solve a new application of the same idea. Explain each transition. End with a slightly different practice problem for me.",
  nudge:
    "Give a hint during active recall. Offer only the next small clue as a question, without the answer, completed expression or solution.",
  feedback:
    "Assess the typed attempt for meaning and correctness independently. Accept valid alternative wording and equivalent expressions. Identify the first actual mistake if present and show how to repair it. If the reference is incorrect, say so. End with one short transfer question. Do not invent errors.",
  recap:
    "Use this session's actual attempts to plan my next practice. Explain the most important weakness or give a harder transfer problem if everything was recalled. Include a short retrieval exercise.",
};
function guideBox(actions, automatic = false) {
  if (!cloud) return "";
  return `<section class="guide"><div class="eyebrow">${icon("sparkles")} ${isGemini(model) ? "Gemini" : "ChatGPT · " + esc(model)}</div><div class="guideText" role="status"></div><div class="line">${actions.map(([id, label]) => btn("guide:" + id, label, "", "chip")).join("")}${btn("tutor", "Ask a question", "message-circle", "chip")}</div><small>${actions[0]?.[0] === "audit" ? "Shares your source and solution for a second AI review. Check important results independently." : automatic ? "Check answer sends unmatched attempts for AI feedback." : "AI requests share the relevant step and attempt with your AI engine."}</small></section>`;
}
const autoFeedback = (d) =>
  cloud &&
  d.subject === "AI session" &&
  d.mode !== "Exact recall" &&
  sessionStorage.getItem(feedbackKey(isGemini(model))) === "on";
let sessionResults = [];
function guideInfo(action) {
  if (action === "audit")
    return {
      originalProblem: deck.source,
      proposedSolution: deck.solution,
      checks: deck.checks,
      limitations: deck.limitations,
    };
  if (action === "recap") return { results: sessionResults };
  const { c, d } = queue[index],
    n = d.cards.indexOf(c);
  return {
    lesson: d.title,
    mode: d.mode,
    step: n + 1,
    previous: n ? d.cards[n - 1].a : null,
    question: c.q,
    problemContext:
      chapterFor(d, c)?.source ||
      (d.subject === "AI session" && d.source ? d.source : undefined),
    answer: c.a,
    explanation: c.why,
    evidence: c.evidence,
    attempt: $("#answer")?.value,
    misses: c.misses || 0,
  };
}
async function runGuide(action) {
  const box = $(".guide"),
    target = $(".guideText");
  if (!box || !cloud || !guideRequests[action] || box.dataset.loading) return;
  const owner = lessonOwner();
  const context = { ...guideInfo(action), ...savedMemory(owner) };
  const answering = $("#answer");
  const key = JSON.stringify([
    model,
    action,
    context,
    action === "audit" ? deck.id : null,
  ]);
  box.dataset.loading = "1";
  target.textContent = "Preparing guidance…";
  try {
    let text = guideCache.get(key);
    if (!text) {
      const files =
        action === "audit"
          ? (
              await material(
                deck.source,
                (deck.attachments || []).filter(
                  (x) =>
                    ["Image", "Office"].includes(x.kind) ||
                    (x.kind === "PDF" &&
                      !deck.source?.includes("--- " + x.file.name + " ---")) ||
                    (x.kind === "Text" &&
                      x.file.size <= 18000 &&
                      /\.(txt|md|csv|json)$/i.test(x.file.name)),
                ),
                true,
              )
            ).files
          : [];
      const response = await api("tutor", {
        files,
        model,
        context,
        history: (owner?.dialogue || [])
          .slice(-10)
          .map(({ question, text }) => ({ question, text })),
        question: guideRequests[action],
      });
      text = response.text;
      if (!text) throw Error("No feedback received.");
      if (guideCache.size >= 200)
        guideCache.delete(guideCache.keys().next().value);
      guideCache.set(key, text);
      recordGuide(owner, action, context, text);
    }
    if (target.isConnected) {
      if (answering && !answering.readOnly) {
        usedHint = true;
        updateCheckpoint();
      }
      target.innerHTML = math(text);
    }
  } catch (e) {
    target.textContent = e.message + " You can keep studying and retry.";
    if (usageError(e.message))
      target.insertAdjacentHTML("beforeend", " " + manageUsage());
  } finally {
    delete box.dataset.loading;
  }
}

// Layered vector landscape for the study desk.
function scenery() {
  let seed = 241;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function pine(x, y, h, fill) {
    let p = "M0 0";
    for (let s = 1; s >= -1; s -= 2) {
      if (s < 0) p += "L0 100M0 0";
      for (let k = 1; k < 13; k++) {
        let w = (k + 2) * s * 1.15,
          b = k * 7.4;
        p += `L${w * 0.53} ${b - 6} L${w * (0.81 + rand() * 0.32)} ${b + rand() * 3} l${-w * 0.22} -1 l${w * 0.32} 3 L${w * 0.47} ${b + 1}`;
      }
      p += "L0 93Z";
    }
    return `<g transform="translate(${x} ${y - h}) scale(${h / 100})" fill="${fill}"><rect x="-1.2" y="28" width="2.4" height="74"/><path d="${p}"/></g>`;
  }
  function bank(x, y, w, b, h, color, step) {
    let path = "",
      trees = "";
    for (let i = 0; i <= w; i += step) {
      const z = y + (b * i) / w + 4 * Math.sin(i * 0.035) + rand() * 2;
      path += (i ? "L" : "M") + (x + i) + " " + z;
      trees += pine(x + i, z + 3, h * (rand() + 0.3), color);
    }
    return `<path fill="${color}" d="${path}L${x + w} 310H${x}Z"/>` + trees;
  }
  const sky = `<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#72b7ae"/><stop offset=".46" stop-color="#ffdea2"/><stop offset="1" stop-color="#f7976a"/></linearGradient>
 <linearGradient id="water" x2="0" y2="1"><stop stop-color="#ffda92"/><stop offset=".26" stop-color="#8dbdad"/><stop offset="1" stop-color="#246767"/></linearGradient>
 <linearGradient id="fade"><stop stop-color="#0f3935"/><stop offset=".32" stop-color="#123d38"/><stop offset=".62" stop-color="#103a38" stop-opacity="0"/></linearGradient>
 <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".68" numOctaves="3" stitchTiles="stitch"/></filter></defs>
 <rect width="1150" height="310" fill="url(#sky)"/>
 <circle cx="815" cy="109" r="87" fill="#fff2b5" opacity=".17"/><circle cx="815" cy="109" r="65" fill="#fff2b5" opacity=".25"/><circle cx="815" cy="109" r="46" fill="#fff4c6"/>
 <path d="M503 96h199L634 90 610 87 584 92ZM905 65h163l-36-5-21 1-33-4-11 3ZM830 115h119l-36-4-30 1-8-2Z" fill="#fff4cd" opacity=".66"/>
 <path d="M250 170L500 90 600 115 667 80 766 132 815 119 856 134 981 76 1150 151V218H250" fill="#cd9e7d"/>
 <path d="M480 101L594 65 675 132 711 113 788 148 898 118 940 89 962 94 1040 50 1150 113V203H480Z" fill="#829d8e"/>
 <path d="M1040 50L950 126 979 90 938 114 954 90 962 94Z M594 65L675 132 606 95 621 111Z" fill="#f0d3a3"/>
 <path d="M300 22L528 51 634 132 670 126 765 176 881 142 964 131 1150 40V205H300" fill="#528683"/>
 <path d="M420 74L634 157 720 168 823 188 911 165 978 143 1074 78 1150 98V202H420" fill="#366f6e"/>
 <rect x="430" y="184" width="720" height="126" fill="url(#water)"/>`;
  let ripples = "",
    birds = "";
  for (let i = 0; i < 92; i++) {
    const light = i % 2;
    ripples += `<rect fill="${light ? "#fff5b6" : "#f3eaca"}" opacity="${light ? 0.7 : 0.35}" x="${light ? 770 + rand() * 65 : 555 + rand() * 540}" y="${187 + rand() * 87}" width="${rand() * 38 + 3}" height="${rand() * 2}"/>`;
  }
  for (const [x, y, k] of [
    [715, 54, 0.9],
    [737, 45, 0.67],
    [755, 62, 0.42],
    [690, 67, 0.47],
    [929, 84, 0.5],
  ])
    birds += `<path transform="translate(${x} ${y}) scale(${k})" d="M-12 -3Q-4 -4 0 1Q4 -6 13 -6Q5 -4 0 4Q-4 -2 -12 -3" fill="#24534c"/>`;
  return `<svg class="scene" viewBox="0 0 1150 310" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${sky}${ripples}${birds}
 <path d="M400 99L623 160 730 188 659 194 727 204H400M1150 98L998 155 876 189 1009 195 945 213H1150" fill="#275c58"/>
 ${bank(308, 112, 380, 162, 30, "#1c514b", 6)}${bank(915, 269, 240, -118, 39, "#205753", 6)}
 <path d="M468 219Q605 202 722 268Q788 278 890 267Q970 236 1150 211V310H468" fill="#13433e"/>
 ${bank(397, 190, 260, 90, 64, "#103b37", 9)}${bank(977, 265, 180, -42, 73, "#103b37", 9)}
 <g transform="translate(825 210)"><path fill="#f7cc77" d="M0 50L35 1 68 50Z"/><path fill="#da8050" d="M35 1L87 12 113 48 68 50Z"/><path fill="#803f2c" d="M24 50L35 13 52 50Z"/><path fill="#ffdc87" d="M29 50L35 28 42 50Z"/><path fill="none" stroke="#fff3c5" d="M-14 52L35 1 87 12 123 50M35 1L68 50"/></g>
 ${pine(1066, 285, 218, "#0a3534")}${pine(1125, 266, 282, "#0a3332")}${pine(1013, 287, 128, "#0a3432")}${pine(528, 269, 206, "#103e39")}
 <path fill="#0c3432" d="M400 228L639 258 758 294 859 281 954 289 1150 245V310H400Z"/>
 <rect width="1150" height="310" fill="url(#fade)"/><rect width="1150" height="310" filter="url(#grain)" opacity=".085"/></svg>`;
}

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

function linkDialog() {
  pop(
    "Add links",
    `Paste one public HTTPS URL per line. Web pages become readable snapshots. Direct documents and recordings are saved as files. YouTube imports available captions only.
 <textarea id="urls" rows="5" placeholder="https://…"></textarea><small>Use public sources you’re allowed to access. Private pages and sign-in links are unsupported.</small><div id="linkStatus" role="status"></div>`,
    btn("close", "Cancel") +
      btn("importLinks", "Import links", "link", "primary"),
  );
  $("#urls").focus();
}
async function importLinks() {
  const field = $("#urls"),
    status = $("#linkStatus"),
    button = $('[data-act="importLinks"]');
  const urls = [
    ...new Set(
      field.value
        .split(/\n+/)
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  ];
  if (!urls.length) return field.focus();
  const failures = [];
  button.disabled = field.disabled = true;
  for (const [i, url] of urls.entries()) {
    if (!field.isConnected || !modal.open) break;
    status.textContent = `Importing ${i + 1} of ${urls.length}…`;
    try {
      const u = new URL(url);
      if (u.protocol !== "https:" || u.username || u.password)
        throw Error("Use a public HTTPS address.");
      const response = await fetch("/import-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: u.href }),
      });
      const header = response.headers.get("X-Aura-File");
      if (!header)
        throw Error(
          (await response.json()).error || "Unable to read the link.",
        );
      const { name, type } = JSON.parse(decodeURIComponent(header));
      const file = new File([await response.blob()], name, { type });
      if (!field.isConnected || !modal.open) break;
      attachments.push({
        file,
        kind: classify(file),
        id: crypto.randomUUID(),
        url: u.href,
        imported: Date.now(),
      });
      renderTray();
      await saveDraft();
    } catch (e) {
      failures.push({ url, error: e.message });
    }
  }
  if (!field.isConnected || !modal.open) return;
  if (!failures.length) return modal.close();
  field.value = failures.map((f) => f.url).join("\n");
  status.textContent = failures.map((f) => f.error).join("\n");
  field.disabled = button.disabled = false;
}
let activeRecording;
function transcribeDialog(i) {
  const item = attachments[i];
  if (!item) return;
  pop(
    "Transcribe on this Mac",
    `<b>${esc(item.file.name)}</b><p>Whisper will recognise speech locally. Review the timestamps, terms and numbers before saving a separate study note. Your original recording stays attached.</p>
 <label>Spoken language <select id="speechLanguage"><option value="auto">Auto-detect</option><option value="en">English</option><option value="hi">Hindi</option><option value="gu">Gujarati</option><option value="mr">Marathi</option></select></label>
 <div role="status" id="speechStatus"></div>`,
    btn("close", "Cancel") +
      btn("speech:" + i, "Transcribe", "audio-lines", "primary"),
  );
}
async function transcribe(i) {
  const item = attachments[i],
    stage = $("#speechStatus");
  const lang = $("#speechLanguage").value;
  const cancel = new AbortController();
  modal.addEventListener("close", () => cancel.abort(), { once: true });
  $('[data-act^="speech:"]').disabled = true;
  stage.textContent =
    "Listening locally… Longer recordings take more time. Close this window to cancel.";
  try {
    const response = await fetch("/transcribe", {
      method: "POST",
      headers: {
        "Content-Type": "application/octet-stream",
        "X-Language": lang,
      },
      body: item.file,
      signal: cancel.signal,
    });
    const data = await response.json();
    if (data.error) throw Error(data.error);
    if (!stage.isConnected || cancel.signal.aborted) return;
    activeRecording = item;
    modal.innerHTML = `<h2>Review transcript</h2><p>Check the draft against the recording. This text will be included when you generate a lesson.</p><div id="listen"></div><textarea id="transcript" rows="11"></textarea><div class="line">${btn("close", "Discard")}${btn("attachTranscript", "Save transcript", "check", "primary")}</div>`;
    const player = document.createElement(
      item.kind === "Video" ? "video" : "audio",
    );
    player.controls = true;
    player.src = URL.createObjectURL(item.file);
    $("#listen").append(player);
    modal.addEventListener(
      "close",
      () => {
        player.pause();
        URL.revokeObjectURL(player.src);
        activeRecording = null;
      },
      { once: true },
    );
    $("#transcript").value = data.text;
    paint();
  } catch (e) {
    if (!stage.isConnected) return;
    stage.textContent = e.message;
    $('[data-act^="speech:"]').disabled = false;
  }
}
async function keepTranscript() {
  const field = $("#transcript");
  if (!field.value.trim()) return field.focus();
  const file = new File(
    [field.value],
    activeRecording.file.name + " · Transcript",
    { type: "text/plain" },
  );
  attachments.push({
    kind: "Note",
    id: crypto.randomUUID(),
    file,
    recording: activeRecording.id,
  });
  await saveDraft();
  renderTray();
  modal.close();
}
function sourceLink(item) {
  if (!item.url || !item.url.startsWith("https://")) return "";
  return `<a class="sourceLink" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" title="Open original link">${icon("external-link")}${esc(new URL(item.url).hostname)}</a>`;
}

function lessonOwner() {
  if ($("main progress")) return queue?.[index]?.d;
  if ($(".done") && review) return null;
  if ($("main .study")) return deck;
  return null;
}
function savedMemory(d) {
  return {
    preferences: db.preferences || "",
    lessonNotes: d?.privateNotes || "",
  };
}
function memoryPanel(d) {
  const turns = d.dialogue || [],
    help = d.explanations || [];
  return `<details class="panel savedAI"><summary>${icon("brain")} Study memory · ${turns.length} messages from your tutor · ${help.length} explanations</summary>
 <p>Stored in this browser. Your latest 20 tutor exchanges and lesson notes can accompany new questions in this lesson.</p>
 <div class="line">${btn("lessonNotes", "Lesson notes", "notebook-pen", "outline")}${cloud ? btn("tutor", "Continue conversation", "sparkles", "primary") : ""}${turns.length || help.length ? btn("forgetChat", "Clear history", "trash-2", "outline") : ""}</div>
 ${d.privateNotes ? `<div class="hint">${esc(d.privateNotes)}</div>` : ""}
 ${[...turns, ...help]
   .sort((a, b) => b.at - a.at)
   .map(
     (t) =>
       `<details><summary>${esc(t.label || t.question)}</summary><div class="content">${math(t.text)}</div></details>`,
   )
   .join("")}</details>`;
}
function memoryEditor(lesson) {
  const data = lesson ? deck.privateNotes : db.preferences;
  pop(
    lesson ? "Remember for this lesson" : "Remember across lessons",
    `${lesson ? "Add corrections, learning goals or reminders for this topic." : "Choose what you want the tutor to use in every lesson, such as your course, language and preferred depth. Other lessons’ chats stay separate."}
 <textarea id="memoryText" rows="7" placeholder="What should your tutor remember?">${esc(data || "")}</textarea>
 <small>Saved on this browser and included in relevant AI requests. Save an empty note to forget it. This does not change provider account memory.</small>`,
    btn("close", "Cancel") +
      btn(
        lesson ? "saveLessonNote" : "savePreference",
        "Save",
        "check",
        "primary",
      ),
  );
}
async function memoryAction(act) {
  if (act === "preferences" || act === "lessonNotes")
    return memoryEditor(act === "lessonNotes");
  if (act === "forgetChat")
    return pop(
      "Clear saved AI history?",
      "Remove this lesson’s saved conversation and explanations from this browser. Your personal notes and progress stay.",
      btn("close", "Cancel") +
        btn("confirmForget", "Clear", "trash-2", "primary"),
    );
  if (act === "confirmForget") {
    deck.dialogue = [];
    deck.explanations = [];
    currentTutor = null;
    guideCache.clear();
  }
  if (act === "savePreference") db.preferences = $("#memoryText").value.trim();
  if (act === "saveLessonNote")
    deck.privateNotes = $("#memoryText").value.trim();
  await save();
  modal.close();
  if (act !== "savePreference") openDeck(deck);
}
function recordGuide(owner, action, context, text) {
  if (!owner) return;
  const label = {
    explain: "Step explanation",
    simpler: "Simpler explanation",
    example: "Worked example",
    feedback: "Answer feedback",
    audit: "Solution review",
    recap: "Practice plan",
    nudge: "Recall hint",
  }[action];
  const entry = {
    label: label + (context.step ? " · Step " + context.step : ""),
    text,
    at: Date.now(),
  };
  const list = (owner.explanations ??= []);
  if (!list.some((x) => x.label === entry.label && x.text === text)) {
    list.push(entry);
    save();
  }
}

// IndexedDB stores binary data separately from the prompt. Files stay local until an AI action.
const vault = await new Promise((resolve, reject) => {
  const request = indexedDB.open("AuraLearn", 1);
  request.onupgradeneeded = () => request.result.createObjectStore("library");
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
function storeValue(key, value) {
  return new Promise((resolve, reject) => {
    const tx = vault.transaction("library", "readwrite");
    const table = tx.objectStore("library");
    if (value === undefined) table.delete(key);
    else table.put(value, key);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
function getValue(key) {
  return new Promise((resolve, reject) => {
    const req = vault.transaction("library").objectStore("library").get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
const savedDraft = await getValue("draft");
let attachments = savedDraft?.attachments || [],
  destination = savedDraft?.destination;
const bytes = (n) =>
  n < 1024
    ? n + " B"
    : n < 1048576
      ? (n / 1024).toFixed(1) + " KB"
      : (n / 1048576).toFixed(1) + " MB";
function classify(file) {
  const name = file.name.toLowerCase(),
    type = file.type;
  if (name.endsWith(".pdf") || type === "application/pdf") return "PDF";
  if (
    /\.(png|jpe?g|webp|gif)$/.test(name) ||
    /^image\/(png|jpeg|webp|gif)$/.test(type)
  )
    return "Image";
  if (
    type.startsWith("audio/") ||
    /\.(mp3|m4a|aac|ogg|opus|flac|wav|wma|aiff|amr|caf|3gp)$/i.test(name)
  )
    return "Audio";
  if (
    type.startsWith("video/") ||
    /\.(mp4|webm|mov|m4v|mkv|avi|mpeg|mpg|flv)$/i.test(name)
  )
    return "Video";
  if (/\.(docx?|pptx?|xlsx?|odt|rtf)$/.test(name)) return "Office";
  if (
    type.startsWith("text/") ||
    /\.(txt|md|tex|json|js|ts|csv|tsv|py|java|c|cpp|h|sql|rs|go|css|html|xml|yaml|yml|ipynb|srt|vtt|log)$/.test(
      name,
    )
  )
    return "Text";
  return "File";
}
function warning() {
  const msg =
    "Your browser could not save this change. Check available storage before closing the page.";
  if (document.querySelector("#storageWarning")) return;
  const el = document.createElement("div");
  el.id = "storageWarning";
  el.textContent = msg;
  el.role = "alert";
  document.body.prepend(el);
}
let editVersion = 0;
function saveDraft() {
  const v = ++editVersion;
  const status = $("#count");
  if (status) status.dataset.saved = "no";
  return storeValue("draft", { source, attachments, destination })
    .then(() => {
      if (v === editVersion && status) {
        status.dataset.saved = "yes";
        status.textContent =
          source.length.toLocaleString() + " characters · Saved";
      }
    })
    .catch(warning);
}
function attachFiles(list, kind) {
  const files = Array.from(list);
  for (const file of files) {
    attachments.push({
      file,
      kind: kind || classify(file),
      id: crypto.randomUUID(),
    });
  }
  renderTray();
  return saveDraft();
}
function fileRows(items, edit) {
  const icons = {
    Image: "image",
    Video: "film",
    Audio: "music",
    PDF: "file-text",
    Text: "file-code",
    Note: "notebook-pen",
    Office: "files",
    File: "file",
  };
  return items
    .map(({ file, kind }, i) => {
      const info =
        kind === "Video"
          ? "Play or capture frame"
          : kind === "Audio"
            ? "Play locally"
            : kind === "File"
              ? "Stored only"
              : kind === "Note"
                ? "Text note"
                : kind;
      return `<div class="fileRow">${btn((edit ? "preview:" : "resource:") + i, `<span><b>${esc(file.name)}</b><small>${info} · ${bytes(file.size)}</small></span>`, icons[kind], "fileName")}${edit && ["Audio", "Video"].includes(kind) ? btn("transcribe:" + i, "Transcribe", "audio-lines", "outline") : ""}${edit ? `<button data-act="detach:${i}" aria-label="Remove ${esc(file.name)}" title="Remove">${icon("x")}</button>` : ""}</div>${sourceLink(items[i])}`;
    })
    .join("");
}
function renderTray() {
  const tray = $("#tray");
  if (!tray) return;
  tray.innerHTML = fileRows(attachments, true);
  if (attachments.length) {
    const note = cloud
      ? "AI uses notes, text, images and supported documents. Use Transcribe for local speech recognition. Recordings stay local. Reviewed transcripts and attached frames go to the selected AI engine."
      : "Local lessons use notes, transcripts, text files and selectable PDF text. Other attachments stay available for reference.";
    tray.innerHTML += `<small>${attachments.length} attached · ${bytes(attachments.reduce((n, x) => n + x.file.size, 0))}. ${note}</small>`;
  }
  paint();
}
function resources(d) {
  return d?.attachments?.length
    ? `<details class="panel materials"><summary>${icon("paperclip")} Original materials (${d.attachments.length})</summary>${fileRows(d.attachments, false)}${d.prompt ? `<p class="content">${esc(d.prompt)}</p>` : ""}</details>`
    : "";
}
function bindComposer() {
  const target = $(".composer");
  renderTray();
  target.ondragover = (e) => {
    e.preventDefault();
    target.classList.add("dragging");
  };
  target.ondragleave = (e) => {
    if (!target.contains(e.relatedTarget)) target.classList.remove("dragging");
  };
  target.ondrop = (e) => {
    target.classList.remove("dragging");
    if (e.dataTransfer.files.length) {
      e.preventDefault();
      attachFiles(e.dataTransfer.files);
    }
  };
  target.onpaste = (e) => {
    if (e.clipboardData.files.length) {
      e.preventDefault();
      attachFiles(e.clipboardData.files);
    }
  };
}
function noteEditor(i) {
  const item = attachments[i];
  pop(
    item ? "Edit note" : "Add a text note",
    `<label>Title<input id="noteName" value="${esc(item?.file.name || "Note " + (attachments.filter((x) => x.kind === "Note").length + 1))}"></label><textarea id="noteText" rows="9" placeholder="Paste a passage, transcript, equation or extra instructions…"></textarea>`,
    btn("close", "Cancel") +
      btn("saveNote:" + i, "Save note", "check", "primary"),
  );
  const field = $("#noteText");
  if (item) item.file.text().then((s) => (field.value = s));
  field.focus();
}
async function pdfOpen(file) {
  const pdf = await import("/pdf.mjs");
  pdf.GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";
  return pdf.getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false,
  }).promise;
}
async function pdfText(file, numbered = false) {
  const doc = await pdfOpen(file);
  try {
    const pages = [];
    let readable = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n),
        content = await page.getTextContent();
      pages.push(
        content.items
          .map((x) => (x.str || "") + (x.hasEOL ? "\n" : " "))
          .join(""),
      );
      readable += pages[n - 1].trim().length;
      if (numbered)
        pages[n - 1] =
          "[Page " +
          n +
          "]\n" +
          (pages[n - 1].trim()
            ? pages[n - 1]
            : "[No selectable text. Check the original page.]");
      page.cleanup();
    }
    return readable ? pages.join("\n") : "";
  } finally {
    await doc.destroy();
  }
}
async function previewFile(item, editing) {
  const { file, kind } = item;
  const src = URL.createObjectURL(file);
  const content =
    kind === "Image"
      ? `<img alt="Attachment preview" src="${src}">`
      : kind === "Video"
        ? `<video controls playsinline src="${src}"></video>`
        : kind === "Audio"
          ? `<audio controls src="${src}"></audio>`
          : kind === "PDF"
            ? '<canvas></canvas><div class="row"><button id="prevPage">Previous</button><span id="pageNum">Loading…</span><button id="nextPage">Next</button></div>'
            : ["Text", "Note"].includes(kind)
              ? "<pre>Loading…</pre>"
              : "Download the original to view it in its own app.";
  pop(
    file.name,
    `<small>${kind} · ${bytes(file.size)}</small><div id="fileView">${content}</div>`,
    `<a class="outline" href="${src}" download="${esc(file.name)}">Download original</a>` +
      (!editing && kind === "PDF" && cloud && deck.mode !== "Exact recall"
        ? '<button class="primary" disabled id="teachPage">Teach this page with AI</button>'
        : "") +
      (editing && kind === "Video"
        ? btn("capture", "Attach frame", "camera", "outline")
        : "") +
      btn("close", "Done", "", "primary"),
  );
  modal.classList.add("preview");
  const view = $("#fileView");
  let doc,
    closed = false;
  modal.addEventListener(
    "close",
    () => {
      closed = true;
      modal.classList.remove("preview");
      URL.revokeObjectURL(src);
      doc?.destroy();
    },
    { once: true },
  );
  if (view.querySelector("pre"))
    view.querySelector("pre").textContent = await file.text();
  if (kind === "PDF") {
    try {
      doc = await pdfOpen(file);
      if (closed) {
        await doc.destroy();
        return;
      }
      let n = 1;
      const left = $("#prevPage"),
        right = $("#nextPage"),
        counter = $("#pageNum"),
        canvas = view.querySelector("canvas");
      const teach = $("#teachPage");
      if (teach)
        teach.onclick = async () => {
          teach.disabled = true;
          const pageNo = n,
            owner = deck;
          try {
            const blob = await new Promise((resolve) =>
              canvas.toBlob(resolve, "image/png"),
            );
            if (!blob || closed || !modal.open) return;
            const name = file.name + " · Page " + pageNo + ".png";
            const pageItem = {
              kind: "Image",
              id: item.id + "-page-" + pageNo,
              file: new File([blob], name, { type: "image/png" }),
            };
            modal.close();
            await create(undefined, {
              source: file.name + " · Page " + pageNo,
              items: [pageItem],
              mode: owner.mode,
              cloud: true,
              appendTo: owner,
              detail: {
                focus:
                  "Read this page visually. Teach every paragraph, label, figure, equation, assumption and exercise. Explain how to reconstruct the diagrams. Flag unclear text.",
              },
            });
          } catch (err) {
            pop("Page lesson unavailable", esc(err.message));
          }
        };
      async function show(pageNo) {
        if (teach) teach.disabled = true;
        left.disabled = right.disabled = true;
        n = pageNo;
        try {
          const page = await doc.getPage(n);
          const v = page.getViewport({ scale: 1 }),
            vp = page.getViewport({
              scale: Math.min(2, 1500 / Math.max(v.width, v.height)),
            });
          canvas.width = vp.width;
          canvas.height = vp.height;
          await page.render({
            canvasContext: canvas.getContext("2d"),
            viewport: vp,
          }).promise;
          counter.textContent = n + " / " + doc.numPages;
          if (teach) teach.disabled = false;
          page.cleanup();
        } catch {
          counter.textContent = "Page unavailable";
        }
        left.disabled = n === 1;
        right.disabled = n === doc.numPages;
      }
      left.onclick = () => show(n - 1);
      right.onclick = () => show(n + 1);
      await show(1);
    } catch {
      view.textContent =
        "Preview unavailable. Download the original to inspect it.";
    }
  }
}
async function attachmentAction(act, arg) {
  const i = Number(arg);
  if (act === "detach") {
    attachments.splice(i, 1);
    renderTray();
    await saveDraft();
  }
  if (act === "note") noteEditor(-1);
  if (act === "saveNote") {
    const text = $("#noteText").value;
    if (!text.trim()) return $("#noteText").focus();
    const file = new File([text], $("#noteName").value.trim() || "Note", {
      type: "text/plain",
    });
    if (i >= 0)
      attachments[i] = {
        ...attachments[i],
        file,
        id: crypto.randomUUID(),
        kind: "Note",
      };
    else attachments.push({ file, id: crypto.randomUUID(), kind: "Note" });
    modal.close();
    renderTray();
    await saveDraft();
  }
  if (act === "preview") {
    if (attachments[i].kind === "Note") return noteEditor(i);
    await previewFile(attachments[i], true);
  }
  if (act === "resource") await previewFile(deck.attachments[i], false);
  if (act === "capture") {
    const video = $("#fileView video");
    if (!video.videoWidth || video.readyState < 2)
      throw Error("Wait for the video to load and select a visible frame.");
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
    if (blob)
      await attachFiles([
        new File([blob], "Frame at " + video.currentTime.toFixed(1) + "s.png", {
          type: "image/png",
        }),
      ]);
    modal.close();
  }
}
function dataUrl(file) {
  const mime = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    png: "image/png",
    gif: "image/gif",
    pdf: "application/pdf",
    txt: "text/plain",
    md: "text/markdown",
    json: "application/json",
    csv: "text/csv",
  }[file.name.split(".").pop().toLowerCase()];
  if (typeof mime === "string" && file.type !== mime)
    file = file.slice(0, file.size, mime);

  return new Promise((ok, no) => {
    const reader = new FileReader();
    reader.onload = () => ok(reader.result);
    reader.onerror = () => no(reader.error);
    reader.readAsDataURL(file);
  });
}
async function material(prompt, items, ai, exact = false) {
  const blocks = [prompt],
    files = [];
  const totalPdfBytes = items
    .filter((x) => x.kind === "PDF")
    .reduce((s, x) => s + x.file.size, 0);
  const preferPdfText =
    ai &&
    !exact &&
    (isGemini(model) || totalPdfBytes > 4 * 1024 * 1024);
  const results = [];
  for (const [i, { kind, file }] of items.entries()) {
    const status = $("#readingFiles");
    if (status)
      status.textContent =
        "Reading " + (i + 1) + " of " + items.length + " · " + file.name;
    if (status && !modal.open)
      throw new DOMException("Cancelled", "AbortError");
    const nativeText =
      ai &&
      !exact &&
      kind === "Text" &&
      file.size <= 18000 &&
      !isGemini(model) &&
      /\.(txt|csv|md|json)$/i.test(file.name);
    let block = "";
    if (!nativeText && ["Text", "Note"].includes(kind))
      block = await file.text();
    let pdfExtracted = false;
    if (kind === "PDF" && (!ai || exact || preferPdfText)) {
      const text = await pdfText(file, preferPdfText).catch(() => "");
      if (!text.trim() && (!ai || exact))
        throw Error(
          "No selectable text in " +
            file.name +
            ". Use ChatGPT in Understand mode to study a scan.",
        );
      if (text.trim()) {
        block = exact ? text : "--- " + file.name + " ---\n" + text;
        pdfExtracted =
          text.trim().length > 50 && !text.includes("[No selectable text.");
      }
    }
    const encoded =
      ai &&
      (nativeText ||
        ["Image", "Office"].includes(kind) ||
        (kind === "PDF" && !(preferPdfText && pdfExtracted)))
        ? { name: file.name, data: await dataUrl(file) }
        : null;
    results.push({ block, encoded });
  }
  for (const r of results) {
    if (r.block) blocks.push(r.block);
    if (r.encoded) files.push(r.encoded);
  }
  const text = blocks.filter((x) => x.trim()).join("\n\n");
  if (!text.trim() && !files.length && items.length)
    throw Error(
      "Your originals are saved. Add a note, a transcript or readable material to study. For images and scans, use ChatGPT mode.",
    );
  if (ai && exact && !text.trim() && files.length)
    throw Error(
      "Exact recall needs text to compare. Add a transcript or use Understand mode.",
    );
  return { text, files };
}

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

// Compatible with the original generation:<digest> entries, including split subparts.
function readyParts(parts) {
  return Object.keys(parts)
    .filter((id) => /^\d+[ab]*$/.test(id) && parts[id]?.cards?.length)
    .sort((a, b) => parseInt(a) - parseInt(b) || a.localeCompare(b));
}
function earlyReader(host, parts, jobs = []) {
  host.innerHTML =
    '<div class="earlyNav"><label>Read and practise<select aria-label="Choose study material"></select></label><button class="outline" id="nextReady">Next</button></div><article class="earlyBody" tabindex="0"></article>';
  const pick = host.querySelector("select"),
    body = host.querySelector("article"),
    next = host.querySelector("#nextReady");
  let touched = false,
    last = "",
    shown = "",
    previews = new Map();
  function show() {
    shown = pick.value;
    const p = parts[shown];
    if (p) {
      body.innerHTML =
        "<h2>" +
        esc(p.title) +
        "</h2>" +
        (p.chapters?.length ? p.chapters : [p]).map(teachingText).join("") +
        "<h3>Quick recall</h3><small>Try each question before revealing the answer. These previews are ungraded.</small>" +
        p.cards
          .map(
            (c, i) =>
              "<details><summary>" +
              (i + 1) +
              ". " +
              math(c.q) +
              '</summary><div class="content">' +
              math(c.a) +
              "</div><p>" +
              math(c.why || "") +
              "</p></details>",
          )
          .join("");
    } else if (previews.has(shown)) {
      body.innerHTML =
        '<small>Live draft · Check the finished chapter before memorising.</small><div class="content"></div>';
      body.querySelector(".content").innerHTML = math(previews.get(shown));
    } else if (shown) {
      body.innerHTML =
        '<small>Original material · AI teaching is still being prepared.</small><div class="content">' +
        esc(jobs[+shown.slice(1)].source) +
        "</div>";
    }
    body.scrollTop = 0;
  }
  function update() {
    const ids = readyParts(parts);
    const stamp =
      ids.map((id) => id + "/" + parts[id].cards.length).join(",") +
      ":" +
      [...previews.keys()].join(",");
    if (last === stamp) return;
    last = stamp;
    const entries = ids.map((id) => [
      id,
      "Part " +
        (parseInt(id) + 1) +
        id.replace(/^\d+/, "") +
        " · " +
        parts[id].title,
    ]);
    for (const id of previews.keys())
      entries.push([
        id,
        "Live explanation · Part " +
          (parseInt(id.slice(1)) + 1) +
          id.slice(1).replace(/^\d+/, ""),
      ]);
    jobs.forEach((j, i) => {
      if (j.source.trim()) entries.push(["s" + i, "Source · Part " + (i + 1)]);
    });
    host.hidden = !entries.length;
    if (host.hidden) return;
    next.disabled = entries.length < 2;
    pick.replaceChildren(
      ...entries.map(([id, title]) => new Option(title, id)),
    );
    if (
      (touched || parts[shown] || previews.has(shown)) &&
      entries.some(([id]) => id === shown)
    )
      pick.value = shown;
    if (pick.value !== shown) show();
    else if (
      parts[shown] &&
      body.querySelectorAll("details").length !== parts[shown].cards.length
    ) {
      const pos = body.scrollTop;
      const opened = [...body.querySelectorAll("details")].map((el) => el.open);
      show();
      body.querySelectorAll("details").forEach((el, i) => {
        if (opened[i]) el.open = true;
      });
      body.scrollTop = pos;
    }
  }
  pick.onchange = () => {
    touched = true;
    show();
  };
  next.onclick = () => {
    pick.selectedIndex = (pick.selectedIndex + 1) % pick.length;
    pick.onchange();
  };
  for (const type of ["pointerdown", "wheel", "keydown"])
    host.addEventListener(
      type,
      () => {
        touched = true;
      },
      { passive: true },
    );
  update();
  return {
    update,
    stream(id, delta) {
      const key = "l" + id;
      const first = !previews.has(key);
      const text = (previews.get(key) || "") + delta;
      previews.set(key, text);
      if (first) update();
      else if (shown === key)
        body.querySelector(".content").innerHTML = math(text);
    },
    finish(id) {
      const key = "l" + id;
      if (!previews.delete(key)) return;
      const reading = shown === key;
      const pos = body.scrollTop;
      update();
      if (reading && parts[id]) {
        pick.value = id;
        show();
        body.scrollTop = pos;
      }
    },
    get partIndex() {
      return touched && shown ? parseInt(shown.replace(/^[sl]/, "")) : null;
    },
  };
}
async function listPartials() {
  const target = $("#unfinished");
  if (!target) return;
  const range = IDBKeyRange.bound("generation:", "generation:\uffff");
  const records = await new Promise((resolve, reject) => {
    const q = vault.transaction("library").objectStore("library").getAll(range);
    q.onsuccess = () => resolve(q.result);
    q.onerror = () => reject(q.error);
  });
  if (!target.isConnected) return;
  target.replaceChildren();
  for (const record of records.sort(
    (a, b) => (b.updated || 0) - (a.updated || 0),
  )) {
    const ids = readyParts(record.parts);
    if (!ids.length) continue;
    const row = document.createElement("div");
    row.className = "panel earlyRow";
    row.innerHTML =
      "<div><small>Saved progress · " +
      ids.length +
      " ready</small><strong>" +
      esc(record.parts[ids[0]].title) +
      '</strong></div><button class="outline">Study saved parts</button>';
    row.querySelector("button").onclick = () => {
      pop(
        "Saved parts",
        "Available offline. To continue generating, use Learn with AI with the same draft, mode and model.",
        btn("close", "Close", "", "outline"),
      );
      const host = document.createElement("section");
      host.className = "earlyStudy";
      modal.append(host);
      earlyReader(host, record.parts);
      modal.addEventListener("close", () => host.remove(), { once: true });
    };
    target.append(row);
  }
}

// Keep the original source intact. Bound individual responses, not the lesson.
function partitionLesson(source, files) {
  const jobs = [];
  let rest = source;
  const limit = 18000;
  while (rest.length > limit) {
    let cut = rest.lastIndexOf("\n", limit - 1) + 1;
    if (cut < limit * 0.55) cut = rest.lastIndexOf(" ", limit - 1) + 1;
    if (cut < limit * 0.55) cut = limit;
    if (/[\uD800-\uDBFF]/.test(rest[cut - 1])) cut--;
    jobs.push({ source: rest.slice(0, cut), files: [] });
    rest = rest.slice(cut);
  }
  if (rest.trim() || !jobs.length) jobs.push({ source: rest, files: [] });
  let group = jobs[0],
    size = 0;
  for (const f of files) {
    if (
      group.files.length &&
      (size + f.data.length > 24 * 1024 ** 2 || group.files.length >= 8)
    ) {
      group = { source: source.length <= limit ? source : "", files: [] };
      jobs.push(group);
      size = 0;
    }
    group.files.push(f);
    size += f.data.length;
  }
  return jobs.filter((j) => j.files.length || j.source.trim());
}
function combineLessons(parts, title) {
  if (parts.length === 1) return parts[0];
  const cards = [],
    chapters = [];
  for (const part of parts) {
    const offset = cards.length;
    for (const ch of part.chapters || [])
      chapters.push({ ...ch, start: ch.start + offset });
    for (const c of part.cards)
      cards.push({
        ...c,
        requires: Array.isArray(c.requires)
          ? c.requires.map((n) => n + offset)
          : [],
      });
  }
  const combined = {
    cards,
    chapters,
    title: title.trim().split("\n")[0].slice(0, 80) || parts[0].title,
    simulation: parts.find((p) => p.simulation?.formula)?.simulation,
  };
  for (const field of ["solution", "checks", "limitations"])
    combined[field] = parts
      .map((p, i) =>
        typeof p[field] === "string" && p[field].trim()
          ? "Part " + (i + 1) + " · " + p.title + "\n" + p[field]
          : "",
      )
      .filter(Boolean)
      .join("\n\n");
  return combined;
}
async function requestLesson(body, signal, report) {
  const response = await fetch("/generate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/x-ndjson",
      "X-Aura-Tab": authTabKey,
    },
    body: JSON.stringify(body),
    signal,
  });
  let data;
  if (response.headers.get("Content-Type")?.includes("application/x-ndjson")) {
    let buffer = "";
    for await (const chunk of response.body.pipeThrough(
      new TextDecoderStream(),
    )) {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        const msg = JSON.parse(line);
        if (msg.result) data = msg.result;
        else report(msg.progress, msg.preview);
      }
    }
  } else data = await response.json();
  if (data?.error)
    throw Object.assign(new Error(data.error), { split: data.split === true });
  if (!data?.cards?.length)
    throw Error("The connection ended before a complete lesson arrived.");
  return data;
}
async function prepareLesson({
  source,
  files,
  items,
  prompt,
  mode,
  weak,
  learner,
  fresh,
}) {
  const controller = new AbortController(),
    signal = controller.signal;
  const engine = model,
    jobs = partitionLesson(source, files);
  const outline = jobs.map((job, i) => [
    i + 1,
    job.files.map((f) => f.name),
    job.source.trim().slice(0, 105),
  ]);
  const identity = JSON.stringify([
    engine,
    mode,
    source,
    items.map((x) => x.id),
    weak,
    learner.preferences,
    learner.lessonNotes,
    learner.detail,
    "chapter-v1",
  ]);
  const key = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identity)),
    ),
  ).join(".");
  const storageKey = "generation:" + key;
  const previous = await getValue(storageKey);
  const cache = !fresh && previous?.key === key ? previous.parts : {};
  const saved = () => jobs.filter((_, i) => cache[i]?.cards).length;
  const active = new Map();
  const updatedAt = new Map();
  let stopped = false,
    failure,
    cursor = 0;
  const start = Date.now();
  pop(
    "Preparing your session",
    '<span id="jobCount"></span><progress id="jobProgress"></progress><span id="jobDetail"></span><small id="jobTime"></small>',
    btn("cancelGen", "Cancel", "x", "outline"),
  );
  const bar = $("#jobProgress"),
    count = $("#jobCount"),
    detail = $("#jobDetail"),
    time = $("#jobTime");
  const host = document.createElement("section");
  host.className = "earlyStudy";
  modal.append(host);
  const reader = earlyReader(host, cache, jobs);
  const initial = saved();
  bar.max = jobs.length;
  const update = () => {
    bar.value = saved();
    count.textContent =
      (isGemini(engine) ? "Antigravity" : "ChatGPT") +
      " · " +
      bar.value +
      " of " +
      jobs.length +
      " parts ready";
    detail.textContent = [...active]
      .map(([i, s]) => {
        const quiet = Math.floor((Date.now() - updatedAt.get(i)) / 1000);
        return (
          "Part " +
          (i + 1) +
          " · " +
          s +
          (quiet >= 10 ? " · " + quiet + "s since last update" : "")
        );
      })
      .join("\n");
    time.textContent =
      Math.floor((Date.now() - start) / 1000) +
      "s this run · " +
      (initial ? initial + " restored · " : "") +
      "Keep this tab open. You can study below while AI works.";
    reader.update();
  };
  const cancel = (e) => {
    e.preventDefault();
    stopped = true;
    controller.abort();
  };
  modal.oncancel = cancel;
  $('[data-act="cancelGen"]').onclick = cancel;
  const timer = setInterval(update, 1000);
  update();
  async function run(job, i, id) {
    signal.throwIfAborted();
    if (cache[id]?.cards) return cache[id];
    const report = (s, delta) => {
      if (delta) reader.stream(id, delta);
      updatedAt.set(i, Date.now());
      active.set(i, s);
      update();
    };
    const split = async () => {
      const { type, mid } = cache[id];
      const left =
        type === "files"
          ? { ...job, files: job.files.slice(0, mid) }
          : { ...job, source: job.source.slice(0, mid) };
      const right =
        type === "files"
          ? { ...job, files: job.files.slice(mid) }
          : { source: job.source.slice(mid), files: [] };
      const a = await run(left, i, id + "a");
      const b = await run(right, i, id + "b");
      return combineLessons([a, b], a.title);
    };
    let part;
    if (cache[id]?.type) part = await split();
    else {
      report("Waiting for the model…");
      try {
        part = await requestLesson(
          {
            ...job,
            model: engine,
            weak,
            mode,
            learner: {
              ...learner,
              surroundingParts: outline.slice(Math.max(0, i - 2), i + 3),
              precedingContext:
                !job.source || !i ? undefined : jobs[i - 1].source.slice(-500),
              nextContext: jobs[i + 1]?.source.slice(0, 300),
              currentPart: String(i + 1) + " of " + jobs.length,
              studyGoal:
                jobs.length > 1 && prompt.trim() && prompt.length <= 3000
                  ? prompt
                  : undefined,
            },
          },
          signal,
          report,
        );
        part.chapters = [chapterRecord(part, job.source, job.files)];
      } catch (err) {
        if (signal.aborted || !err.split) throw err;
        reader.finish(id);

        if (job.files.length > 1 && job.source.length <= 4000) {
          const mid = Math.ceil(job.files.length / 2);
          cache[id] = { type: "files", mid };
        } else if (job.source.length > 4000) {
          const mid = Math.floor(job.source.length / 2);
          const cut = job.source.lastIndexOf("\n", mid);
          const space = job.source.lastIndexOf(" ", mid);
          let pos =
            cut > mid * 0.7 ? cut + 1 : space > mid * 0.7 ? space + 1 : mid;
          if (/[\uD800-\uDBFF]/.test(job.source[pos - 1])) pos--;
          cache[id] = { type: "text", mid: pos };
        } else throw err;

        part = await split();
      }
    }
    cache[id] = part;
    reader.finish(id);
    delete cache[id + "a"];
    delete cache[id + "b"];
    try {
      await storeValue(storageKey, { key, parts: cache, updated: Date.now() });
    } catch (e) {
      delete cache[id];
      warning();
      throw e;
    }
    return part;
  }
  async function fillGaps(i) {
    const base = cache[i];
    if (!base?.chapters?.length || base.gapsChecked) return;
    const gaps = base.chapters.flatMap((ch) =>
      (ch.syllabus || []).filter(
        (t) => !t.steps.some((n) => n > 0 && n <= ch.count),
      ),
    );
    if (!gaps.length) return;
    const report = (msg) => {
      updatedAt.set(i, Date.now());
      active.set(
        i,
        "Teaching " + gaps.length + " remaining subtopics · " + msg,
      );
      update();
    };
    report("Preparing");
    try {
      const extra = await requestLesson(
        {
          ...jobs[i],
          mode,
          model: engine,
          weak,
          learner: {
            ...learner,
            currentPart: i + 1 + " of " + jobs.length,
            missingTopics: gaps.map(({ topic, name, kind, gap }) => ({
              topic,
              name,
              kind,
              gap,
            })),
          },
        },
        signal,
        report,
      );
      const chapter = chapterRecord(extra, jobs[i].source, jobs[i].files);
      extra.chapters = [chapter];
      const completed = new Set(
        chapter.syllabus
          .filter((t) => t.steps.some((n) => n > 0 && n <= extra.cards.length))
          .map((t) => t.name.trim().toLowerCase()),
      );
      const kept = {
        ...base,
        chapters: base.chapters.map((ch) => ({
          ...ch,
          syllabus: (ch.syllabus || []).filter(
            (t) =>
              !gaps.includes(t) || !completed.has(t.name.trim().toLowerCase()),
          ),
        })),
      };
      cache[i] = {
        ...combineLessons([kept, extra], base.title),
        title: base.title,
        gapsChecked: true,
      };
    } catch (e) {
      if (signal.aborted) return;
      const ch = base.chapters[0];
      ch.limitations = [
        ch.limitations,
        "Additional teaching could not finish. Open Topics and filter by Needs teaching. " +
          e.message,
      ]
        .filter(Boolean)
        .join("\n");
      base.gapsChecked = true;
    }
    await storeValue(storageKey, { key, parts: cache, updated: Date.now() });
  }
  async function worker() {
    while (cursor < jobs.length && !signal.aborted) {
      const i = cursor++;
      try {
        await run(jobs[i], i, String(i));
        if (!signal.aborted) await fillGaps(i);
      } catch (err) {
        if (!signal.aborted) {
          failure = err;
          controller.abort();
        }
      } finally {
        active.delete(i);
        update();
      }
    }
  }
  try {
    await Promise.all(
      Array.from(
        {
          length: Math.min(
            jobs.length,
            isGemini(engine) || jobs.length < 10 ? 2 : 3,
          ),
        },
        worker,
      ),
    );
    if (stopped) {
      listPartials().catch(warning);
      return null;
    }
    if (failure)
      throw Object.assign(
        Error(
          failure.message +
            " " +
            saved() +
            " of " +
            jobs.length +
            " parts saved. Retry with the same material and model to continue.",
        ),
        { retry: true, storageKey, parts: cache },
      );
    return {
      ...combineLessons(
        jobs.map((_, i) => cache[i]),
        prompt,
      ),
      storageKey,
      readingChapter:
        reader.partIndex == null
          ? 0
          : jobs
              .slice(0, reader.partIndex)
              .reduce((n, _, i) => n + (cache[i].chapters?.length || 1), 0),
    };
  } finally {
    clearInterval(timer);
    modal.oncancel = null;
    host.remove();
    modal.close();
  }
}

// A fresh tab starts disconnected, even if the browser copied an opener's storage.
// Only the originating tab can reuse the cookie after a reload or OAuth redirect.
const authTabKey = await (async () => {
  const storage = sessionStorage;
  const resume =
    performance.getEntriesByType("navigation")[0]?.type === "reload" ||
    (storage.pendingLogin === "openai" &&
      ["?connected", "?failed", "?denied"].includes(location.search));
  function fresh() {
    storage.auraTab = crypto.randomUUID();
    storage.auraWindow = crypto.randomUUID();
    for (const k of [
      "pendingLogin",
      "preferredGemini",
      "preferredModel",
      "autoCoachGemini",
      "autoCoachChatGPT",
    ])
      storage.removeItem(k);
  }
  if (!resume || !storage.auraTab || !storage.auraWindow) fresh();
  if (navigator.locks) {
    // The lock name is separate from the key sent to the server.
    const claim = () =>
      new Promise((resolve, reject) => {
        navigator.locks
          .request(
            "aura-window-" + storage.auraWindow,
            { ifAvailable: true },
            (lock) => {
              resolve(!!lock);
              if (lock)
                return new Promise((release) =>
                  window.addEventListener("pagehide", release, { once: true }),
                );
            },
          )
          .catch(reject);
      });
    if (!(await claim())) {
      fresh();
      await claim();
    }
  }
  return storage.auraTab;
})();
window.addEventListener("pageshow", (event) => {
  if (event.persisted) location.reload();
});

function manageUsage() {
  return '<a href="https://chatgpt.com/settings/usage" target="_blank" rel="noopener noreferrer">Manage usage</a>';
}
function usageError(message) {
  return message.includes("Usage limit reached") && !isGemini(model);
}
function isGemini(id) {
  return id.startsWith("antigravity-acp:");
}

function feedbackKey(google) {
  return google ? "autoCoachGemini" : "autoCoachChatGPT";
}
async function googleSignIn() {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  pop(
    "Sign in with Google",
    '<span id="googleProgress" role="status">Complete sign-in in your default browser, then return here. Only approve a request you started. This step expires in 10 minutes.</span>',
    btn("close", "Cancel", "", "outline"),
  );
  const marker = $("#googleProgress");
  modal.addEventListener("close", cancel, { once: true });
  try {
    await api("google-login", {}, controller.signal);
    if (modal.open && marker.isConnected) await providerSettings(true);
  } catch (error) {
    if (!controller.signal.aborted && marker.isConnected)
      pop(
        "Google sign-in unavailable",
        esc(error.message),
        btn("googleLogin", "Try again", "", "primary") +
          btn("settings", "Back"),
      );
  } finally {
    modal.removeEventListener("close", cancel);
  }
}
function settings() {
  const active = !cloud ? "local" : isGemini(model) ? "google" : "openai";
  const choices = [
    [
      "local",
      "Local mode",
      "Study your materials on this device. No account needed.",
      "Use local",
    ],
    [
      "openai",
      "ChatGPT",
      "Use an eligible ChatGPT plan through OpenAI.",
      "ChatGPT settings",
    ],
    [
      "google",
      "Gemini",
      "Use your Google account through Antigravity CLI.",
      "Gemini settings",
    ],
  ];
  modal.innerHTML = `<h2>Learning engine</h2><p>AI sign-in is private to this tab for up to 12 hours. New tabs start signed out. Use separate browser profiles to keep study libraries private.</p>
    <div class="engineList">${choices
      .map(
        ([id, title, description, action]) =>
          `<div class="engineCard ${active === id ? "activeCard" : ""}"><div><b>${title}${active === id ? " · Active" : ""}</b><small>${description}</small></div>${btn(id, action, "", "outline")}</div>`,
      )
      .join(
        "",
      )}</div><div class="line foot">${btn("disconnectAll", "Disconnect all AI", "unplug", "outline")}${btn("close", "Done", "", "primary")}</div>`;
  modal.showModal();
  paint();
}

async function providerSettings(google) {
  const title = google ? "Gemini via Antigravity" : "ChatGPT";
  const back = btn("settings", "Back", "", "outline");
  pop(title, '<span id="checkingProvider">Checking local setup…</span>', back);
  const marker = $("#checkingProvider");
  const current = () => modal.open && marker.isConnected;
  const auth = await api("status");
  if (!current()) return;
  const connected = google ? auth.acp?.connected : auth.signed;
  const logout = connected
    ? btn(google ? "googleLogout" : "logout", "Disconnect", "", "outline")
    : "";
  if (google && !auth.acp?.available)
    return pop(
      title,
      'Install the <a href="https://antigravity.google/docs/ide/extensions/acp/" target="_blank" rel="noopener noreferrer">Antigravity CLI</a> on this computer, then reopen Gemini settings. Aura uses a separate sign-in for this browser.',
      logout + back,
    );
  if (google && !connected)
    return pop(
      title,
      "Choose your own Google account in the browser window opened by Antigravity. Aura starts a separate profile for this connection. Usage limits may apply.",
      btn("googleLogin", "Continue with Google", "", "primary") + back,
    );
  if (!google && !auth.enabled)
    return pop(
      title,
      "Sign in with your own ChatGPT account and grant plan access. Usage and credit limits may apply.",
      btn("login", "Continue with ChatGPT", "", "primary") + logout + back,
    );
  const expiry = auth.expiresAt
    ? "Connected until " +
      new Date(auth.expiresAt).toLocaleString(undefined, {
        weekday: "short",
        hour: "numeric",
        minute: "2-digit",
      }) +
      " or until Aura restarts."
    : "";
  marker.textContent = "Loading available models…";
  const result = await api(google ? "gemini-models" : "models").catch(
    () => ({}),
  );
  if (!current()) return;
  if (!result.models?.length)
    return pop(
      title,
      google
        ? "No Gemini models available. Check your account access and CLI version, or disconnect and sign in again."
        : "No models available. Check your connection and plan access.",
      btn(google ? "google" : "openai", "Retry") + logout + back,
    );
  const preferred = sessionStorage.getItem(
    google ? "preferredGemini" : "preferredModel",
  );
  const options = result.models
    .map(
      ([id, label]) =>
        `<option value="${esc(id)}" ${preferred === id ? "selected" : ""}>${esc(label)}</option>`,
    )
    .join("");
  pop(
    title,
    `<small>${esc(expiry)}</small><br>AI actions send relevant materials and study context to ${google ? "Google through Antigravity" : "OpenAI"}. Usage limits may apply. ${google ? "" : manageUsage()} <br><br><label>Model <select id="providerModel">${options}</select></label><br><br>${btn("autoCoach:" + (google ? "google" : "openai"), sessionStorage.getItem(feedbackKey(google)) === "on" ? "Auto feedback on" : "Auto feedback off", "sparkles", "outline")}<br><small>Automatic feedback sends unmatched attempts when you check answers.</small>`,
    btn(
      google ? "acp" : "ai",
      google ? "Use Gemini" : "Use ChatGPT",
      "",
      "primary",
    ) +
      logout +
      back,
  );
}

function exportDialog() {
  pop(
    "Export study data",
    "Download this browser’s saved lessons, progress, practice history, tutor chats, notes, drafts and preferences. The ZIP includes original attachments. JSON includes file details only.<br><br><strong>Keep exports private.</strong> They are unencrypted and can contain personal study material. Account credentials and browser cookies are excluded.",
    btn("exportZip", "Download ZIP", "archive", "primary") +
      btn("exportJson", "JSON only", "download", "outline") +
      btn("close", "Cancel"),
  );
}

function librarySnapshot() {
  return new Promise((resolve, reject) => {
    const tx = vault.transaction("library", "readonly");
    const table = tx.objectStore("library");
    const keys = table.getAllKeys(),
      entries = table.getAll();
    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => {
      const data = {};
      keys.result.forEach((key, i) => {
        if (
          ["sessions", "positions", "draft"].includes(key) ||
          /^generation:[a-f0-9]{64}$/.test(key)
        )
          data[key] = entries.result[i];
      });
      resolve(data);
    };
  });
}

async function exportStudy(withFiles) {
  pop(
    "Export study data",
    '<span id="exportProgress" role="status">Reading saved data…</span>',
    btn("close", "Cancel"),
  );
  const progress = $("#exportProgress");
  const active = () => modal.open && progress.isConnected;
  const library = await librarySnapshot();
  if (!active()) return;
  library.sessions ??= db;
  library.draft ??= { source, attachments, destination };
  library.positions ??= checkpoints;
  const preferences = {};
  for (const key of [
    "mode",
    "dailyGoal",
    "learnerName",
    "joinSets",
    "readSize",
    "readingRoom",
    "showTime",
  ]) {
    const value = localStorage.getItem(key);
    if (value !== null) preferences[key] = value;
  }
  const files = new Map();
  let total = 0;
  const created = new Date().toISOString();
  const metadata = JSON.stringify(
    { format: "Aura Learn", version: 1, created, preferences, library },
    (key, value) => {
      if (!(value instanceof Blob)) return value;
      const info = {
        name: value.name || "attachment",
        size: value.size,
        type: value.type,
        lastModified: value.lastModified,
      };
      if (withFiles) {
        if (!files.has(value)) {
          const name = info.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-110);
          files.set(value, "originals/" + (files.size + 1) + "-" + name);
          total += value.size;
        }
        info.path = files.get(value);
      }
      return info;
    },
    2,
  );
  let result = new Blob([metadata], { type: "application/json" });
  if (withFiles) {
    if (total + result.size > 1024 ** 3)
      throw Error(
        "This ZIP exceeds 1 GiB. Choose JSON only and download large originals separately from their lessons.",
      );
    const zip = new JSZip();
    zip.file("study-data.json", metadata);
    for (const [file, path] of files) zip.file(path, file);
    result = await zip.generateAsync(
      { type: "blob", streamFiles: true },
      ({ percent }) => {
        progress.textContent = "Preparing ZIP · " + Math.floor(percent) + "%";
      },
    );
  }
  if (!active()) return;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(result);
  link.download =
    "aura-learn-" + created.slice(0, 10) + (withFiles ? ".zip" : ".json");
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  pop(
    "Download started",
    esc(link.download) +
      " · " +
      bytes(result.size) +
      ". Store this export somewhere private.",
  );
}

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
    headers: { "Content-Type": "application/json", "X-Aura-Tab": authTabKey },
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
    if (act === "googleLogin") return await googleSignIn();
    if (act === "googleLogout") {
      await api("google-logout");
      sessionStorage.removeItem("preferredGemini");
      sessionStorage.removeItem(feedbackKey(true));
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
        "This ends both AI connections in this tab and returns to local mode. Your study library and other tabs stay unchanged. Your regular browser and CLI accounts stay signed in.",
        btn("settings", "Cancel", "", "outline") +
          btn("endConnections", "Disconnect all AI", "unplug", "primary"),
      );
    if (act === "logout" || act === "endConnections") {
      if (act === "endConnections") {
        sessionStorage.removeItem("preferredGemini");
        sessionStorage.removeItem(feedbackKey(true));
      }
      sessionStorage.removeItem("preferredModel");
      sessionStorage.removeItem(feedbackKey(false));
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
        sessionStorage.setItem(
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
      const active = sessionStorage.getItem(key) !== "on";
      sessionStorage.setItem(key, active ? "on" : "off");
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
