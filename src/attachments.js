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
