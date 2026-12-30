#!/bin/sh
# Gathers what the film needs into promo/out/build.
set -e; cd "$(dirname "$0")/.."; B=promo/out/build; rm -rf "$B"; mkdir -p "$B"
node_modules/.bin/esbuild promo/film.js --bundle --format=esm --outfile="$B/film.js" --log-level=warning
cp promo/film.html promo/film.css promo/out/levels.json build/icon.svg "$B/"; cp src/style.css "$B/app.css"; cp -R dist/fonts "$B/fonts"
