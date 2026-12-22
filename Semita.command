#!/bin/sh
# Double-click to open your own Semita. Close this window to stop it.
cd "$(dirname "$0")" || exit 1
curl -s -o /dev/null http://localhost:5192 && exec open http://localhost:5192
exec npm run me -- --open
