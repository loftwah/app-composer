#!/bin/bash
# Only create a new disposable local cluster. Never switch a default context.
set -euo pipefail
test ! -e ./local.config
test ! -e ./local.config.tmp
if docker image inspect finish252:v3 >/dev/null 2>&1; then echo "Choose a clean Docker host"; exit 1; fi
umask 077
k3d cluster create finish252 --api-port 127.0.0.1:0 --agents 1 --no-lb --kubeconfig-update-default=false --kubeconfig-switch-context=false --k3s-arg '--disable=traefik,servicelb,metrics-server@server:0' --timeout 120s
port=$(docker port k3d-finish252-server-0 6443/tcp | awk -F: '/^127.0.0.1:/{print $NF}')
test -n "$port"
k3d kubeconfig get finish252 | sed "s|https://127.0.0.1:0$|https://127.0.0.1:$port|" >local.config.tmp
mv local.config.tmp local.config
export KUBECONFIG="$PWD/local.config"
kubectl get nodes
docker build -t finish252:v3 app
images=(finish252:v3)
while read -r tag digest; do
  docker pull "$tag@sha256:$digest"
  if docker image inspect "$tag" >/dev/null 2>&1; then
    test "$(docker image inspect "$tag" --format "{{.Id}}")" = "$(docker image inspect "$tag@sha256:$digest" --format "{{.Id}}")" || exit 1
  fi
  docker tag "$tag@sha256:$digest" "$tag"
  images+=("$tag")
done <images.txt
for node in server agent; do
  docker save --platform linux/arm64 "${images[@]}" |
    docker exec -i "k3d-finish252-$node-0" ctr -n k8s.io images import -
done
bash install.sh
