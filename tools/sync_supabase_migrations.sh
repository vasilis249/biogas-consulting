#!/usr/bin/env bash
# Builds supabase/migrations/ (what the Supabase GitHub integration applies to the production
# project on every push to main) from the canonical SQL in db/.
#
#   tools/sync_supabase_migrations.sh           # (re)write supabase/migrations
#   tools/sync_supabase_migrations.sh --check   # fail if supabase/migrations is out of date
#
# Mapping (timestamps are fixed, so a file keeps its version once it has been applied):
#   20261201000000_schema.sql   <- db/schema.sql            (fresh install: all phases)
#   20261201000100_seed.sql     <- db/seed.sql              (global parameters, emergency cards)
#   20261201000200_storage.sql  <- db/migrations/0004_phase4_storage.sql (Supabase Storage)
#   20261201NNNN00_<name>.sql   <- db/migrations/NNNN_<name>.sql for NNNN >= 0015
# db/migrations 0003–0014 are already contained in db/schema.sql. 0008 (alarm e-mail cron) is
# NOT applied automatically: it needs Vault secrets first — see docs/ALERTS_EMAIL.md.
# Every file is idempotent, so a fresh project gets the same schema as an upgraded one.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=supabase/migrations
declare -A MAP=(
  [20261201000000_schema.sql]=db/schema.sql
  [20261201000100_seed.sql]=db/seed.sql
  [20261201000200_storage.sql]=db/migrations/0004_phase4_storage.sql
)
for f in db/migrations/[0-9][0-9][0-9][0-9]_*.sql; do
  b=$(basename "$f"); n=${b%%_*}
  (( 10#$n >= 15 )) && MAP["20261201${n}00_${b#*_}"]=$f
done

if [ "${1:-}" = "--check" ]; then
  bad=0
  for k in "${!MAP[@]}"; do cmp -s "${MAP[$k]}" "$OUT/$k" || { echo "✘ $OUT/$k differs from ${MAP[$k]}"; bad=1; }; done
  for f in "$OUT"/*.sql; do [ -n "${MAP[$(basename "$f")]+x}" ] || { echo "✘ $f has no source in db/"; bad=1; }; done
  [ $bad = 0 ] && echo "supabase/migrations is in sync with db/ (${#MAP[@]} files)"
  exit $bad
fi
mkdir -p "$OUT"
rm -f "$OUT"/*.sql
for k in "${!MAP[@]}"; do cp "${MAP[$k]}" "$OUT/$k"; done
ls "$OUT"
