#!/usr/bin/env bash
# WeekCoach app icons.
# Drawn with ImageMagick shapes (no photography, no font files), so they stay sharp
# and match the brand colours from section 7 of the product document.
# Run:  bash scripts/make-icons.sh
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=public/icons
mkdir -p "$OUT"

INDIGO='#4338CA'   # main colour
WHITE='#FFFFFF'
CORAL='#FF7A66'    # main action
MINT='#34D399'     # completed

# ---- icon: rounded indigo tile, white calendar, coral check, mint rest bar ----
logo() {
  local size=$1 radius=$2 out=$3
  local cx=$(( size / 2 ))
  local w=$(( size * 62 / 100 ))          # calendar width
  local h=$(( size * 56 / 100 ))          # calendar height
  local x1=$(( cx - w / 2 ))
  local x2=$(( cx + w / 2 ))
  local y1=$(( cx - h / 2 ))
  local y2=$(( cx + h / 2 ))
  local band=$(( y1 + (y2 - y1) * 22 / 100 ))
  local rr=$(( w / 8 ))
  local stroke=$(( w / 12 ))

  convert -size "${size}x${size}" xc:none \
    -fill "$INDIGO" -draw "roundrectangle 0,0 $((size-1)),$((size-1)) $radius,$radius" \
    -fill "$WHITE" -draw "roundrectangle $x1,$y1 $x2,$y2 $rr,$rr" \
    -fill "$INDIGO" -draw "roundrectangle $((x1+stroke)),$((y1+stroke)) $((x2-stroke)),$band $((rr/2)),$((rr/2))" \
    -fill "$WHITE" -draw "circle $((x1 + w*27/100)),$y1 $((x1 + w*27/100)),$((y1 - size*4/100))" \
    -fill "$WHITE" -draw "circle $((x1 + w*73/100)),$y1 $((x1 + w*73/100)),$((y1 - size*4/100))" \
    -stroke "$CORAL" -strokewidth "$stroke" -fill none \
    -draw "stroke-linecap round polyline $((x1 + w*22/100)),$((y1 + h*63/100)) $((x1 + w*43/100)),$((y1 + h*82/100)) $((x1 + w*78/100)),$((y1 + h*38/100))" \
    "$out"
}

logo 512 112 "$OUT/icon-512.png"
logo 192 42  "$OUT/icon-192.png"
logo 180 40  "$OUT/apple-touch-icon.png"
logo 96  22  "$OUT/icon-96.png"
logo 48  12  "$OUT/favicon-48.png"
logo 32  8   "$OUT/favicon-32.png"

# ---- maskable: full-bleed tile with the logo inside the safe zone ----
convert -size 512x512 xc:"$INDIGO" \
  \( -size 512x512 xc:none \
     -fill "$WHITE" -draw "roundrectangle 140,160 372,384 30,30" \
     -fill "$INDIGO" -draw "roundrectangle 156,176 356,222 16,16" \
     -fill "$WHITE" -draw "circle 196,160 196,142" -fill "$WHITE" -draw "circle 316,160 316,142" \
     -stroke "$CORAL" -strokewidth 26 -fill none \
     -draw "stroke-linecap round polyline 190,292 226,328 320,244" \) \
  -compose over -composite "$OUT/icon-maskable-512.png"

# ---- 1024 splash: same logo, square, larger ----
convert -size 1024x1024 xc:"$INDIGO" \
  \( -size 1024x1024 xc:none \
     -fill "$WHITE" -draw "roundrectangle 250,290 774,806 56,56" \
     -fill "$INDIGO" -draw "roundrectangle 282,322 742,414 30,30" \
     -fill "$WHITE" -draw "circle 366,290 366,258" -fill "$WHITE" -draw "circle 658,290 658,258" \
     -stroke "$CORAL" -strokewidth 52 -fill none \
     -draw "stroke-linecap round polyline 348,556 440,648 636,452" \) \
  -compose over -composite "$OUT/splash-1024.png"

echo "icons written to $OUT:"
identify "$OUT"/*.png | awk '{print $1, $2, $3}'
