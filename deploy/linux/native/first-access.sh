#!/usr/bin/env bash
set +x
set -Eeuo pipefail
umask 077

name=freelimeira-public
database=freelimeira_public
root=/opt/$name
config=/etc/$name
env_file=$config/app.env
data=/var/lib/$name
cache=/var/cache/$name
unit=$name.service
unit_file=/etc/systemd/system/$unit
here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
release_unit=$here/freelimeira-public.service.example
default_origin=http://127.0.0.1:3182
work_dir=

fail() { printf '%s\n' "$*" >&2; exit 1; }
exists() { [[ -e $1 || -L $1 ]]; }

usage() {
  cat <<'EOF'
Usage:
  first-access.sh verify ARCHIVE TAG SHA256
  sudo bash first-access.sh prepare ARCHIVE TAG SHA256 [AUTH_ORIGIN]
  sudo bash first-access.sh build TAG
  sudo bash first-access.sh migrate TAG
  sudo bash first-access.sh activate TAG [--schema-compatible]
  sudo bash first-access.sh health
  sudo bash first-access.sh stop
  sudo bash first-access.sh rollback TAG --schema-compatible
EOF
  exit 2
}

set_tag() {
  tag=$1
  [[ $tag =~ ^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$ ]] || fail 'Invalid release tag.'
  release=$root/releases/$tag
}

valid_origin() {
  case $1 in
    "$default_origin"|https://novomec.com.br|https://qa-novomec.novomec.com.br) return 0 ;;
    *) return 1 ;;
  esac
}

archive_arguments() {
  [[ -f $1 && ! -L $1 ]] || fail 'Expected a regular release archive.'
  set_tag "$2"
  [[ $3 =~ ^[a-fA-F0-9]{64}$ ]] || fail 'Invalid SHA-256.'
  expected_sha=${3,,}
}

verify_archive() {
  local actual
  actual=$(sha256sum < "$1") || fail 'Could not read the release archive.'
  [[ ${actual%% *} == "$expected_sha" ]] || fail 'Release SHA-256 mismatch.'
  "${FREELIMEIRA_ARCHIVE_PYTHON:-python3}" "$here/../archive-check.py" verified-release "$1"
}

directory() {
  local path=$1 owner=$2 group=$3 mode=$4
  if ! exists "$path"; then
    install -d -o "$owner" -g "$group" -m "$mode" -- "$path"
  fi
  [[ -d $path && ! -L $path && $(stat -c '%U:%G:%a' -- "$path") == "$owner:$group:${mode#0}" ]] ||
    fail "Unexpected owner, permissions or type at $path."
}

root_file() {
  [[ -f $1 && ! -L $1 && $(stat -c '%u:%g:%a' -- "$1") == "0:0:$2" ]]
}

