#!/bin/sh
# Assembles a build of Not As Advertised into a folder (for the site, Wavedash and itch.io alike):
#   sh tools/assemble.sh <folder>
# the page, the engine and its UI, the game folder, the fonts and icons, and the achievements (their
# list and the openachievements library). The service worker is not copied: the site adds it (Pages
# workflow); the platforms do without. No tests, tools, store art or docs but the licence.
set -e
cd "$(dirname "$0")/.."
out=${1:?usage: sh tools/assemble.sh <folder>}
mkdir -p "$out/vendor/openachievements"
cp -r index.html style.css manifest.webmanifest achievements.json icons src game fonts "$out/"
cp LICENSE "$out/"
cp vendor/openachievements/openachievements.js vendor/openachievements/openachievements.wasm vendor/openachievements/LICENSE-MIT.txt vendor/openachievements/VERSION "$out/vendor/openachievements/"
rm -f "$out/icons/README.md"
