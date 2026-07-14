from __future__ import annotations

import hashlib
import json
from datetime import date
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
OIL_DIR = ROOT / "oleo"
MANIFEST_FILE = OIL_DIR / "catalog-manifest.json"
OUTPUT_FILE = ROOT / "data" / "incremental-source-audit.json"


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(4 * 1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main() -> None:
    manifest = json.loads(MANIFEST_FILE.read_text(encoding="utf-8"))
    registered = {item["file"]: item for item in manifest["documents"]}
    candidates = sorted(path for path in OIL_DIR.iterdir() if path.is_file() and "_novo" in path.stem.lower())
    hashes: dict[str, str] = {}
    report = []

    for path in candidates:
        file_hash = sha256_file(path)
        duplicate_of = hashes.get(file_hash)
        hashes.setdefault(file_hash, path.name)
        document = registered.get(path.name)
        is_fleet = path.name.startswith("I_Frota_por_UF_Municipio_Marca_e_Modelo_Ano_")
        if duplicate_of:
            disposition = "duplicata_ignorada"
        elif is_fleet:
            disposition = "identidade_veicular_incremental"
        elif document:
            disposition = document["status"]
        else:
            disposition = "aguardando_curadoria"
        report.append(
            {
                "file": path.name,
                "sizeBytes": path.stat().st_size,
                "sha256": file_hash,
                "registered": bool(document) or is_fleet,
                "duplicateOf": duplicate_of,
                "disposition": disposition,
            }
        )

    payload = {
        "version": 1,
        "auditedAt": date.today().isoformat(),
        "files": report,
        "summary": {
            "files": len(report),
            "registered": sum(1 for item in report if item["registered"]),
            "pending": sum(1 for item in report if item["disposition"] == "aguardando_curadoria"),
            "duplicates": sum(1 for item in report if item["duplicateOf"]),
        },
    }
    OUTPUT_FILE.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(payload["summary"], ensure_ascii=True))


if __name__ == "__main__":
    main()
