import hashlib
import io
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = "deploy/linux/native/first-access.sh"
BASH = os.environ.get("FREELIMEIRA_TEST_BASH") or shutil.which("bash")
REQUIRED = {
    "package.json", "package-lock.json", "drizzle.config.ts", "drizzle/meta/_journal.json",
    "scripts/build-release.mjs", "deploy/linux/native/freelimeira-public.service.example",
}


@unittest.skipUnless(BASH, "Bash required")
class FirstAccessTests(unittest.TestCase):
    def shell(self, args, **settings):
        env = dict(os.environ, FREELIMEIRA_ARCHIVE_PYTHON=Path(sys.executable).as_posix())
        return subprocess.run([BASH, *args], cwd=ROOT, env=env, capture_output=True, text=True, **settings)

    def test_verify_real_entry_point(self):
        files = {path: path.encode() for path in REQUIRED}
        files["src/app/api/auth/[...nextauth]/route.ts"] = b"auth route"
        manifest = "".join(f"{hashlib.sha256(body).hexdigest()}  {name}\n" for name, body in files.items()).encode()
        cases = [
            ("valid", {}, "validation passed", 0),
            ("wrong digest", {}, "SHA-256 mismatch", 1),
            ("tampered", {"package.json": b"changed"}, "do not match the manifest", 1),
            ("unsigned file", {"src/extra.ts": b"extra"}, "do not match the manifest", 1),
            ("traversal", {"src/../package.json": b"unsafe"}, "unsafe path", 1),
            ("secret", {"src/.env.local": b"synthetic"}, "forbidden archive path", 1),
        ]
        with tempfile.TemporaryDirectory(prefix="novomec-first-access-test-") as directory:
            for case, updates, message, status in cases:
                with self.subTest(case=case):
                    archive = Path(directory) / "release file.tar.gz"
                    with tarfile.open(archive, "w:gz") as output:
                        for path, body in (files | {"SOURCE-MANIFEST.sha256": manifest} | updates).items():
                            member = tarfile.TarInfo("./" + path)
                            member.size = len(body)
                            output.addfile(member, io.BytesIO(body))
                    digest = hashlib.sha256(archive.read_bytes()).hexdigest() if case != "wrong digest" else "0" * 64
                    result = self.shell([SCRIPT, "verify", archive.as_posix(), "qa-01", digest])
                    self.assertEqual(result.returncode, status, result.stderr)
                    self.assertIn(message, result.stdout + result.stderr)
            refused = self.shell([SCRIPT, "verify", archive.as_posix(), "../preview", "0" * 64])
            self.assertIn("Invalid release tag", refused.stderr)

    def test_google_login_is_either_off_or_fully_configured(self):
        # Synthetic values only: shaped like Google credentials, never real ones.
        client = "123456789012-abcdefghijklmnop.apps.googleusercontent.com"
        secret = "SYNTHETIC-test-value_0123456789"
        base = {
            "DATABASE_URL": "postgres://freelimeira_public:" + "a" * 64 + "@127.0.0.1:5432/freelimeira_public",
            "AUTH_SECRET": "b" * 64,
            "CONTACT_PHONE_ENCRYPTION_KEY": "c" * 43,
        }
        cases = (
            ("off on loopback", "http://127.0.0.1:3182", ("", "", ""), 0, "google_login=off"),
            ("off on https", "https://novomec.com.br", ("", "", ""), 0, "google_login=off"),
            ("on on https", "https://novomec.com.br", (client, secret, "a@example.com, b@example.org"), 0, "google_login=on"),
            ("on on loopback", "http://127.0.0.1:3182", (client, secret, "a@example.com"), 1, "approved HTTPS"),
            ("partial", "https://novomec.com.br", (client, "", "a@example.com"), 1, "fully empty or fully configured"),
            ("missing key", "https://novomec.com.br", None, 1, "fully empty or fully configured"),
            ("bad client", "https://novomec.com.br", ("not-a-client", secret, "a@example.com"), 1, "client ID format"),
            ("bad emails", "https://novomec.com.br", (client, secret, "a@example.com,nope"), 1, "allowed emails"),
            ("more than 20 emails", "https://novomec.com.br", (client, secret, ",".join(f"user{i}@example.com" for i in range(25))), 0, "google_login=on"),
            ("mixed case and plus tag", "https://novomec.com.br", (client, secret, "Ana.Silva+turnos@Example.COM"), 0, "google_login=on"),
            ("double dot local part", "https://novomec.com.br", (client, secret, "a..b@example.com"), 1, "allowed emails"),
            ("leading dot local part", "https://novomec.com.br", (client, secret, ".a@example.com"), 1, "allowed emails"),
            ("hyphen domain label", "https://novomec.com.br", (client, secret, "a@-example.com"), 1, "allowed emails"),
            ("single label domain", "https://novomec.com.br", (client, secret, "a@localhost"), 1, "allowed emails"),
            ("trailing comma", "https://novomec.com.br", (client, secret, "a@example.com,"), 1, "allowed emails"),
            ("empty entry", "https://novomec.com.br", (client, secret, "a@example.com,,b@example.com"), 1, "allowed emails"),
            ("non ascii", "https://novomec.com.br", (client, secret, "jos\u00e9@example.com"), 1, "allowed emails"),
            ("local part too long", "https://novomec.com.br", (client, secret, "a" * 65 + "@example.com"), 1, "allowed emails"),
        )
        harness = r"""
source "$1"
env_file=$2
root_file() { :; }
read_config
printf 'google_login=%s\n' "$google_login"
"""
        for case, origin, google, status, message in cases:
            with self.subTest(case=case), tempfile.TemporaryDirectory(prefix="novomec-first-access-test-") as directory:
                values = dict(base, AUTH_URL=origin)
                if google is not None:
                    values.update(zip(("AUTH_GOOGLE_ID", "AUTH_GOOGLE_SECRET", "AUTH_GOOGLE_ALLOWED_EMAILS"), google))
                env = Path(directory) / "app.env"
                env.write_text("".join(f"{key}={value}\n" for key, value in values.items()), encoding="utf-8", newline="\n")
                result = self.shell(["-c", harness, "_", SCRIPT, env.as_posix()])
                self.assertEqual(result.returncode, status, result.stdout + result.stderr)
                self.assertIn(message, result.stdout + result.stderr)
                self.assertNotIn(secret, result.stdout + result.stderr)

    def test_start_guard_and_rollback_use_only_dedicated_service(self):
        cases = (
            ("first failure", "activate", "", False, False, "", 1,
             "start:freelimeira-public.service\nstop:freelimeira-public.service\n"),
            ("upgrade without compatibility", "activate", "before", False, False, "before", 1, ""),
            ("upgrade failure", "activate", "before", True, False, "before", 1,
             "start:freelimeira-public.service\nstop:freelimeira-public.service\nstart:freelimeira-public.service\n"),
            ("rollback", "rollback", "before", True, True, "candidate", 0,
             "start:freelimeira-public.service\n"),
        )
        harness = r"""
source "$1"
root=$2
release=$root/releases/candidate
tag=candidate
mkdir -p "$release" "$root/releases/before"
printf 'matching schema\n' > "$release/.migration-complete"
# Use a file for the active link in the process stub. Windows can copy instead
# of creating symlinks. The production script uses an atomic symlink rename.
if [[ -n $4 ]]; then printf '%s\n' "$root/releases/$4" > "$root/current"; fi
current_release() { if [[ -f $root/current ]]; then cat "$root/current"; fi; }
point_current() { printf '%s\n' "$1" > "$root/current"; }
if [[ $3 == rollback ]]; then
  # A newer, compatible schema stays in place on rollback.
  applied_head() { return 42; }
else
  applied_head() { printf 'matching schema\n'; }
fi
require_build() { :; }
require_migration() { :; }
check_unit() { :; }
read_config() { :; }
check_database() { :; }
check_free_port() { :; }
unit_active() { return 1; }
systemctl() { printf '%s:%s\n' "$1" "$2" >> "$root/systemctl"; }
allow_candidate=$6
wait_health() { [[ $allow_candidate == yes || $(current_release) == "$root/releases/before" ]]; }
switch_release "$3" "$5"
"""
        for case, action, old, compatible, healthy, final, status, calls in cases:
            with self.subTest(case=case), tempfile.TemporaryDirectory(prefix="novomec-first-access-test-") as directory:
                target = Path(directory)
                result = self.shell([
                    "-c", harness, "_", SCRIPT, target.as_posix(), action, old,
                    "--schema-compatible" if compatible else "", "yes" if healthy else "no",
                ])
                self.assertEqual(result.returncode, status, result.stdout + result.stderr)
                trace = target / "systemctl"
                self.assertEqual(trace.read_text() if trace.exists() else "", calls, result.stderr)
                current = target / "current"
                if final:
                    self.assertEqual(Path(current.read_text().strip()).name, final)
                else:
                    self.assertFalse(os.path.lexists(current))


if __name__ == "__main__":
    unittest.main()