# Google login has two accepted states. "Off": the three values are present and empty,
# as written by prepare for a private first access. "On": an operator already
# configured all three for an approved HTTPS origin, so updates and rollbacks keep
# working. Partial or malformed values still stop every command. Values are only
# matched against patterns; they are never printed.
check_google_config() {
  local id=$1 secret=$2 emails=$3 origin=$4
  if [[ $id == '' && $secret == '' && $emails == '' ]]; then
    google_login=off
    return 0
  fi
  [[ $id != missing && $secret != missing && $emails != missing && -n $id && -n $secret && -n $emails ]] ||
    fail 'Google login must be either fully empty or fully configured (ID, secret and allowed emails).'
  [[ $origin == https://* ]] ||
    fail 'Google login is configured only for an approved HTTPS AUTH_URL.'
  [[ $id =~ ^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$ ]] ||
    fail 'Unexpected Google client ID format.'
  [[ $secret =~ ^[A-Za-z0-9_-]{20,128}$ ]] ||
    fail 'Unexpected Google client secret format.'
  # Mirror normalizeEmail/parseGoogleAllowedEmails in src/domain/google-allowlist.ts:
  # every comma-separated entry (empty ones included) must be printable ASCII and,
  # once trimmed and lowercased, a dot-atom local part at an LDH domain.
  local LC_ALL=C
  local local_pattern='^[a-z0-9_+%-]+(\.[a-z0-9_+%-]+)*$'
  local label='[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?'
  local domain_pattern="^(${label}\.)+${label}\$"
  local rest=$emails email local_part domain count=0
  while :; do
    email=${rest%%,*}
    (( ++count <= 10000 )) || fail 'Unexpected Google allowed emails list.'
    [[ ! $email =~ [^[:print:]$'\t'] ]] || fail 'Unexpected Google allowed emails list.'
    email=${email#"${email%%[![:space:]]*}"}
    email=${email%"${email##*[![:space:]]}"}
    email=${email,,}
    [[ $email == *@* && $email != *@*@* ]] || fail 'Unexpected Google allowed emails list.'
    local_part=${email%%@*}
    domain=${email#*@}
    (( ${#email} <= 254 && ${#local_part} <= 64 )) || fail 'Unexpected Google allowed emails list.'
    [[ $local_part =~ $local_pattern && $domain =~ $domain_pattern ]] || fail 'Unexpected Google allowed emails list.'
    [[ $rest == *,* ]] || break
    rest=${rest#*,}
  done
  google_login=on
}

read_config() {
  root_file "$env_file" 600 || fail 'Expected app.env owned by root with mode 0600.'
  local line key value
  local -A config_values=()
  while IFS= read -r line || [[ -n $line ]]; do
    [[ -z $line || $line == \#* ]] && continue
    [[ $line =~ ^([A-Z_]+)=(.*)$ ]] || fail 'Invalid first-access configuration line.'
    key=${BASH_REMATCH[1]}
    value=${BASH_REMATCH[2]}
    [[ ! ${config_values[$key]+present} ]] || fail 'Duplicate first-access configuration key.'
    case $key in
      DATABASE_URL|AUTH_URL|AUTH_SECRET|AUTH_GOOGLE_ID|AUTH_GOOGLE_SECRET|AUTH_GOOGLE_ALLOWED_EMAILS|CONTACT_PHONE_ENCRYPTION_KEY) ;;
      ADMIN_EMAILS|PRIVACY_CONTACT_EMAIL|PIX_KEY|PIX_MERCHANT_NAME|PIX_MERCHANT_CITY)
        [[ $value != *$'\r'* && ${#value} -le 4096 ]] || fail 'Invalid launch configuration.' ;;
      LEGAL_DOCUMENTS_VERSION)
        [[ -z $value || $value =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}\.[0-9]+$ ]] || fail 'Invalid legal documents version.' ;;
      PUBLIC_SIGNUPS)
        [[ $value == true || $value == false ]] || fail 'Invalid public signup configuration.' ;;
      VACANCY_PUBLISH_RATE_LIMIT|VACANCY_PUBLISH_WINDOW_SECONDS|VACANCY_INTEREST_RATE_LIMIT|VACANCY_INTEREST_WINDOW_SECONDS)
        [[ $value =~ ^[1-9][0-9]{0,5}$ ]] || fail 'Invalid first-access rate limit.' ;;
      *) fail 'Unexpected first-access configuration key.' ;;
    esac
    config_values[$key]=$value
  done < "$env_file"
  configured_origin=${config_values[AUTH_URL]-}
  valid_origin "$configured_origin" || fail 'Invalid first-access AUTH_URL.'
  check_google_config "${config_values[AUTH_GOOGLE_ID]-missing}" "${config_values[AUTH_GOOGLE_SECRET]-missing}" \
    "${config_values[AUTH_GOOGLE_ALLOWED_EMAILS]-missing}" "$configured_origin"
  if [[ ${config_values[PUBLIC_SIGNUPS]-false} == true ]]; then
    [[ $google_login == on && -n ${config_values[LEGAL_DOCUMENTS_VERSION]-} && -n ${config_values[PRIVACY_CONTACT_EMAIL]-} ]] ||
      fail 'Public signups require Google and versioned legal documents with a privacy contact.'
  fi
  [[ ${config_values[AUTH_SECRET]-} =~ ^[a-fA-F0-9]{64}$ &&
     ${config_values[CONTACT_PHONE_ENCRYPTION_KEY]-} =~ ^[a-zA-Z0-9_-]{43}$ ]] ||
    fail 'Invalid first-access secrets.'
  local db_pattern='^postgres(ql)?://freelimeira_public:([a-zA-Z0-9]{32,128})@127\.0\.0\.1:5432/freelimeira_public$'
  [[ ${config_values[DATABASE_URL]-} =~ $db_pattern ]] || fail 'Expected the dedicated database on 127.0.0.1:5432.'
  database_password=${BASH_REMATCH[2]}
}

admin() {
  (cd / && runuser -u postgres -- env -i PATH=/usr/bin:/bin PGCONNECT_TIMEOUT=5 \
    psql -X -w -qAt -v ON_ERROR_STOP=1 -p 5432 -d "${1}" "${@:2}")
}

check_postgres() {
  local pg_abi pg_addresses
  pg_abi=$(admin postgres -c 'show server_version_num')
  pg_addresses=$(admin postgres -c 'show listen_addresses')
  [[ $pg_abi =~ ^16[0-9]{4}$ && ${pg_addresses//[[:space:]]/} =~ ^(localhost|127\.0\.0\.1|::1)(,(localhost|127\.0\.0\.1|::1))*$ ]] ||
    fail 'Expected PostgreSQL 16 with listen_addresses restricted to loopback.'
}

check_database_access_rules() {
  local errors policy
  errors=$(admin postgres -c 'select count(*) from pg_hba_file_rules where error is not null')
  policy=$(admin postgres -c "
    select count(*) from (
      select type, database, user_name, address, netmask, auth_method
      from pg_hba_file_rules order by rule_number limit 3
    ) rules where user_name = ARRAY['freelimeira_public'] and (
      (type='local' and database=ARRAY['all'] and auth_method='reject') or
      (type='host' and database=ARRAY['freelimeira_public'] and address='127.0.0.1'
        and netmask='255.255.255.255' and auth_method='scram-sha-256') or
      (type='host' and database=ARRAY['all'] and address='all' and auth_method='reject')
    )")
  [[ $errors == 0 && $policy == 3 ]] ||
    fail 'Review and reload the three dedicated pg_hba.conf rules documented for first access.'
}

db_query() {
  (cd / && PGPASSWORD="$database_password" PGREQUIREAUTH=scram-sha-256 PGCONNECT_TIMEOUT=5 \
    /usr/bin/psql -X -w -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 5432 -U "$database" -d "$1" -c "$2")
}

check_database() {
  check_postgres
  check_database_access_rules
  [[ $(admin postgres -c "select count(*) from pg_authid where rolname='$database'
      and rolcanlogin and not (rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls or rolinherit)
      and rolpassword like 'SCRAM-SHA-256%' and not exists (select from pg_auth_members where member=pg_authid.oid)") == 1 ]] ||
    fail 'The dedicated database role is missing or does not match the expected restrictions.'
  [[ $(admin postgres -c "select count(*) from pg_database where datname='$database'
      and datdba='$database'::regrole and not exists
      (select from aclexplode(coalesce(datacl, acldefault('d',datdba))) where privilege_type='CONNECT' and grantee<>datdba)") == 1 ]] ||
    fail 'The dedicated database is missing or has a different owner or additional CONNECT grants.'
  [[ $(db_query "$database" "select current_database() || ':' || current_user || ':' || host(inet_server_addr())" 2>/dev/null) == "$database:$database:127.0.0.1" ]] ||
    fail 'SCRAM authentication to the dedicated database failed. Check the scoped pg_hba.conf rules and the protected configuration.'
  if db_query postgres 'select 1' >/dev/null 2>&1 || db_query freelimeira_native 'select 1' >/dev/null 2>&1; then
    fail 'The dedicated role can reach another database. Apply the scoped pg_hba.conf rules first.'
  fi
}

initialize_database() {
  database_password=$(openssl rand -hex 32)
  local auth_secret phone_key
  auth_secret=$(openssl rand -hex 32)
  phone_key=$(openssl rand -base64 32 | tr '+/' '-_' | tr -d '=')
  local staged_env
  staged_env=$(mktemp "$config/.app.env.XXXXXX")
  {
    printf 'DATABASE_URL=postgres://%s:%s@127.0.0.1:5432/%s\n' "$database" "$database_password" "$database"
    printf 'AUTH_URL=%s\nAUTH_SECRET=%s\n' "$origin" "$auth_secret"
    printf 'AUTH_GOOGLE_ID=\nAUTH_GOOGLE_SECRET=\nAUTH_GOOGLE_ALLOWED_EMAILS=\nCONTACT_PHONE_ENCRYPTION_KEY=%s\n' "$phone_key"
  } > "$staged_env"
  # Retain the protected configuration on a partial database setup, for operator recovery.
  ln -T -- "$staged_env" "$env_file"
  unlink -- "$staged_env"

  admin postgres -c "CREATE ROLE $database NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS"
  if ! printf '%s\n%s\n' "$database_password" "$database_password" |
    setsid --wait runuser -u postgres -- env -i PATH=/usr/bin:/bin \
      PGCONNECT_TIMEOUT=5 'PGOPTIONS=-c password_encryption=scram-sha-256' \
      psql -X -w -q -v ON_ERROR_STOP=1 -p 5432 -d postgres -c "\\password $database" >/dev/null 2>&1; then
    fail 'Could not set the dedicated role password. The protected configuration was kept for recovery.'
  fi
  admin postgres -c "CREATE DATABASE $database OWNER $database TEMPLATE template0 ALLOW_CONNECTIONS false"
  admin postgres -c "REVOKE ALL ON DATABASE $database FROM PUBLIC"
  admin postgres -c "ALTER DATABASE $database ALLOW_CONNECTIONS true"
  admin postgres -c "ALTER ROLE $database LOGIN"
}

check_unit() {
  root_file "$unit_file" 644 && cmp -s "$unit_file" "$release_unit" ||
    fail 'The existing service unit differs from the reviewed first-access unit.'
  local fragment overrides
  fragment=$(systemctl show --property=FragmentPath --value "$unit")
  overrides=$(systemctl show --property=DropInPaths --value "$unit")
  [[ $fragment == "$unit_file" && -z $overrides ]] ||
    fail 'The dedicated service has an unexpected unit path or overrides.'
}

unit_active() { systemctl is-active --quiet "$unit"; }
listeners() { ss -H -ltnp '( sport = :3182 )'; }
check_free_port() {
  local listening
  listening=$(listeners) || fail 'Could not inspect the listeners on 3182.'
  [[ -z $listening ]] || fail 'Port 3182 is already in use.'
}

healthy() {
  local pid listening body
  unit_active || return 1
  pid=$(systemctl show --property=MainPID --value "$unit") || return 1
  [[ $pid =~ ^[1-9][0-9]*$ ]] || return 1
  listening=$(listeners) || return 1
  awk -v pid="$pid" 'NR>1 || $4!="127.0.0.1:3182" || !index($0, "pid=" pid ","){exit 1} END{if(NR!=1) exit 1}' <<< "$listening" || return 1
  body=$(curl --noproxy '*' -fsS --connect-timeout 2 --max-time 4 "$default_origin/api/health" 2>/dev/null) || return 1
  [[ $body == '{"status":"ok"}' ]]
}

wait_health() {
  local attempt
  for ((attempt=0; attempt<15; attempt++)); do
    if healthy; then return 0; fi
    sleep 1
  done
  return 1
}

prepare() {
  origin=${4:-$default_origin}
  valid_origin "$origin" || fail 'Invalid first-access AUTH_ORIGIN.'
  if ! unit_active; then check_free_port; fi
  local stage
  work_dir=$(mktemp -d "$root/.incoming.XXXXXX")
  stage=$work_dir
  cp -- "$1" "$stage/source.tar.gz"
  verify_archive "$stage/source.tar.gz"
  mkdir "$stage/files"
  tar --no-same-owner --no-same-permissions -xzf "$stage/source.tar.gz" -C "$stage/files"
  cmp -s "$release_unit" "$stage/files/deploy/linux/native/freelimeira-public.service.example" ||
    fail 'The archived first-access unit differs from the installer unit.'
  printf '%s\n' "$expected_sha" > "$stage/files/.source-sha256"
  if exists "$release"; then
    release_exists
    [[ $(<"$release/.source-sha256") == "$expected_sha" ]] || fail 'The tag already names a different release.'
  fi
  if ! exists "$unit_file"; then
    local fragment
    fragment=$(systemctl show --property=FragmentPath --value "$unit")
    [[ -z $fragment ]] ||
      fail 'A service of the same name already exists elsewhere.'
  else
    root_file "$unit_file" 644 && cmp -s "$unit_file" "$release_unit" ||
      fail 'The existing service unit differs from the reviewed first-access unit.'
  fi

  check_postgres
  check_database_access_rules
  if exists "$env_file"; then
    read_config
    [[ $configured_origin == "$origin" ]] || fail 'The existing AUTH_URL differs. app.env was preserved.'
    check_database
  else
    [[ $(admin postgres -c "select count(*) from pg_roles where rolname='$database'") == 0 &&
       $(admin postgres -c "select count(*) from pg_database where datname='$database'") == 0 ]] ||
      fail 'A dedicated database or role exists without app.env. Review it before proceeding.'
  fi

  if ! getent passwd "$name" >/dev/null; then
    ! getent group "$name" >/dev/null || fail 'A group of the same name already exists without the service account.'
    useradd --system --user-group --no-create-home --home-dir /nonexistent --shell /sbin/nologin "$name"
  fi
  [[ $(id -u "$name") != 0 && $(id -Gn "$name") == "$name" &&
     $(getent passwd "$name" | cut -d: -f6-7) == /nonexistent:/sbin/nologin ]] ||
    fail 'Unexpected settings for the dedicated service account.'
  directory "$data" root root 0755
  directory "$data/photos" "$name" "$name" 0750
  directory "$cache" root root 0755
  if ! exists "$env_file"; then
    initialize_database
    read_config
    check_database
  fi
  if ! exists "$unit_file"; then
    local staged_unit
    staged_unit=$(mktemp "/etc/systemd/system/.$unit.XXXXXX")
    if ! install -o root -g root -m 0644 -- "$release_unit" "$staged_unit" ||
       ! ln -T -- "$staged_unit" "$unit_file"; then
      unlink -- "$staged_unit"
      fail 'Could not install the dedicated service without replacing an existing file.'
    fi
    unlink -- "$staged_unit"
  fi
  systemctl daemon-reload
  check_unit
  if ! exists "$release"; then
    chmod 0755 "$stage/files"
    chmod -R u-s,g-s,o-t,a+rX,go-w "$stage/files"
    chmod 0600 "$stage/files/.source-sha256"
    mv -T -- "$stage/files" "$release"
  fi
  printf 'Release %s prepared. Build, migration and activation are separate.\n' "$tag"
}

release_exists() {
  [[ -d $release && ! -L $release && $(stat -c '%u:%g:%a' "$release") == '0:0:755' ]] &&
    root_file "$release/.source-sha256" 600 || fail 'Expected a verified release prepared by this installer.'
}

build_release() {
  release_exists
  if root_file "$release/.build-complete" 600; then
    require_build
    printf 'Release %s is already built.\n' "$tag"
    return
  fi
  [[ $(uname -m) == x86_64 && $(/usr/bin/node -p 'process.versions.node.split(".")[0]') == 24 ]] ||
    fail 'Expected x86_64 and Node 24 at /usr/bin/node.'
  local build_dir built_path
  for built_path in node_modules .next-release; do
    ! exists "$release/$built_path" || fail 'An incomplete build exists. Use a new tag after inspecting it.'
  done
  work_dir=$(mktemp -d "$root/.build-$tag.XXXXXX")
  build_dir=$work_dir
  cp -a -- "$release/." "$build_dir/"
  (cd "$build_dir" && sha256sum --strict -c SOURCE-MANIFEST.sha256 >/dev/null)
  chown -R "$name:$name" "$build_dir"
  systemd-run --quiet --wait --pipe --collect --property=User="$name" --property=Group="$name" \
    --property=ProtectSystem=strict --property=ProtectHome=true --property=NoNewPrivileges=true \
    --property=PrivateTmp=true --property="InaccessiblePaths=$config $data $cache" \
    --property="ReadWritePaths=$build_dir" \
    /usr/bin/env -i HOME="$build_dir" PATH=/usr/bin:/bin /usr/bin/bash -ec '
    cd "$1"
    /usr/bin/npm ci --include=dev --include=optional --no-audit --no-fund
    /usr/bin/node -e "require(\"sharp\")"
    /usr/bin/npm run build:release
    test -f .next-release/standalone/server.js
    mkdir -p .next-release/standalone/.next-release/static
    cp -a .next-release/static/. .next-release/standalone/.next-release/static/
    cp -a public .next-release/standalone/public
    ln -s "$2" .next-release/standalone/.next-release/cache
  ' _ "$build_dir" "$cache/$tag"
  directory "$cache/$tag" "$name" "$name" 0750
  # Seal the build before making it available to the runtime account.
  chown -hR root:root "$build_dir/node_modules" "$build_dir/.next-release"
  chmod -R u-s,g-s,o-t,go-w "$build_dir/node_modules" "$build_dir/.next-release"
  for built_path in node_modules .next-release; do
    mv -T -- "$build_dir/$built_path" "$release/$built_path"
  done
  printf '%s\n' "$(<"$release/.source-sha256")" > "$release/.build-complete"
  printf 'Built release %s with the locked npm dependencies and Sharp.\n' "$tag"
}

require_build() {
  release_exists
  root_file "$release/.build-complete" 600 &&
    [[ $(<"$release/.build-complete") == "$(<"$release/.source-sha256")" &&
       -f $release/.next-release/standalone/server.js ]] || fail 'Build the release before proceeding.'
}

schema_head() {
  (cd "$release" && /usr/bin/node -e '
    const fs = require("node:fs");
    const { createHash } = require("node:crypto");
    const { tag, when } = JSON.parse(fs.readFileSync("drizzle/meta/_journal.json", "utf8")).entries.at(-1);
    console.log(when + ":" + createHash("sha256").update(fs.readFileSync("drizzle/" + tag + ".sql")).digest("hex"));
  ')
}

applied_head() {
  db_query "$database" "select created_at || ':' || hash from drizzle.__drizzle_migrations order by created_at desc limit 1"
}

migrate_release() {
  require_build
  check_unit
  read_config
  check_database
  ! unit_active || fail 'Stop the first-access service and take a dedicated backup before migrating an upgrade.'
  local desired previous
  desired=$(schema_head)
  previous=$(applied_head 2>/dev/null || true)
  if [[ -n $previous && ${previous%%:*} -ge ${desired%%:*} && $previous != "$desired" ]]; then
    fail 'The live migration head is newer or differs from this release.'
  fi
  systemd-run --quiet --wait --collect --property=User="$name" --property=Group="$name" \
    --property="WorkingDirectory=$release" --property="EnvironmentFile=$env_file" \
    --property=ProtectSystem=strict --property=ProtectHome=true --property=NoNewPrivileges=true \
    --property=PrivateTmp=true --property="InaccessiblePaths=$data $cache" \
    --property=StandardOutput=null --property=StandardError=null \
    /usr/bin/node node_modules/drizzle-kit/bin.cjs migrate || fail 'Migration failed. Review the dedicated database and migration journal.'
  [[ $(applied_head) == "$desired" ]] || fail 'Migration did not reach the expected release head.'
  local total
  total=$(db_query "$database" 'select count(*) from function_catalog where active')
  [[ $total =~ ^[0-9]+$ && $total -ge 33 ]] || fail 'The active function catalog is incomplete.'
  printf '%s\n' "$desired" > "$release/.migration-complete"
  printf 'Migration head verified for %s. Active functions: %s.\n' "$tag" "$total"
}

require_migration() {
  root_file "$release/.migration-complete" 600 &&
    [[ $(<"$release/.migration-complete") == "$(schema_head)" ]] || fail 'Migrate and verify this release first.'
}

current_release() {
  if ! exists "$root/current"; then return 0; fi
  [[ -L $root/current && $(stat -c '%u' -- "$root/current") == 0 ]] || fail 'Unexpected current release link.'
  local target
  target=$(readlink -- "$root/current")
  [[ $target == "$root/releases/"* && ${target#"$root/releases/"} =~ ^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$ &&
     -d $target && ! -L $target ]] || fail 'Current does not name a dedicated release.'
  printf '%s\n' "$target"
}

point_current() {
  local link_dir
  link_dir=$(mktemp -d "$root/.links.XXXXXX") || return 1
  if ln -s -- "$1" "$link_dir/current" && mv -Tf -- "$link_dir/current" "$root/current"; then
    rmdir -- "$link_dir"
    return
  fi
  if exists "$link_dir/current"; then unlink -- "$link_dir/current"; fi
  rmdir -- "$link_dir"
  return 1
}

switch_release() {
  local action=$1 compatibility=${2:-} old
  require_build
  require_migration
  check_unit
  read_config
  check_database
  old=$(current_release)
  if [[ $action == activate ]]; then
    [[ $(applied_head) == "$(<"$release/.migration-complete")" ]] || fail 'Database migration head does not match the activation.'
    if [[ -n $old && $old != "$release" && $compatibility != --schema-compatible ]]; then
      fail 'Review schema compatibility with the current release before switching.'
    fi
  else
    [[ -n $old && $old != "$release" ]] || fail 'Rollback requires a different previously migrated release.'
  fi
  if [[ $old == "$release" ]] && healthy; then
    printf 'Release %s is already healthy on %s.\n' "$tag" "$default_origin"
    return
  fi
  if unit_active; then systemctl stop "$unit"; fi
  check_free_port
  if point_current "$release" && systemctl start "$unit" && wait_health; then
    printf 'Release %s is healthy on %s.\n' "$tag" "$default_origin"
    return
  fi
  systemctl stop "$unit" || fail 'Activation failed and the dedicated service could not be stopped.'
  if [[ -n $old && $old != "$release" ]]; then
    if point_current "$old" && systemctl start "$unit" && wait_health; then
      fail 'Switch failed. The previous release is healthy again. The database was preserved.'
    fi
    fail 'Switch failed and the previous service could not be verified. Inspect the dedicated unit before retrying.'
  fi
  if [[ -z $old && $(current_release) == "$release" ]]; then unlink -- "$root/current"; fi
  fail 'Activation failed. The dedicated service is stopped and the database was preserved.'
}

cleanup() {
  if [[ $work_dir == "$root/.incoming."* || $work_dir == "$root/.build-"* ]]; then
    rm -rf -- "$work_dir"
  fi
}

main() {
  local action=${1:-}
  [[ $# -gt 0 ]] || usage
  shift
  case $action in
    verify|prepare)
      if [[ $action == verify ]]; then [[ $# == 3 ]] || usage; else [[ $# == 3 || $# == 4 ]] || usage; fi
      archive_arguments "$1" "$2" "$3"
      if [[ $action == verify ]]; then verify_archive "$1"; return; fi
      ;;
    build|migrate) [[ $# == 1 ]] || usage; set_tag "$1" ;;
    activate) [[ $# == 1 || ( $# == 2 && $2 == --schema-compatible ) ]] || usage; set_tag "$1" ;;
    rollback) [[ $# == 2 && $2 == --schema-compatible ]] || usage; set_tag "$1" ;;
    health|stop) [[ $# == 0 ]] || usage ;;
    *) usage ;;
  esac

  [[ $(uname -s) == Linux && $(id -u) == 0 ]] || fail 'Run installation commands as root on the Linux host.'
  unset FREELIMEIRA_ARCHIVE_PYTHON
  local pg_var
  for pg_var in ${!PG@}; do unset "$pg_var"; done
  trap cleanup EXIT
  if [[ $action == prepare ]]; then
    verify_archive "$1"
    directory "$config" root root 0700
  else
    [[ -d $config && ! -L $config && $(stat -c '%u:%g:%a' "$config") == '0:0:700' ]] || fail 'Prepare the dedicated installation first.'
  fi
  if ! exists "$config/install.lock"; then
    (set -o noclobber; : > "$config/install.lock") 2>/dev/null || true
  fi
  root_file "$config/install.lock" 600 || fail 'Unexpected first-access lock file.'
  exec 9<"$config/install.lock"
  flock -n 9 || fail 'Another first-access operation is in progress.'
  case $action in
    prepare)
      directory "$root" root root 0755
      directory "$root/releases" root root 0755
      prepare "$@" ;;
    build) build_release ;;
    migrate) migrate_release ;;
    activate|rollback) switch_release "$action" "${2:-}" ;;
    stop) check_unit; systemctl stop "$unit" ;;
    health) check_unit; healthy || fail 'The dedicated service is not healthy on loopback.'; printf 'Healthy: %s/api/health\n' "$default_origin" ;;
  esac
}

if [[ ${BASH_SOURCE[0]} == "$0" ]]; then main "$@"; fi
