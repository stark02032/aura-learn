# Privacy and accounts

## Who can use this installation?

Run Aura Learn on your own trusted device at `http://127.0.0.1:3971/`. Keep it on loopback. Do not expose it through a public tunnel, reverse proxy or shared server. Other programs on the same computer can reach local services. Browser sign-in cannot protect you from a compromised machine or someone using your unlocked profile.

Use separate OS accounts and browser profiles for different people. A browser profile shares one library across tabs and provider sign-ins. Signing out of an AI provider leaves the study library in place. Each tab starts with its own AI sign-in. Each Gemini connection uses a separate temporary Antigravity profile. Check the account in the provider window before granting access. Someone using your unlocked browser can access open tabs, restored tabs and saved provider logins. Disconnect in each active tab or restart the local server before handing over your computer. Lock your OS account to protect the library and browser.

## What goes where?

| Action | Data and destination |
| --- | --- |
| Local study | Your browser keeps the library, notes, drafts, progress, originals, conversations and preferences in IndexedDB and local storage. No provider account is required. |
| Import a link | The local helper contacts the requested site and may follow redirects or request captions. The destination sees the connection. |
| Transcribe a recording | Local tools process temporary files on this computer. Check the transcript before including it in an AI lesson. |
| Connect ChatGPT | Your browser opens OpenAI for OAuth. The server keeps account tokens in memory. No developer account or API key is bundled. |
| Connect Gemini | Aura requests browser authentication through Antigravity. It gives each connection a separate temporary home and does not pass API keys from the server environment. It checks that authentication is required before asking Google to sign in. The CLI may write credentials and logs in the temporary profile. |
| Use AI | Depending on the action, the chosen provider can receive source text, files, lesson notes, answers, recent chats and performance data. Use **What gets sent?** in the tutor. Automatic feedback starts off for each provider. |
| Export | The browser creates an unencrypted download. Aura excludes its authentication state. Anything entered as study content or attached as an original can still be present. |

AI requests require an HTTP-only session cookie and a random identifier held in the originating tab’s session storage. Reloading the tab keeps the identifier. A fresh tab starts disconnected, including when opened from another Aura tab. Model choices and automatic feedback preferences stay in that tab and are excluded from exports. A session expires at most 12 hours after the first connection, even when the second provider connects later. A server restart ends every session. **Local mode** stops using AI for new study actions. **AI settings → Disconnect all AI** ends both connections in the current tab, clears the selected AI preferences and attempts to revoke the ChatGPT refresh token. Previously submitted requests may already have reached the provider. Aura attempts to remove temporary Google profiles on disconnect, expiry and normal shutdown. A forced termination or filesystem error can leave temporary files behind. Disconnecting Aura does not sign you out of other browser or CLI accounts. Revoke access through the provider to withdraw its grant. Provider retention and billing are governed by their own terms.

## Removing data

Export anything you want to keep before clearing site data for the Aura address. Clearing site data erases browser storage. Keep downloads private and remove them separately. Aura does not currently restore exports. Earlier installations may have left `.aura/session.json` on disk, including under the Mac application support folder. Current releases ignore that file. Revoke old authorization in ChatGPT settings before retiring an earlier installation. Never distribute a working directory or personal export.
