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
