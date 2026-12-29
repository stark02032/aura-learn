// A fresh tab starts disconnected, even if the browser copied an opener's storage.
// Only the originating tab can reuse the cookie after a reload or OAuth redirect.
const authTabKey = await (async () => {
  const storage = sessionStorage;
  const resume =
    performance.getEntriesByType("navigation")[0]?.type === "reload" ||
    (storage.pendingLogin === "openai" &&
      ["?connected", "?failed", "?denied"].includes(location.search));
  function fresh() {
    storage.auraTab = crypto.randomUUID();
    storage.auraWindow = crypto.randomUUID();
    for (const k of [
      "pendingLogin",
      "preferredGemini",
      "preferredModel",
      "autoCoachGemini",
      "autoCoachChatGPT",
    ])
      storage.removeItem(k);
  }
  if (!resume || !storage.auraTab || !storage.auraWindow) fresh();
  if (navigator.locks) {
    // The lock name is separate from the key sent to the server.
    const claim = () =>
      new Promise((resolve, reject) => {
        navigator.locks
          .request(
            "aura-window-" + storage.auraWindow,
            { ifAvailable: true },
            (lock) => {
              resolve(!!lock);
              if (lock)
                return new Promise((release) =>
                  window.addEventListener("pagehide", release, { once: true }),
                );
            },
          )
          .catch(reject);
      });
    if (!(await claim())) {
      fresh();
      await claim();
    }
  }
  return storage.auraTab;
})();
window.addEventListener("pageshow", (event) => {
  if (event.persisted) location.reload();
});
