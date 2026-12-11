#!/usr/bin/env bash
set -Eeuo pipefail
[[ $(id -u) == 0 && $# == 1 ]] || { echo 'Usage: sudo bash build.sh RELEASE_TAG' >&2; exit 2; }
tag=$1
[[ $tag =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$ ]] || exit 2
dir="/opt/freelimeira-native/releases/$tag"
[[ -f "$dir/SOURCE-MANIFEST.sha256" && ! -e "$dir/.next-release" ]] || { echo 'Release missing or already built.' >&2; exit 1; }
[[ $(uname -m) == x86_64 && $(node -p 'process.versions.node.split(".")[0]') == 24 ]] || { echo 'Requires Linux x86_64 and Node 24.' >&2; exit 1; }
(cd "$dir" && sha256sum --strict -c SOURCE-MANIFEST.sha256 >/dev/null)
chown -R freelimeira:freelimeira "$dir"
trap 'chown -R root:freelimeira "$dir"; chmod -R go-w "$dir"' EXIT
runuser -u freelimeira -- bash -ec 'cd "$1"; npm ci --include=dev --include=optional --no-audit --no-fund; node -e "require(\"sharp\"); console.log(\"Sharp loaded on Linux\")"; npm run build:release' _ "$dir"
install -d -o freelimeira -g freelimeira "$dir/.next-release/standalone/.next-release/static"
cp -a "$dir/.next-release/static/." "$dir/.next-release/standalone/.next-release/static/"
cp -a "$dir/public" "$dir/.next-release/standalone/public"
install -d -o freelimeira -g freelimeira -m 0750 "/var/cache/freelimeira-native/$tag"
ln -s "/var/cache/freelimeira-native/$tag" "$dir/.next-release/standalone/.next-release/cache"
echo 'Build complete. Migration and activation are separate.'
