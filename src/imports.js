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
