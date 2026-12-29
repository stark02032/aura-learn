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
function showPairing(google) {
  const provider = google ? "gemini" : "chatgpt";
  const command =
    (/Win/.test(navigator.platform) ? "npm.cmd" : "npm") +
    " run pair -- " +
    provider;
  const name = google ? "Gemini" : "ChatGPT";
  modal.innerHTML = `<h2>Pair this browser with ${name}</h2>
  <p>Pairing lets this browser use ${name} on this computer for the current AI session, up to 12 hours.</p>
  <ol class="pairSteps">
    <li>${google ? "Sign in to your own Google account with Antigravity CLI. Verify the account before pairing." : "After pairing, you’ll sign in with your own ChatGPT account."}</li>
    <li>Open a terminal in the Aura Learn project folder. Run this command.<div class="line"><code id="pairCommand">${command}</code>${btn("copyCommand", "Copy command", "copy", "outline")}</div></li>
    <li>Enter the code within five minutes. It works once, only for ${name}. Keep it private.</li>
  </ol>
  <label for="pairCode">Pairing code</label>
  <input type="password" id="pairCode" autocomplete="off" spellcheck="false" autocapitalize="off" maxlength="16">
  <small role="status" id="pairNotice"></small>
  <div class="line foot">${btn("pairProvider:" + provider, "Pair browser", "link", "primary")}${btn("settings", "Back", "", "outline")}</div>`;
  modal.showModal();
  paint();
  $("#pairCode").focus();
  $("#pairCode").onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      modal.querySelector('[data-act^="pairProvider:"]').click();
    }
  };
}
async function pairBrowser(provider, button) {
  const field = $("#pairCode"),
    notice = $("#pairNotice");
  const code = field.value.trim();
  field.value = "";
  if (code.length !== 16) {
    notice.textContent = "Enter the 16-character code from your terminal.";
    return;
  }
  button.disabled = true;
  try {
    await api("pair", { provider, code });
  } catch (error) {
    notice.textContent = error.message;
    button.disabled = false;
    field.focus();
    return;
  }
  if (modal.open && field.isConnected)
    await providerSettings(provider === "gemini");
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
  modal.innerHTML = `<h2>Learning engine</h2><p>Every page load starts in local mode. Choosing an AI model enables it for this page.</p>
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
  const paired = google ? auth.acp?.paired : auth.chatPaired;
  const logout = paired
    ? btn(
        google ? "unpair" : "logout",
        !google && auth.signed ? "Sign out & disconnect" : "Disconnect browser",
        "",
        "outline",
      )
    : "";
  if (google && !auth.acp?.available)
    return pop(
      title,
      "Install Google Antigravity CLI and make agy available on PATH. For a personal account, sign in from Terminal with <code>agy acp --login</code>.",
      logout + back,
    );
  if (!paired) return showPairing(google);
  if (!google && !auth.enabled)
    return pop(
      title,
      "Sign in with OpenAI and grant plan access to list available models. Usage and credit limits may apply.",
      btn("login", "Continue with ChatGPT", "", "primary") + logout + back,
    );
  marker.textContent = "Loading available models…";
  const result = await api(google ? "gemini-models" : "models").catch(
    () => ({}),
  );
  if (!current()) return;
  if (!result.models?.length)
    return pop(
      title,
      google
        ? "No Gemini models available. Check your CLI version and account. For personal accounts, run <code>agy acp --login</code> in Terminal, then retry."
        : "No models available. Check your connection and plan access.",
      btn(google ? "google" : "openai", "Retry") + logout + back,
    );
  const preferred = localStorage.getItem(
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
    `AI actions send relevant materials and study context to ${google ? "Google through Antigravity" : "OpenAI"}. Usage limits may apply. ${google ? "" : manageUsage()} <br><br><label>Model <select id="providerModel">${options}</select></label><br><br>${btn("autoCoach:" + (google ? "google" : "openai"), localStorage.getItem(feedbackKey(google)) === "on" ? "Auto feedback on" : "Auto feedback off", "sparkles", "outline")}<br><small>Automatic feedback sends unmatched attempts when you check answers.</small>`,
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
