#!/bin/sh
# Makes both promo videos (9:16 and 16:9) and the website's film and music. Needs ffmpeg. About four minutes. Usage: sh promo/make.sh [folder for the videos]
set -e; cd "$(dirname "$0")/.."; OUT="${1:-promo}"; T=promo/out; mkdir -p "$T"
node promo/music.mjs & node promo/site-music.mjs & wait; promo/build.sh
ffmpeg -v error -y -i $T/raw.wav -af "treble=g=2:f=6500,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000" -c:a pcm_s24le $T/music.wav
for n in lights waiting; do ffmpeg -v error -y -i $T/$n.wav -af "loudnorm=I=-20:TP=-2:LRA=11,aresample=44100" -c:a aac -b:a 112k -movflags +faststart site/$n.m4a; done
E=node_modules/.bin/electron; END=$(node -p "JSON.parse(require('fs').readFileSync('$T/levels.json')).frames"); MID=$((END / 2)); LONG=$(node -p "$END / 60")
for s in "1080 1920" "1920 1080"; do set -- $s; $E promo/render.cjs --w=$1 --h=$2 --from=0 --to=$MID --out=$T/$2-a.mkv & $E promo/render.cjs --w=$1 --h=$2 --from=$MID --to=$END --out=$T/$2-b.mkv & done; wait
for h in 1920 1080; do name=$([ $h = 1920 ] && echo Moonsleeve-9x16 || echo Moonsleeve-16x9)
  ffmpeg -v error -y -i $T/$h-a.mkv -i $T/$h-b.mkv -i $T/music.wav -filter_complex "[0:v][1:v]concat=n=2:v=1,noise=alls=2:allf=t,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v]" -map "[v]" -map 2:a -c:v libx264 -preset slow -crf 16 -maxrate 24M -bufsize 48M -profile:v high -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -c:a aac -b:a 256k -t $LONG -movflags +faststart "$OUT/$name.mp4" & done; wait
ffmpeg -v error -y -i "$OUT/Moonsleeve-16x9.mp4" -vf "fps=30,scale=1280:720:flags=lanczos" -c:v libx264 -preset slow -crf 25 -maxrate 2M -bufsize 4M -profile:v high -c:a aac -b:a 128k -movflags +faststart site/film.mp4
rm -f $T/*.mkv; ls -la "$OUT"/*.mp4 site/film.mp4 site/*.m4a
