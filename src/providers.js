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
async function googleSignIn() {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  pop(
    "Sign in with Google",
    '<span id="googleProgress" role="status">Complete sign-in in your default browser, then return here. Only approve a request you started. This step expires in 10 minutes.</span>',
    btn("close", "Cancel", "", "outline"),
  );
  const marker = $("#googleProgress");
  modal.addEventListener("close", cancel, { once: true });
  try {
    await api("google-login", {}, controller.signal);
    if (modal.open && marker.isConnected) await providerSettings(true);
  } catch (error) {
    if (!controller.signal.aborted && marker.isConnected)
      pop(
        "Google sign-in unavailable",
        esc(error.message),
        btn("googleLogin", "Try again", "", "primary") +
          btn("settings", "Back"),
      );
  } finally {
    modal.removeEventListener("close", cancel);
  }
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
  modal.innerHTML = `<h2>Learning engine</h2><p>AI sign-in is private to this tab for up to 12 hours. New tabs start signed out. Use separate browser profiles to keep study libraries private.</p>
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
  const connected = google ? auth.acp?.connected : auth.signed;
  const logout = connected
    ? btn(google ? "googleLogout" : "logout", "Disconnect", "", "outline")
    : "";
  if (google && !auth.acp?.available)
    return pop(
      title,
      'Install the <a href="https://antigravity.google/docs/ide/extensions/acp/" target="_blank" rel="noopener noreferrer">Antigravity CLI</a> on this computer, then reopen Gemini settings. Aura uses a separate sign-in for this browser.',
      logout + back,
    );
  if (google && !connected)
    return pop(
      title,
      "Choose your own Google account in the browser window opened by Antigravity. Aura starts a separate profile for this connection. Usage limits may apply.",
      btn("googleLogin", "Continue with Google", "", "primary") + back,
    );
  if (!google && !auth.enabled)
    return pop(
      title,
      "Sign in with your own ChatGPT account and grant plan access. Usage and credit limits may apply.",
      btn("login", "Continue with ChatGPT", "", "primary") + logout + back,
    );
  const expiry = auth.expiresAt
    ? "Connected until " +
      new Date(auth.expiresAt).toLocaleString(undefined, {
        weekday: "short",
        hour: "numeric",
        minute: "2-digit",
      }) +
      " or until Aura restarts."
    : "";
  marker.textContent = "Loading available models…";
  const result = await api(google ? "gemini-models" : "models").catch(
    () => ({}),
  );
  if (!current()) return;
  if (!result.models?.length)
    return pop(
      title,
      google
        ? "No Gemini models available. Check your account access and CLI version, or disconnect and sign in again."
        : "No models available. Check your connection and plan access.",
      btn(google ? "google" : "openai", "Retry") + logout + back,
    );
  const preferred = sessionStorage.getItem(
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
    `<small>${esc(expiry)}</small><br>AI actions send relevant materials and study context to ${google ? "Google through Antigravity" : "OpenAI"}. Usage limits may apply. ${google ? "" : manageUsage()} <br><br><label>Model <select id="providerModel">${options}</select></label><br><br>${btn("autoCoach:" + (google ? "google" : "openai"), sessionStorage.getItem(feedbackKey(google)) === "on" ? "Auto feedback on" : "Auto feedback off", "sparkles", "outline")}<br><small>Automatic feedback sends unmatched attempts when you check answers.</small>`,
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
