from __future__ import annotations

import hashlib
import json
import os
import re
import time
import unicodedata
from datetime import date
from pathlib import Path
from typing import Any

import pdfplumber
from pypdf import PdfReader


ROOT = Path(__file__).resolve().parents[1]
OIL_DIR = ROOT / "oleo"
DATA_DIR = ROOT / "data"
MANIFEST_FILE = OIL_DIR / "catalog-manifest.json"
OUTPUT_FILE = DATA_DIR / "oil-catalog.import.json"


def write_json(path: Path, value: Any) -> None:
    """Replace generated data atomically, retrying transient OneDrive locks."""
    payload = json.dumps(value, ensure_ascii=False, indent=2)
    temporary = path.with_suffix(f"{path.suffix}.tmp")
    for attempt in range(5):
        try:
            temporary.write_text(payload, encoding="utf-8")
            os.replace(temporary, path)
            return
        except OSError:
            if attempt == 4:
                raise
            time.sleep(0.4 * (attempt + 1))


HAVOLINE_TABLES = {
    4: ["AUDI", "BMW"],
    5: ["BMW"],
    6: ["BMW", "CHERY"],
    7: ["CHEVROLET"],
    8: ["CHEVROLET", "CITROEN"],
    9: ["DODGE", "FIAT"],
    10: ["FIAT"],
    11: ["FIAT", "FORD"],
    12: ["FORD", "HONDA"],
    13: ["HYUNDAI"],
    14: ["JAC", "JEEP"],
    15: ["KIA MOTORS", "LAND ROVER"],
    16: ["LAND ROVER", "LEXUS"],
    17: ["MERCEDES-BENZ"],
    18: ["MITSUBISHI"],
    19: ["NISSAN", "PEUGEOT"],
    20: ["PEUGEOT", "PORSCHE"],
    21: ["PORSCHE"],
    22: ["RENAULT"],
    23: ["TOYOTA"],
    24: ["VOLKSWAGEN"],
    25: ["VOLKSWAGEN"],
}


HAVOLINE_PRODUCTS = {
    1: ("Havoline ProDS Full Synthetic API SP SAE 0W-20", "0W-20", "API SP"),
    2: ("Havoline ProDS Full Synthetic Motor Oil SAE 0W-20", "0W-20", None),
    3: ("Havoline ProDS F SAE 5W-20", "5W-20", None),
    4: ("Havoline ProDS Full Synthetic API SP SAE 5W-30", "5W-30", "API SP"),
    5: ("Havoline ProDS M SAE 5W-30", "5W-30", None),
    6: ("Havoline Sintetico SAE 5W-30", "5W-30", None),
    7: ("Havoline Semissintetico SAE 5W-30", "5W-30", None),
    8: ("Havoline Ultra W SAE 5W-40", "5W-40", None),
    9: ("Havoline Sintetico SN SAE 5W-40", "5W-40", "API SN"),
    10: ("Havoline Semissintetico SAE 10W-30", "10W-30", None),
    11: ("Havoline Semissintetico SAE 10W-40", "10W-40", None),
    12: ("Delo 400 SDE SAE 10W-30 CK-4", "10W-30", "API CK-4"),
    13: ("Delo 400 SDE SAE 15W-40 CK-4", "15W-40", "API CK-4"),
    14: ("Ursa Premium TDX E4 SAE 10W-40", "10W-40", "ACEA E4"),
    15: ("Ursa Premium TDX SAE 15W-40", "15W-40", None),
    16: ("Ursa Super TD SAE 15W-40", "15W-40", None),
}


