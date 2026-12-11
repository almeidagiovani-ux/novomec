#!/usr/bin/env python3
"""Validate archive members before extraction; never extract from here."""
import hashlib
import re
import sys
import tarfile

RELEASE_FILES = {".dockerignore", "Dockerfile", "package.json", "package-lock.json", "next.config.mjs", "drizzle.config.ts", "tsconfig.json", "postcss.config.mjs", "SOURCE-MANIFEST.sha256"}
RELEASE_ROOTS = {"src", "public", "drizzle", "deploy", "scripts"}
MANIFEST = "SOURCE-MANIFEST.sha256"
FIRST_ACCESS_FILES = {"package.json", "package-lock.json", "drizzle.config.ts", "drizzle/meta/_journal.json", "scripts/build-release.mjs", "deploy/linux/native/freelimeira-public.service.example"}


def safe_name(name):
    if name.startswith("/") or "\\" in name or any(ord(char) < 32 for char in name):
        return None
    if name in (".", "./"):
        return ""
    if name.startswith("./"):
        name = name[2:]
    name = name.rstrip("/")
    parts = name.split("/")
    if not name or any(part in ("", ".", "..") for part in parts):
        return None
    return name


def permitted_release(path):
    parts = path.split("/")
    lowered = [part.lower() for part in parts]
    if any(part in {"node_modules", "tests", "test", "fixtures", "fixture", "__fixtures__", "__pycache__"} or part.endswith(".pyc") or part == ".env" or part.startswith(".env.") or part == ".next" or part.startswith(".next-") or re.fullmatch(r"client_secret_.*\.json", part) for part in lowered):
        return False
    if path == "src/app/dev" or path.startswith("src/app/dev/") or path == "src/app/api/demo" or path.startswith("src/app/api/demo/") or path == "public/freela-demo-worker.png":
        return False
    if re.match(r"^(seed|fixture|verify).*\.(?:[cm]?js|[jt]sx?)$", lowered[-1]):
        return False
    if len(parts) == 1:
        return path in RELEASE_FILES or path in RELEASE_ROOTS
    if parts[0] not in RELEASE_ROOTS:
        return False
    if parts[0] == "scripts":
        return path == "scripts/build-release.mjs"
    if parts[0] == "deploy":
        return path == "deploy/linux" or path.startswith("deploy/linux/")
    return True


def validate(archive, mode):
    seen = set()
    hashes = {}
    manifest = None
    with tarfile.open(archive, "r:gz") as tar:
        for member in tar:
            path = safe_name(member.name)
            if path is None or not (member.isfile() or member.isdir()):
                raise ValueError("unsafe path or archive member type")
            if not path:
                if not member.isdir():
                    raise ValueError("invalid archive root")
                continue
            if path in seen:
                raise ValueError("duplicate archive path")
            seen.add(path)
            if mode in ("release", "verified-release"):
                allowed = permitted_release(path)
            elif mode == "backup":
                allowed = path == "database.dump" or path == "photos" or path.startswith("photos/")
            else:
                raise ValueError("invalid validation mode")
            if not allowed:
                raise ValueError("forbidden archive path")
            if mode == "verified-release" and member.isfile():
                with tar.extractfile(member) as contents:
                    if path == MANIFEST:
                        if member.size > 1024 * 1024:
                            raise ValueError("source manifest is too large")
                        manifest = contents.read().decode("utf-8")
                    else:
                        digest = hashlib.sha256()
                        for chunk in iter(lambda: contents.read(65536), b""):
                            digest.update(chunk)
                        hashes[path] = digest.hexdigest()
    if not seen:
        raise ValueError("empty archive")
    if mode == "verified-release":
        if manifest is None or not FIRST_ACCESS_FILES.issubset(hashes):
            raise ValueError("required release files are missing")
        expected = {}
        for line in manifest.splitlines():
            entry = re.fullmatch(r"([0-9a-f]{64})  (.+)", line)
            if not entry or entry[2] in expected:
                raise ValueError("invalid source manifest")
            expected[entry[2]] = entry[1]
        if hashes != expected:
            raise ValueError("source files do not match the manifest")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("Usage: archive-check.py release|verified-release|backup ARCHIVE")
    try:
        validate(sys.argv[2], sys.argv[1])
    except (OSError, tarfile.TarError, ValueError) as error:
        sys.exit(f"Archive rejected: {error}")
    print("Archive member validation passed.")
