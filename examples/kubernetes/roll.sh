#!/bin/bash
set -euo pipefail
test "$(kubectl --kubeconfig "${KUBECONFIG:?}" config current-context)" = k3d-finish252
k(){ kubectl -n handoff "$@"; }
k set env deployment/site HANDOFF_REVISION=trial
k rollout status deployment/site --timeout=90s
k rollout undo deployment/site
k rollout status deployment/site --timeout=90s
k get pods -l app=site -o wide
