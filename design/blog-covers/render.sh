#!/bin/sh
# Render a cover HTML file to a 3200x1800 PNG: ./render.sh whatsapp-auto-reply
set -e
CHROME="${CHROME:-$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1194/chrome-mac/headless_shell}"
cd "$(dirname "$0")"
"$CHROME" --headless --hide-scrollbars --force-device-scale-factor=2 --window-size=1600,900 \
  --virtual-time-budget=4000 --screenshot="$PWD/$1.png" "file://$PWD/$1.html"
