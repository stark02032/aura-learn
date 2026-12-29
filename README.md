# Aura Learn

Aura Learn is a local-first study app for turning notes and course materials into practice sessions. Study derivations, test exact recall, practise exam questions and schedule reviews without an account. Optional AI tools can explain a topic, generate a chapter or coach you through a problem.

[Study guide](GUIDE.md) · [Privacy and accounts](PRIVACY.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

## Quick start

Install Node.js 22.13 or newer with npm. In the project directory run

```sh
npm ci
npm start
```

Open [Aura Learn](http://127.0.0.1:3971/) in a modern browser. Paste a few lines of notes and choose **Start learning**. Keep the terminal running. Press Ctrl+C to stop. Once dependencies are installed, local study works offline. Importing web links and using hosted AI require internet access. The server listens on loopback only. Keep the same origin and browser profile to retain access to saved work.

## Desktop launchers

Extract the source archive to your own writable folder and install Node.js with npm. Each launcher installs dependencies on first use, starts the local server and tries to open your default browser. Keep the terminal open while studying. If a browser does not open, visit the address printed in the terminal.

| Platform | Launch |
| --- | --- |
| Windows | Double-click `Start Aura Learn.cmd`. In PowerShell you can also use `npm.cmd ci` and `npm.cmd start`. |
| Linux | Run `sh "Start Aura Learn.sh"`. Browser opening uses `xdg-open`. |
| macOS | Run `zsh "Start Aura Learn.command"` or use the optional login service below. |

After replacing an older copy, rerun `npm ci` in the project directory. Keep the same browser profile and address to see earlier work. A fresh OS or browser profile starts with its own library.

## Export your study data

Select **Export data** in the sidebar. **Download ZIP** creates a local archive with `study-data.json` and original attachments under `originals/`. The JSON links each original by its path. **JSON only** exports the same study records with file metadata and omits the attachment bytes. Both include saved lessons, practice history, notes, chats, drafts, interrupted generation, checkpoints and study preferences for this browser.

Wait for edits to save before exporting. ZIP creation needs browser memory and is limited to 1 GiB of inputs. If necessary, export JSON and download originals individually from saved lessons. Exports are unencrypted, may include anything you entered or attached and should be kept private. Neither format includes login sessions or pairing codes from Aura’s authentication system. Aura currently has no restore function.

## Optional AI

Every page opens in local mode. Opening **AI settings** shows the choices without contacting either provider. Choose a provider to begin. Each person uses their own accounts on their own installation.

### Pair your browser

1. In **AI settings**, select **ChatGPT settings** or **Gemini settings**. For Gemini, install [Antigravity CLI](https://antigravity.google/docs/ide/extensions/acp/) and verify your Google account in `agy` first. For personal accounts you can use `agy acp --login`.
2. In a second terminal, open the project folder under the same OS account as the server. Run the command shown in the pairing dialog.
3. Paste the 16-character code into the local Aura window within five minutes. Keep the code private. A code works once for one provider. A new code for that provider replaces an unused one.
4. For ChatGPT, select **Continue with ChatGPT**, sign in to OpenAI and grant plan access if eligible. For Gemini, Aura uses your local CLI session. Choose a model and confirm it.

| Provider | macOS and Linux | Windows PowerShell |
| --- | --- | --- |
| ChatGPT | `npm run pair -- chatgpt` | `npm.cmd run pair -- chatgpt` |
| Gemini | `npm run pair -- gemini` | `npm.cmd run pair -- gemini` |

Pairing authorizes a browser on your device. The provider handles account sign-in. The browser session lasts up to 12 hours from the first pairing or until the server restarts. Select **AI settings → Disconnect all AI** to end both connections for this browser. Other people should use separate OS accounts and browser profiles.

AI actions can share materials and answers with the selected provider. Auto feedback is off by default and can be enabled separately for each provider. Check generated answers against your source. [OpenAI eligibility](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt) · [Manage ChatGPT usage](https://chatgpt.com/settings/usage) · [Data handling](PRIVACY.md)

## Troubleshooting

- **Expired code** — Generate a fresh code for the same provider on the computer running Aura. Never send a code to anyone.
- **No models** — Check your account access, connectivity and CLI version. The app remains usable in local mode.
- **Port already in use** — Check whether Aura is already running before starting another copy. The optional Mac service starts at login.
- **Missing library** — Use the same browser profile and local address. Clearing site data can erase the library.

## Optional media tools

Public link import requires Python 3 available as `python3` on macOS and Linux or `python` on Windows (or set `AURA_PYTHON` to the interpreter path). For YouTube captions and the FFmpeg decoder, run

```sh
python3 -m pip install --target .media/packages youtube-transcript-api imageio-ffmpeg
```

On Windows, replace `python3` with `python` in the pip command and use `.media/whisper-cli.exe` for the executable. For local transcription, also build or install [whisper.cpp](https://github.com/ggml-org/whisper.cpp). Place a working executable at `.media/whisper-cli` with its required libraries available and the multilingual base model at `.media/ggml-base.bin`. These downloads are optional and excluded from the source release. Install them before running the macOS installer, or rerun it afterwards.

## Optional macOS service

Stop the development server first. Run `python3 install-mac.py` to build and install a per-user login service under `~/Library/Application Support/Aura Learn/`. Open **Aura Learn.webloc** or **Start Aura Learn.command**. Rerun the installer to refresh the installed copy after changes. Run `python3 install-mac.py --stop` to disable the service without deleting data.

## License and contributions

Aura Learn source is licensed under [MIT](LICENSE). See [Contributing](CONTRIBUTING.md) for tests and release hygiene. The npm private flag prevents accidental registry publication. It does not restrict source redistribution. Dependencies retain their own licenses, recorded in `package-lock.json` and their installed packages. Hosted services, provider models, third-party tools and user materials are outside this license. Aura Learn is an independent project.
