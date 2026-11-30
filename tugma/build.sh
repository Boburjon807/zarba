#!/usr/bin/env bash
# Generates the GitHub Pages entry pages at the repository root, using tugma/ for code, data and photos:
#   /index.html        -> store
#   /admin/index.html  -> admin panel (separate page, separate code)
# Works both with Pages "Deploy from a branch" (main, /) and with the GitHub Actions workflow.
set -euo pipefail
cd "$(dirname "$0")"
R=..
mkdir -p "$R/admin"
{
  echo '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>body{margin:0}[hidden]{display:none!important}</style>'
  grep -E '^<(title|link|meta name)' index.html | sed -E 's#href="(core|store)\.css"#href="tugma/\1.css"#'
  echo '<script>window.TG_ROOT="tugma/"</script></head><body>'
  grep -vE '^<(title|link|meta)' index.html | sed -E 's#src="(core|store)\.js"#src="tugma/\1.js"#'
  echo '</body></html>'
} > "$R/index.html"
sed -E -e 's#href="(core|admin)\.css"#href="../tugma/\1.css"#g' -e 's#src="(core|admin)\.js"#src="../tugma/\1.js"#g' \
    -e 's#<script src="../tugma/core.js">#<script>window.TG_ROOT="../tugma/";window.TG_HOME="../"</script><script src="../tugma/core.js">#' \
    admin.html > "$R/admin/index.html"
touch "$R/.nojekyll"
echo "generated index.html and admin/index.html"
