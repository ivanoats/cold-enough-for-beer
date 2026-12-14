#!/bin/sh
set -eu
chromium=$(node -p "require('playwright').chromium.executablePath()")
exec "$chromium" "$@"
