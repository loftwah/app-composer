#!/bin/bash
set -euo pipefail
test "$(kubectl --kubeconfig "${KUBECONFIG:?}" config current-context)" = k3d-finish252
kubectl -n handoff exec deploy/sessions -- sh -ec '
  test "$(valkey-cli dbsize)" = 1
  valkey-cli --scan | while read -r k; do valkey-cli expire "$k" 1; done
  sleep 2
  test "$(valkey-cli dbsize)" = 0'
