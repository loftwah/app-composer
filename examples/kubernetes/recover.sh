#!/bin/bash
set -euo pipefail
test "$(kubectl --kubeconfig "${KUBECONFIG:?}" config current-context)" = k3d-finish252
k(){ kubectl -n handoff "$@"; }
db(){ k exec -i deploy/db -- psql -X -U cms -v ON_ERROR_STOP=1 -At "$@"; }
bash verifybucket
# Simulate disconnect before a schema commit. The next connection must see no table.
db <<'SQL'
begin;
create table migration_probe(id integer primary key);
insert into migration_probe values(1);
SQL
test "$(db -c "select to_regclass('public.migration_probe') is null")" = t
if db -c 'select * from migration_probe'; then exit 1; fi
# Two replicas claiming one scheduled effect in the same database.
db -c 'create table if not exists due_receipts (slot text primary key, worker text not null)'
slot="fixture$RANDOM$RANDOM"
db -c "insert into due_receipts values('$slot','one') on conflict do nothing" &
first=$!
db -c "insert into due_receipts values('$slot','two') on conflict do nothing"
wait "$first"
test "$(db -c "select count(*) from due_receipts where slot='$slot'")" = 1
copy="review$RANDOM$RANDOM"
db -c "create database $copy"
k exec deploy/db -- pg_dump -U cms -d cms --no-owner --no-privileges | db -d "$copy" >/dev/null
for name in cms "$copy";do
  test "$(db -d "$name" -c "select count(*) from ec_posts where status='published' and title='A river crossing'")" = 1
  db -d "$name" -c "select count(*) from media where status='ready'"
done
echo "Restored in $copy. Interrupted migration rolled back and one claim survived."
