#!/bin/sh
# Builds blocklist-selectors.txt (not committed): the generic element-hiding rules of the filter lists
# that ad blockers (uBlock Origin, AdGuard, Adblock Plus) use, for tools/playthrough.mjs's BLOCKLIST check.
# A game made of fake ads must not be hidden by a real ad blocker (an `.ad-frame` once was).
#   sh tools/blocklists.sh <outdir>   then   BLOCKLIST=<outdir>/blocklist-selectors.txt node tools/playthrough.mjs ...
set -eu
out=${1:-.}
mkdir -p "$out"
for u in https://easylist.to/easylist/easylist.txt \
         https://secure.fanboy.co.nz/fanboy-annoyance.txt \
         https://easylist-downloads.adblockplus.org/easylistitaly.txt \
         https://filters.adtidy.org/extension/ublock/filters/2.txt \
         https://filters.adtidy.org/extension/ublock/filters/14.txt \
         https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/filters.txt; do
  curl -sL --max-time 120 "$u"
done | grep -E '^##[^+^]' | sed 's/^##//' \
  | grep -v -E ':(-abp-|has-text|upward|xpath|matches-css|remove|style|min-text-length|watch-attr|others|matches-path|matches-attr|contains)' \
  | sort -u > "$out/blocklist-selectors.txt"
wc -l "$out/blocklist-selectors.txt"
