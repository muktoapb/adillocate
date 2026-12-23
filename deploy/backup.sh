#!/bin/sh
# Saves the database and uploaded files to /backups and keeps 7 days.
set -eu
stamp=$(date -u +%Y%m%d-%H%M%S)
work="/backups/.partial-$stamp"
mkdir -p "$work"
pg_dump --format=custom --file="$work/database.dump"
tar -C /data/uploads -czf "$work/uploads.tar.gz" .
mv "$work" "/backups/$stamp"
find /backups -mindepth 1 -maxdepth 1 -type d -mtime +6 -exec rm -rf {} +
echo "Backup $stamp finished"
