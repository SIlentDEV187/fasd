#!/bin/sh
# Liest eine Webseite ueber Firecrawl als Markdown: agenten/lesen.sh URL AUSGABEDATEI
# Der echte Schluessel wird vom Netzwerk-Proxy eingesetzt, hier steht nur ein Platzhalter.
set -eu
[ $# -eq 2 ] || { echo "Aufruf: $0 URL AUSGABEDATEI" >&2; exit 2; }
export FIRECRAWL_API_KEY="${FIRECRAWL_API_KEY:-fc-00000000000000000000000000000000}" FIRECRAWL_NO_ENDPOINT_FEEDBACK=1
exec npx -y firecrawl-cli@1.32.0 scrape "$1" -o "$2"
