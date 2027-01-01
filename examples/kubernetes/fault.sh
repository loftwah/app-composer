#!/bin/bash
set -euo pipefail
test "$(kubectl --kubeconfig "${KUBECONFIG:?}" config current-context)" = k3d-finish252
k(){ kubectl -n handoff "$@"; }
trap 'k scale deployment/db --replicas=1' EXIT
k scale deployment/db --replicas=0
k wait --for=delete pods -l app=db --timeout=90s
test "$(curl --max-time 12 -sS -o /dev/null -w "%{http_code}" http://localhost:14321/)" = 503
k scale deployment/db --replicas=1
trap - EXIT
k rollout status deployment/db --timeout=100s
curl -fsS --retry 3 --retry-all-errors http://localhost:14321/ | grep 'A river crossing'