DAFRA_ROWS = [
    ("APACHE RTR 200", "198CC M1 IE 4V", "10W-40", 1.2, "Mobil 1 Racing 4T"),
    ("APACHE STREET 150", "147CC M1 Carb 2V", "20W-50", 1.0, "Mobil Super Moto 4T"),
    ("CITYCLASS 200i", "199CC M1 IE 2V", "20W-50", 1.0, "Mobil Super Moto 4T"),
    ("CITYCOM 300i", "264CC M1 IE 4V", "10W-40", 1.2, "Mobil Super Moto 4T MX"),
    ("CITYCOM 300i", "278CC M1 IE 4V", "10W-40", 1.2, "Mobil Super Moto 4T MX"),
    ("CITYCOM HD 300", "278CC M1 IE 4V", "10W-40", 1.2, "Mobil Super Moto 4T MX"),
    ("CRUISYM 150", "149,57CC M1 IE 4V", "10W-30", 1.0, "Mobil Super Moto 4T"),
    ("FIDDLE III", "125CC M1 Carb 2V", "20W-50", 0.85, "Mobil Super Moto 4T"),
    ("HORIZON 150", "149CC L1 Carb 2V", "20W-50", 1.0, "Mobil Super Moto 4T"),
    ("HORIZON 250", "250CC M1 IE 4V", "10W-40", 1.3, "Mobil Super Moto 4T MX"),
    ("KANSAS 150", "149CC M1 Carb 2V", "20W-50", 1.0, "Mobil Super Moto 4T"),
    ("LASER 150", "149CC M1 Carb 2V", "20W-50", 0.75, "Mobil Super Moto 4T"),
    ("MAXSYM 400i", "399CC M1 IE 4V", "10W-40", 1.9, "Mobil Super Moto 4T MX"),
    ("NH 190", "183CC M1 IE 4V", "10W-30", 1.0, "Mobil Super Moto 4T MX"),
    ("NEXT 250", "249CC M1 IE 4V", "10W-40", 1.5, "Mobil Super Moto 4T MX"),
    ("NEXT 300", "278CC M1 IE 4V", "10W-40", 1.5, "Mobil Super Moto 4T MX"),
    ("RIVA 150", "149CC M1 Carb 2V", "20W-50", 1.0, "Mobil Super Moto 4T"),
    ("RIVA CARGO", "149CC M1 Carb 2V", "20W-50", 1.0, "Mobil Super Moto 4T"),
    ("ROADWIN 250R", "247CC M1 IE 4V", "15W-50", 1.3, "Mobil Super Moto 4T MX"),
    ("SMART 125", "124CC M1 IE 2V", "20W-50", 0.75, "Mobil Super Moto 4T"),
    ("SPEED 150", "149CC M1 Carb 2V", "20W-50", 1.0, "Mobil Super Moto 4T"),
    ("SUPER 100", "97CC M1 Carb 2V", "20W-50", 0.7, "Mobil Super Moto 4T"),
    ("SUPER 50", "50CC M1 Carb 2V", "20W-50", 0.8, "Mobil Super Moto 4T"),
    ("ZIG 100", "102CC M1 Carb 2V", "20W-50", 0.8, "Mobil Super Moto 4T"),
    ("ZIG 50", "49CC M1 Carb 2V", "20W-50", 0.8, "Mobil Super Moto 4T"),
    ("ZIG+", "102CC M1 Carb 2V", "20W-50", 0.8, "Mobil Super Moto 4T"),
]


def clean(value: Any) -> str | None:
    text = re.sub(r"\s+", " ", str(value or "")).strip()
    return text or None


