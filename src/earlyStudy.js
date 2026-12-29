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
