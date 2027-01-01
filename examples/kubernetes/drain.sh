#!/bin/bash
set -euo pipefail
test "$(kubectl --kubeconfig "${KUBECONFIG:?}" config current-context)" = k3d-finish252
k(){ kubectl -n handoff "$@"; }
target=$(k get pods -l app=site -o json | python3 -c "import sys,json;print(next(i['metadata']['name'] for i in json.load(sys.stdin)['items'] if i['spec']['nodeName'].endswith('server-0') and not i['metadata'].get('deletionTimestamp')))")
kubectl -n handoff port-forward "pod/$target" 14324:4321 >peer.log 2>&1 &
forward=$!
trap 'kill "$forward"' EXIT
sleep 1
peer=http://localhost:14324
curl -fsS "$peer/" | grep -q 'A river crossing'
node=k3d-finish252-agent-0
trap 'kubectl uncordon "$node"; kill "$forward"' EXIT
kubectl drain "$node" --pod-selector=app=site --ignore-daemonsets --timeout=100s
curl -fsS "$peer/" | grep -q 'A river crossing'
k rollout status deploy/site --timeout=90s
