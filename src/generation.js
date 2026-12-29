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
