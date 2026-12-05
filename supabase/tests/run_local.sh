#!/usr/bin/env bash
# Applies the migrations to a throw-away local Postgres 16 that imitates the parts
# of Supabase they rely on (auth.users, auth.uid(), roles), loads the seed and
# runs the RLS tests. pgvector is replaced by real[] when it is not installed.
# Usage: bash supabase/tests/run_local.sh
set -euo pipefail
cd "$(dirname "$0")/../.."

PGBIN=$(ls -d /usr/lib/postgresql/*/bin | tail -1)
DATA=$(mktemp -d)
SOCK=$(mktemp -d)
RUN_AS=""
if [ "$(id -u)" = "0" ]; then chown -R postgres "$DATA" "$SOCK"; RUN_AS="runuser -u postgres --"; fi

$RUN_AS "$PGBIN/initdb" -D "$DATA" -A trust >/dev/null
$RUN_AS "$PGBIN/pg_ctl" -D "$DATA" -o "-k $SOCK -c listen_addresses=''" -w start >/dev/null
trap '$RUN_AS "$PGBIN/pg_ctl" -D "$DATA" -m immediate stop >/dev/null 2>&1; rm -rf "$DATA" "$SOCK"' EXIT

PSQL="$RUN_AS psql -h $SOCK -U postgres -d postgres -v ON_ERROR_STOP=1 -q"

$PSQL -f supabase/tests/supabase_stub.sql
$PSQL -f supabase/migrations/20261205000001_core.sql

if [ -f "$("$PGBIN/pg_config" --sharedir)/extension/vector.control" ]; then
  $PSQL -f supabase/migrations/20261205000002_library.sql
else
  echo "pgvector not installed locally: testing library migration with real[] instead of vector"
  sed -e 's/create extension if not exists vector with schema extensions;//' \
      -e 's/extensions\.vector(768)/real[]/' \
      -e '/document_chunks_embedding_idx/,/vector_cosine_ops);/d' \
      supabase/migrations/20261205000002_library.sql | $PSQL
fi

$PSQL -f supabase/seed.sql
$PSQL -f supabase/tests/rls_test.sql
echo "ALL DATABASE TESTS PASSED"
