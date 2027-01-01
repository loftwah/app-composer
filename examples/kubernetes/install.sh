#!/bin/bash
set -euo pipefail
test "$(kubectl --kubeconfig "${KUBECONFIG:?}" config current-context)" = k3d-finish252
k(){ kubectl -n handoff "$@"; }
kubectl create namespace handoff
pw=$(openssl rand -hex 24)
key=$(openssl rand -hex 20)
secret(){
  local name=$1; shift; printf '%s\n' "$@" | k create secret generic "$name" --from-env-file=/dev/stdin
}
secret db-login POSTGRES_PASSWORD="$pw" POSTGRES_USER=cms POSTGRES_DB=cms
secret object-login AWS_ACCESS_KEY_ID=fixture AWS_SECRET_ACCESS_KEY="$key"
secret site-login PGPASSWORD="$pw" S3_ACCESS_KEY_ID=fixture S3_SECRET_ACCESS_KEY="$key" S3_ENDPOINT=http://media:8333 S3_REGION=us-east-1 S3_BUCKET=notes
printf '{"identities":[{"name":"editor","credentials":[{"accessKey":"fixture","secretKey":"%s"}],"actions":["Admin:notes","Read:notes","Write:notes","List:notes","Tagging:notes"]}]}' "$key" | kubectl -n handoff create secret generic bucket-policy --from-file=config.json=/dev/stdin
k apply -f isolation.json
k apply -f fixture.json
for service in db sessions media site; do
  k rollout status "deployment/$service" --timeout=180s
done
k exec -i deployment/site -- node --input-type=module - setup <bucket.mjs
