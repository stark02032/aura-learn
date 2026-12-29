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
