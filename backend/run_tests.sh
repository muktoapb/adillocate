#!/bin/sh
# Runs each test file at the same time, each on its own database.
# Needs a PostgreSQL server where PGURL's user may create databases.
cd "$(dirname "$0")" || exit 1
PGURL="${PGURL:-postgresql://adillocate:adillocate@localhost:5432}"
pids=""
for file in tests/test_*.py; do
    name="adillocate_$(basename "$file" .py)_test"
    psql "$PGURL/postgres" -qAt -c "CREATE DATABASE $name" 2>/dev/null
    TEST_DATABASE_URL="postgresql+psycopg://${PGURL#postgresql://}/$name" python -m pytest -q --tb=short --show-capture=no "$file" &
    pids="$pids $!"
done
failed=0
for pid in $pids; do wait "$pid" || failed=1; done
exit $failed
