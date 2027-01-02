#!/bin/bash
# Gets a fresh cloud session ready to work: the right Node, and the packages. Takes a second when nothing has changed.
# On your own machine it does nothing. Run "npm ci" there.
set -euo pipefail
[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] || exit 0
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}"

major=$(cat .nvmrc)
if [ -x "/opt/node$major/bin/node" ]; then
  export PATH="/opt/node$major/bin:$PATH"
  [ -z "${CLAUDE_ENV_FILE:-}" ] || echo "export PATH=\"/opt/node$major/bin:\$PATH\"" >> "$CLAUDE_ENV_FILE"
fi

stamp=node_modules/.cache/session-start
want="$(node --version) $(sha256sum package-lock.json | cut -d' ' -f1)"
if [ "$(cat "$stamp" 2>/dev/null || true)" != "$want" ]; then
  # The browser is already on the machine, so the packages must not download another.
  PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci --no-audit --no-fund --loglevel=error
  mkdir -p "$(dirname "$stamp")"
  echo "$want" > "$stamp"
fi
echo "Valley Lift is ready: Node $(node --version), packages installed. Read CLAUDE.md, then: npm run check"
