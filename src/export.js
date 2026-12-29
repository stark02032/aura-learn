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
    "autoCoachChatGPT",
    "autoCoachGemini",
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
