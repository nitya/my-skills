#!/usr/bin/env bash
# Runs once when the dev container is created. Installs what the skills need to run locally.
set -euo pipefail

# ffmpeg + ffprobe, for social-video-posts rendering and checks
sudo apt-get update -y && sudo apt-get install -y --no-install-recommends ffmpeg && sudo rm -rf /var/lib/apt/lists/*

ENGINE=skills/social-video-posts/engine
if [ -f "$ENGINE/package.json" ]; then
  (cd "$ENGINE" && npm install --no-audit --no-fund --loglevel=error && npx playwright install --with-deps chromium)
  node "$ENGINE/cli.mjs" setup || echo "social-video-posts setup reported a problem; run: node $ENGINE/cli.mjs doctor"
fi

# Register the skills with Copilot (CLI and VS Code read ~/.copilot/skills)
mkdir -p "$HOME/.copilot/skills"
for skill in skills/*/; do ln -sfn "$PWD/${skill%/}" "$HOME/.copilot/skills/$(basename "$skill")"; done
