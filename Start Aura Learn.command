#!/bin/zsh
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
url=http://127.0.0.1:3971/
ready() {
  /usr/bin/curl -fs --max-time 2 "${url}health" | /usr/bin/grep -q '"app":"aura-learn"'
}
if ! ready; then
  if launchctl print "gui/$(id -u)/local.auralearn.studio" >/dev/null 2>&1; then
    launchctl kickstart "gui/$(id -u)/local.auralearn.studio"
  elif [[ -f "$HOME/Library/LaunchAgents/local.auralearn.studio.plist" ]]; then
    launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/local.auralearn.studio.plist"
  else
    [[ -f node_modules/jszip/dist/jszip.min.js ]] || npm ci || exit 1
    exec npm start -- --open
  fi
fi
for n in {1..30}; do
  if ready; then open "$url"; exit; fi
  sleep .4
done
echo "Aura Learn could not start on port 3971. Check for another service on this port."
exit 1
