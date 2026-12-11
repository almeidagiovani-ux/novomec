#!/usr/bin/env bash
set -Eeuo pipefail
[[ $(id -u) == 0 && $# == 1 ]] || { echo 'Usage: sudo bash activate.sh RELEASE_TAG' >&2; exit 2; }
tag=$1
[[ $tag =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$ ]] || exit 2
dir="/opt/freelimeira-native/releases/$tag"
[[ -f "$dir/.next-release/standalone/server.js" && -f /etc/freelimeira-native/app.env ]] || { echo 'Built release or configuration missing.' >&2; exit 1; }
[[ $(stat -c '%a' /etc/freelimeira-native/app.env) == 600 ]] || { echo 'app.env must be mode 600.' >&2; exit 1; }
if grep -qE '^AUTH_GOOGLE_(ID|SECRET)=.+' /etc/freelimeira-native/app.env; then echo 'Private smoke requires empty OAuth credentials.' >&2; exit 1; fi
if grep -q 'REPLACE_' /etc/freelimeira-native/app.env; then echo 'Replace protected configuration placeholders.' >&2; exit 1; fi
if [[ $(grep -c '^DATABASE_URL=' /etc/freelimeira-native/app.env) != 1 ]] || ! grep -qE '^DATABASE_URL=postgres(ql)?://freelimeira_native:[A-Za-z0-9]+@127\.0\.0\.1:5432/freelimeira_native$' /etc/freelimeira-native/app.env; then
  echo 'DATABASE_URL must use the isolated role and database over loopback with an alphanumeric password.' >&2; exit 1
fi
if systemctl is-active --quiet freelimeira-native; then echo 'Stop app and create backup before migration.' >&2; exit 1; fi
systemd-run --quiet --wait --pipe --collect --property=User=freelimeira --property=Group=freelimeira --property="WorkingDirectory=$dir" --property=EnvironmentFile=/etc/freelimeira-native/app.env /usr/bin/npm run db:migrate
old=$(readlink -f /opt/freelimeira-native/current || true)
ln -s "$dir" /opt/freelimeira-native/current.new
mv -Tf /opt/freelimeira-native/current.new /opt/freelimeira-native/current
if ! systemctl start freelimeira-native || ! curl -fsS --retry 8 --retry-delay 2 --retry-connrefused http://127.0.0.1:3181/api/health >/dev/null; then
  echo "Health failed. Prior release: $old. Check migration compatibility before rollback." >&2; exit 1
fi
printf '%s\n' "$old" > /var/lib/freelimeira-native/previous-release
echo 'Application healthy on loopback. No OAuth or public access enabled.'
