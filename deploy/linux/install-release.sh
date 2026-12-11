#!/usr/bin/env bash
set -Eeuo pipefail

if [[ $# -ne 3 ]]; then
  echo "Usage: bash deploy/linux/install-release.sh <archive.tar.gz> <release-tag> <expected-sha256>" >&2
  exit 2
fi

archive="$(realpath "$1")"
release_tag="$2"
expected_sha256="$3"
if [[ ! "$release_tag" =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$ ]]; then
  echo "Release tag has unsupported characters." >&2
  exit 2
fi
if [[ ! "$expected_sha256" =~ ^[a-fA-F0-9]{64}$ ]]; then
  echo "Expected SHA-256 must contain 64 hexadecimal characters." >&2
  exit 2
fi

actual_sha256="$(sha256sum "$archive" | awk '{print $1}')"
if [[ "${actual_sha256,,}" != "${expected_sha256,,}" ]]; then
  echo "Archive SHA-256 does not match the supplied value." >&2
  exit 1
fi

python3 "$(dirname "$0")/archive-check.py" release "$archive"

release_dir="/opt/freelimeira/releases/$release_tag"
if [[ -e "$release_dir" ]]; then
  echo "Release directory already exists; refusing to overwrite it." >&2
  exit 1
fi
install -d -o root -g root -m 0750 "$release_dir"
tar --no-same-owner --no-same-permissions -xzf "$archive" -C "$release_dir"
(cd "$release_dir" && sha256sum --strict -c SOURCE-MANIFEST.sha256 >/dev/null)

echo "Verified release unpacked at $release_dir. No deployment or migration has run."
echo "After reviewing the manifest, run: cd $release_dir && RELEASE_TAG=$release_tag bash deploy/linux/deploy.sh"