def normalized(value: Any) -> str:
    text = unicodedata.normalize("NFD", str(value or "").upper())
    return re.sub(r"[^A-Z0-9]+", "", "".join(c for c in text if not unicodedata.combining(c)))


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def stable_key(source_id: str, row: dict[str, Any]) -> str:
    identity = {
        "source": source_id,
        "make": normalized(row.get("make")),
        "model": normalized(row.get("model")),
        "engine": normalized(row.get("engine")),
        "yearStart": row.get("yearStart"),
        "yearEnd": row.get("yearEnd"),
        "viscosity": normalized(row.get("viscosity")),
        "capacityL": row.get("capacityL"),
        "page": row.get("page"),
    }
    encoded = json.dumps(identity, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def recommendation(source_id: str, **row: Any) -> dict[str, Any]:
    key = stable_key(source_id, row)
    return {
        "id": f"oil-{key[:24]}",
        "key": key,
        "sourceId": source_id,
        "make": clean(row.get("make")),
        "model": clean(row.get("model")),
        "engine": clean(row.get("engine")),
        "yearStart": row.get("yearStart"),
        "yearEnd": row.get("yearEnd"),
        "viscosity": clean(row.get("viscosity")),
        "capacityL": row.get("capacityL"),
        "capacityContext": row.get("capacityContext") or "nao_informado_no_documento",
        "certification": clean(row.get("certification")),
        "product": clean(row.get("product")),
        "productCodes": row.get("productCodes") or [],
        "vehicleType": row.get("vehicleType") or "leve",
        "page": row.get("page"),
        "status": row.get("status") or "extraida_estruturada",
        "raw": row.get("raw"),
    }


def extract_json_dataset(source_id: str, filename: str, page: int = 1) -> list[dict[str, Any]]:
    rows = json.loads((DATA_DIR / filename).read_text(encoding="utf-8-sig"))
    result = []
    for item in rows:
        result.append(
            recommendation(
                source_id,
                make=item.get("marca"),
                model=item.get("modelo"),
                engine=item.get("motor"),
                yearStart=item.get("ano_inicio"),
                yearEnd=item.get("ano_fim"),
                viscosity=item.get("viscosidade"),
                capacityL=item.get("capacidade_litros"),
                certification=item.get("certificacao"),
                capacityContext=item.get("capacidade_contexto"),
                productCodes=item.get("codigos_produto") or [],
                vehicleType=item.get("tipo_veiculo") or "leve",
                page=page,
                status=item.get("status") or "extraida_estruturada",
                raw=item,
            )
        )
    return result


def parse_year(value: Any) -> int | None:
    match = re.search(r"(?:19|20)\d{2}", str(value or ""))
    return int(match.group(0)) if match else None


def parse_capacity(value: Any) -> float | None:
    match = re.search(r"\d+(?:[.,]\d+)?", str(value or "").replace(" ", ""))
    if not match:
        return None
    capacity = float(match.group(0).replace(",", "."))
    return capacity if 0.3 <= capacity <= 60 else None


def extract_havoline(source_id: str, path: Path) -> list[dict[str, Any]]:
    result = []
    last_model: dict[str, str] = {}
    with pdfplumber.open(path) as pdf:
        for page_number, brands in HAVOLINE_TABLES.items():
            tables = pdf.pages[page_number - 1].extract_tables()
            if len(tables) != len(brands):
                raise RuntimeError(
                    f"Havoline page {page_number}: expected {len(brands)} tables, got {len(tables)}"
                )
            for brand, table in zip(brands, tables):
                if not table:
                    continue
                header_index = next(
                    (index for index, row in enumerate(table) if row and clean(row[0]) == "MODELO"),
                    None,
                )
                if header_index is None:
                    continue
                for raw_row in table[header_index + 1 :]:
                    if not raw_row or len(raw_row) < 6:
                        continue
                    model = clean(raw_row[0]) or last_model.get(brand)
                    if not model:
                        continue
                    last_model[brand] = model
                    engine = clean(raw_row[1])
                    year_start = parse_year(raw_row[2])
                    year_end = parse_year(raw_row[3])
                    capacity = parse_capacity(raw_row[4])
                    if not engine or not year_start or not year_end or capacity is None:
                        continue
                    product_codes = [int(code) for code in re.findall(r"\d+", str(raw_row[5] or ""))]
                    product_info = HAVOLINE_PRODUCTS.get(product_codes[0]) if product_codes else None
                    result.append(
                        recommendation(
                            source_id,
                            make=brand,
                            model=model,
                            engine=engine,
                            yearStart=year_start,
                            yearEnd=year_end,
                            viscosity=product_info[1] if product_info else None,
                            capacityL=capacity,
                            certification=product_info[2] if product_info else None,
                            product=product_info[0] if product_info else None,
                            productCodes=product_codes,
                            vehicleType="leve",
                            page=page_number,
                            raw={"cells": raw_row},
                        )
                    )
    return result


def extract_dafra(source_id: str) -> list[dict[str, Any]]:
    return [
        recommendation(
            source_id,
            make="DAFRA",
            model=model,
            engine=engine,
            viscosity=viscosity,
            capacityL=capacity,
            product=product,
            vehicleType="moto",
            page=1,
            status="extraida_estruturada_revisada",
            raw={"review": "transcricao conferida visualmente; o documento nao informa faixa de anos"},
        )
        for model, engine, viscosity, capacity, product in DAFRA_ROWS
    ]


def extract_valvoline_json(source_id: str, path: Path) -> list[dict[str, Any]]:
    payload = json.loads(path.read_text(encoding="utf-8-sig"))
    result = []
    for brand in payload.get("marcas", []):
        make = clean(brand.get("marca"))
        for item in brand.get("veiculos", []):
            result.append(
                recommendation(
                    source_id,
                    make=make,
                    model=item.get("modelo"),
                    engine=item.get("tipo_motor"),
                    yearStart=item.get("ano_inicio"),
                    yearEnd=item.get("ano_fim"),
                    capacityL=item.get("capacidade_litros"),
                    capacityContext="com_filtro",
                    productCodes=item.get("lubrificantes_codigos") or [],
                    vehicleType="leve",
                    page=1,
                    status="extraida_estruturada_revisada",
                    raw={
                        "id_origem": item.get("id"),
                        "indicacao": item.get("lubrificantes_indicacao"),
                        "fonte_atualizada_em": payload.get("metadata", {}).get(
                            "atualizacao_informada_na_fonte"
                        ),
                    },
                )
            )
    return result


def main() -> None:
    manifest = json.loads(MANIFEST_FILE.read_text(encoding="utf-8"))
    imported_at = date.today().isoformat()
    sources = []
    records = []
    seen_keys = set()

    for document in manifest["documents"]:
        path = OIL_DIR / document["file"]
        if not path.exists():
            raise FileNotFoundError(path)
        file_hash = sha256_file(path)
        pages = len(PdfReader(path).pages) if path.suffix.lower() == ".pdf" else 1
        source = {
            "id": document["id"],
            "name": document["name"],
            "manufacturer": document.get("manufacturer"),
            "title": document["title"],
            "type": document["type"],
            "authority": document["authority"],
            "scope": document.get("scope"),
            "sourceUrl": document.get("sourceUrl"),
            "domain": document.get("domain"),
            "localFile": str(path.relative_to(ROOT)).replace("\\", "/"),
            "documentHash": file_hash,
            "version": document.get("version"),
            "publishedAt": document.get("publishedAt"),
            "retrievedAt": imported_at,
            "pages": pages,
            "extractionStatus": document["status"],
            "active": document.get("active", document.get("parser") != "duplicate"),
        }
        sources.append(source)

        parser = document["parser"]
        extracted: list[dict[str, Any]] = []
        if parser == "gt_json":
            extracted = extract_json_dataset(document["id"], "oleo_capacidade_gt.json")
        elif parser == "maxon_json":
            extracted = extract_json_dataset(document["id"], "oleo_maxon.json")
        elif parser == "havoline":
            extracted = extract_havoline(document["id"], path)
        elif parser == "dafra":
            extracted = extract_dafra(document["id"])
        elif parser == "valvoline_json":
            extracted = extract_valvoline_json(document["id"], path)
        elif parser == "valvoline_2025_json":
            extracted = extract_json_dataset(document["id"], "oleo_valvoline_2025.json")
        elif parser == "royal_json":
            extracted = extract_json_dataset(document["id"], "oleo_royal_linha_leve.json")
        elif parser == "gt_light_json":
            extracted = extract_json_dataset(document["id"], "oleo_gt_linha_leve.json")
        elif parser == "gt_heavy_json":
            extracted = extract_json_dataset(document["id"], "oleo_gt_pesados.json")

        for item in extracted:
            if not item["make"] or not item["model"] or item["key"] in seen_keys:
                continue
            seen_keys.add(item["key"])
            records.append(item)

    payload = {
        "version": 1,
        "generatedAt": imported_at,
        "sources": sources,
        "recommendations": records,
        "summary": {
            "documents": len(sources),
            "activeDocuments": sum(1 for source in sources if source["active"]),
            "recommendations": len(records),
            "pendingOcrDocuments": sum(
                1 for source in sources if source["extractionStatus"] == "ocr_pendente_revisao"
            ),
        },
    }
    write_json(OUTPUT_FILE, payload)
    print(json.dumps(payload["summary"], ensure_ascii=True))


if __name__ == "__main__":
    main()
