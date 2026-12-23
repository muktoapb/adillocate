#!/bin/sh
# Restores one backup:  sh /deploy/restore.sh 20261223-180000
# This replaces everything in the database. Uploaded files are put back; newer files are left alone.
# Stop adillocate-api first. To rehearse on an empty database, set PGDATABASE to its name.
set -eu
from="/backups/${1:?Give the name of a folder in /backups}"
test -s "$from/database.dump" && test -s "$from/uploads.tar.gz"
pg_restore --clean --if-exists --no-owner --single-transaction --dbname="$PGDATABASE" "$from/database.dump"
tar -C /data/uploads -xzf "$from/uploads.tar.gz"
echo "Restored $1"
