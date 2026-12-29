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
