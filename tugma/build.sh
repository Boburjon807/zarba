#!/usr/bin/env bash
# Builds the static GitHub Pages site into ../_site:
#   /        -> store (index.html)
#   /admin/  -> admin panel (separate page, separate code)
set -euo pipefail
cd "$(dirname "$0")"
OUT=../_site
rm -rf "$OUT"; mkdir -p "$OUT/admin"
cp -r img data core.js store.js admin.js core.css store.css admin.css "$OUT/"
{
  echo '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>body{margin:0}[hidden]{display:none!important}</style>'
  grep -E '^<(title|link|meta name)' index.html
  echo '</head><body>'
  grep -vE '^<(title|link|meta)' index.html
  echo '</body></html>'
} > "$OUT/index.html"
sed -e 's#href="\(core\|admin\)\.css"#href="../\1.css"#g' -e 's#src="\(core\|admin\)\.js"#src="../\1.js"#g' \
    -e 's#<script src="../core.js">#<script>window.TG_ROOT="../"</script><script src="../core.js">#' admin.html > "$OUT/admin/index.html"
touch "$OUT/.nojekyll"
echo "built $(find "$OUT" -type f | wc -l) files"
