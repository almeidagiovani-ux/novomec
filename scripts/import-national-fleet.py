from __future__ import annotations

import csv
import hashlib
import json
import re
import sqlite3
import unicodedata
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
OIL_DIR = ROOT / "oleo"
DB_PATH = ROOT / "prisma" / "dev.db"
SOURCE_ID = "senatran-frota-nacional-2026-06"
FILE_PATTERN = "I_Frota_por_UF_Municipio_Marca_e_Modelo_Ano_*_novo.TXT"
CHUNK_ROWS = 200_000


def normalized(value: str) -> str:
    text = unicodedata.normalize("NFD", value.upper())
    return re.sub(r"[^A-Z0-9]+", "", "".join(char for char in text if not unicodedata.combining(char)))


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(8 * 1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def split_make_model(value: str) -> tuple[str | None, str | None]:
    if "/" not in value:
        return None, value or None
    make, model = value.split("/", 1)
    return make.strip() or None, model.strip() or None


def flush_chunk(connection: sqlite3.Connection, aggregate: dict[tuple[str, int], list[object]]) -> None:
    connection.executemany(
        """
        INSERT INTO frota_staging
          (marca_modelo_normalizado, marca_modelo, marca, modelo, ano_fabricacao, quantidade)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(marca_modelo_normalizado, ano_fabricacao) DO UPDATE SET
          quantidade = quantidade + excluded.quantidade
        """,
        [
            (key[0], values[0], values[1], values[2], key[1], values[3])
            for key, values in aggregate.items()
        ],
    )
    aggregate.clear()


def main() -> None:
    files = sorted(OIL_DIR.glob(FILE_PATTERN))
    if not files:
        raise FileNotFoundError(f"Nenhuma base nacional encontrada: {FILE_PATTERN}")
    path = files[-1]
    stat = path.stat()
    modified_at = datetime.fromtimestamp(stat.st_mtime, timezone.utc).isoformat()
    connection = sqlite3.connect(DB_PATH)
    connection.execute("PRAGMA foreign_keys = ON")
    connection.execute("PRAGMA journal_mode = WAL")
    existing = connection.execute(
        "SELECT tamanho_bytes, modificado_em, hash_documento FROM fontes_identidade_veicular WHERE id = ?",
        (SOURCE_ID,),
    ).fetchone()
    if existing and existing[0] == stat.st_size and existing[1] == modified_at:
        print(json.dumps({"status": "unchanged", "source": SOURCE_ID}))
        connection.close()
        return

    file_hash = sha256_file(path)
    duplicate = connection.execute(
        "SELECT id FROM fontes_identidade_veicular WHERE hash_documento = ? AND id <> ?",
        (file_hash, SOURCE_ID),
    ).fetchone()
    if duplicate:
        print(json.dumps({"status": "duplicate", "duplicateOf": duplicate[0]}))
        connection.close()
        return

    connection.execute("DROP TABLE IF EXISTS temp.frota_staging")
    connection.execute(
        """
        CREATE TEMP TABLE frota_staging (
          marca_modelo_normalizado TEXT NOT NULL,
          marca_modelo TEXT NOT NULL,
          marca TEXT,
          modelo TEXT,
          ano_fabricacao INTEGER NOT NULL,
          quantidade INTEGER NOT NULL,
          PRIMARY KEY (marca_modelo_normalizado, ano_fabricacao)
        ) WITHOUT ROWID
        """
    )

    aggregate: dict[tuple[str, int], list[object]] = defaultdict(list)
    processed = 0
    accepted = 0
    with path.open("r", encoding="utf-8-sig", newline="", errors="replace") as stream:
        reader = csv.reader(stream, delimiter=";")
        next(reader, None)
        for row in reader:
            processed += 1
            if len(row) < 5:
                continue
            make_model = row[2].strip()
            try:
                year = int(row[3].strip())
                quantity = int(round(float(row[4].strip().replace(",", "."))))
            except ValueError:
                continue
            if not make_model or not 1900 <= year <= 2200 or quantity <= 0:
                continue
            key = (normalized(make_model), year)
            if not key[0]:
                continue
            make, model = split_make_model(make_model)
            if key not in aggregate:
                aggregate[key] = [make_model, make, model, quantity]
            else:
                aggregate[key][3] = int(aggregate[key][3]) + quantity
            accepted += 1
            if processed % CHUNK_ROWS == 0:
                flush_chunk(connection, aggregate)
                connection.commit()
                print(json.dumps({"progressRows": processed}), flush=True)
    if aggregate:
        flush_chunk(connection, aggregate)
        connection.commit()

    imported_at = datetime.now(timezone.utc).isoformat()
    with connection:
        connection.execute("DELETE FROM frota_nacional_veiculos WHERE fonte_id = ?", (SOURCE_ID,))
        connection.execute(
            """
            INSERT INTO fontes_identidade_veicular
              (id, titulo, arquivo_local, hash_documento, tamanho_bytes, modificado_em,
               publicado_em, importado_em, linhas_processadas, ativo)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
            ON CONFLICT(id) DO UPDATE SET
              titulo = excluded.titulo,
              arquivo_local = excluded.arquivo_local,
              hash_documento = excluded.hash_documento,
              tamanho_bytes = excluded.tamanho_bytes,
              modificado_em = excluded.modificado_em,
              publicado_em = excluded.publicado_em,
              importado_em = excluded.importado_em,
              linhas_processadas = excluded.linhas_processadas,
              ativo = 1
            """,
            (
                SOURCE_ID,
                "Frota nacional por marca, modelo e ano - junho de 2026",
                str(path.relative_to(ROOT)).replace("\\", "/"),
                file_hash,
                stat.st_size,
                modified_at,
                "2026-06",
                imported_at,
                processed,
            ),
        )
        connection.execute(
            """
            INSERT INTO frota_nacional_veiculos
              (fonte_id, marca_modelo, marca, modelo, marca_modelo_normalizado,
               ano_fabricacao, quantidade)
            SELECT ?, marca_modelo, marca, modelo, marca_modelo_normalizado,
                   ano_fabricacao, quantidade
            FROM frota_staging
            """,
            (SOURCE_ID,),
        )
    unique_rows = connection.execute("SELECT COUNT(*) FROM frota_staging").fetchone()[0]
    connection.close()
    print(
        json.dumps(
            {
                "status": "imported",
                "source": SOURCE_ID,
                "processedRows": processed,
                "acceptedRows": accepted,
                "nationalIdentities": unique_rows,
            }
        )
    )


if __name__ == "__main__":
    main()
