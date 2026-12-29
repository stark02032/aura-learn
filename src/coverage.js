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
