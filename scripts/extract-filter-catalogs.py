from __future__ import annotations

import hashlib
import itertools
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
from datetime import date
from pathlib import Path
from typing import Any

import pdfplumber
from pypdf import PdfReader


ROOT = Path(__file__).resolve().parents[1]
PDF_DIR = ROOT / "filtro"
MANIFEST_PATH = PDF_DIR / "catalog-manifest.json"
OUTPUT_PATH = ROOT / "data" / "filter-catalog.import.json"


def sha256_bytes(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def stable_id(prefix: str, *parts: object) -> str:
    raw = "|".join(str(part) for part in parts)
    return f"{prefix}-{hashlib.sha256(raw.encode('utf-8')).hexdigest()[:24]}"


def normalized_text(value: str | None) -> str:
    text = unicodedata.normalize("NFD", value or "")
    text = "".join(char for char in text if unicodedata.category(char) != "Mn")
    return re.sub(r"\s+", " ", text.upper()).strip()


def normalize_code(value: str | None) -> str | None:
    if not value:
        return None
    compact = re.sub(r"\s+", "", value.upper().replace("\n", " ")).strip("-–—;,")
    if not compact or compact == "-" or len(compact) > 32:
        return None
    if not re.search(r"\d", compact):
        return None
    return compact


def find_pdftoppm() -> Path | None:
    runtime_candidate = (
        Path(sys.executable).resolve().parent.parent
        / "native"
        / "poppler"
        / "Library"
        / "bin"
        / "pdftoppm.exe"
    )
    if runtime_candidate.exists():
        return runtime_candidate
    located = shutil.which("pdftoppm")
    return Path(located) if located else None


def create_ocr_engine() -> Any | None:
    try:
        from rapidocr_onnxruntime import RapidOCR

        return RapidOCR()
    except Exception:
        return None


def ocr_page(path: Path, page_number: int, engine: Any, pdftoppm: Path) -> tuple[str, float | None]:
    with tempfile.TemporaryDirectory(prefix="novomec-filter-ocr-") as temp_dir:
        output_prefix = Path(temp_dir) / "page"
        subprocess.run(
            [
                str(pdftoppm),
                "-f",
                str(page_number),
                "-singlefile",
                "-jpeg",
                "-r",
                "150",
                str(path),
                str(output_prefix),
            ],
            check=True,
            capture_output=True,
        )
        image_path = output_prefix.with_suffix(".jpg")
        result, _ = engine(str(image_path))
        if not result:
            return "", None
        lines = [str(item[1]).strip() for item in result if len(item) >= 3 and str(item[1]).strip()]
        scores = [float(item[2]) for item in result if len(item) >= 3]
        quality = sum(scores) / len(scores) if scores else None
        return "\n".join(lines), quality


def detect_wega_category(text: str) -> str | None:
    normalized = normalized_text(text)
    if "FILTROS DE CABINE" in normalized:
        return "ar_cabine"
    if "FILTROS DE AR" in normalized and "CABINE" not in normalized:
        return "ar_motor"
    if "FILTROS DE OLEO" in normalized or "FILTROS LUBRIFICANTES" in normalized:
        return "oleo"
    if "FILTROS DE COMBUSTIVEL" in normalized:
        return "combustivel"
    return None


def vehicle_brand(application: str) -> str | None:
    first = normalized_text(application).split(" ", 1)[0]
    aliases = {
        "GM": "CHEVROLET",
        "VW": "VOLKSWAGEN",
        "MERCEDES": "MERCEDES-BENZ",
    }
    if first in aliases:
        return aliases[first]
    if first in {
        "AUDI",
        "BMW",
        "CHERY",
        "CHRYSLER",
        "CITROEN",
        "FIAT",
        "FORD",
        "HONDA",
        "HYUNDAI",
        "JAC",
        "JEEP",
        "KIA",
        "LAND",
        "MITSUBISHI",
        "NISSAN",
        "PEUGEOT",
        "RENAULT",
        "SUBARU",
        "SUZUKI",
        "TOYOTA",
        "VOLVO",
    }:
        return first
    return None


def add_correspondences(
    target: list[dict[str, Any]],
    seen: set[str],
    source_id: str,
    page: int,
    category: str,
    entries: list[tuple[str, str]],
    method: str,
) -> None:
    unique_entries = list(dict.fromkeys(entries))
    for (brand_a, code_a), (brand_b, code_b) in itertools.combinations(unique_entries, 2):
        if brand_a == brand_b and code_a == code_b:
            continue
        item_id = stable_id("filter-xref", source_id, page, brand_a, code_a, brand_b, code_b)
        if item_id in seen:
            continue
        seen.add(item_id)
        target.append(
            {
                "id": item_id,
                "sourceId": source_id,
                "page": page,
                "category": category,
                "sourceBrand": brand_a,
                "sourceCode": code_a,
                "targetBrand": brand_b,
                "targetCode": code_b,
                "method": method,
                "confidence": "alta",
            }
        )


def parse_wega_light(
    source_id: str,
    path: Path,
    applications: list[dict[str, Any]],
    correspondences: list[dict[str, Any]],
    application_seen: set[str],
    correspondence_seen: set[str],
) -> None:
    brands = ["WEGA", "FRAM", "MANN-FILTER", "TECFIL", "OEM"]
    with pdfplumber.open(path) as pdf:
        for page_number, page in enumerate(pdf.pages, 1):
            page_text = page.extract_text() or ""
            if "APLICA" not in normalized_text(page_text):
                continue
            for table in page.extract_tables():
                for row in table:
                    cells = [cell for cell in row if cell is not None]
                    if len(cells) < 6:
                        continue
                    raw_codes = cells[:5]
                    application = re.sub(r"\s+", " ", cells[5] or "").strip()
                    if len(application) < 8 or normalized_text(raw_codes[0]).startswith("WEGA"):
                        continue
                    # Some rows cross a PDF page boundary and move the first OEM digit
                    # into the Tecfil cell (for example "ARL 8832 9" + "3183041").
                    tecfil_match = re.match(r"^(.*\d)\s+(\d)$", raw_codes[3] or "")
                    if tecfil_match and re.fullmatch(r"\d+", re.sub(r"\s+", "", raw_codes[4] or "")):
                        raw_codes[3] = tecfil_match.group(1)
                        raw_codes[4] = tecfil_match.group(2) + (raw_codes[4] or "")
                    entries: list[tuple[str, str]] = []
                    for brand, cell in zip(brands, raw_codes):
                        code = normalize_code(cell)
                        if code:
                            entries.append((brand, code))
                    if not entries:
                        continue
                    first_code = entries[0][1]
                    category = (
                        "ar_cabine"
                        if first_code.startswith("AKX")
                        else "ar_motor"
                        if first_code.startswith(("FAP", "WR", "JFA"))
                        else "oleo"
                        if first_code.startswith(("WO", "JFO"))
                        else "combustivel"
                        if first_code.startswith(("FCI", "FCD"))
                        else detect_wega_category(page_text)
                    )
                    if category is None:
                        continue
                    add_correspondences(
                        correspondences,
                        correspondence_seen,
                        source_id,
                        page_number,
                        category,
                        entries,
                        "tabela_texto_nativo",
                    )
                    oem = next((code for brand, code in entries if brand == "OEM"), None)
                    for brand, code in entries:
                        if brand == "OEM":
                            continue
                        item_id = stable_id(
                            "filter-application",
                            source_id,
                            page_number,
                            category,
                            brand,
                            code,
                            application,
                        )
                        if item_id in application_seen:
                            continue
                        application_seen.add(item_id)
                        applications.append(
                            {
                                "id": item_id,
                                "sourceId": source_id,
                                "page": page_number,
                                "category": category,
                                "filterBrand": brand,
                                "filterCode": code,
                                "vehicleBrand": vehicle_brand(application),
                                "application": application,
                                "engine": None,
                                "yearStart": None,
                                "yearEnd": None,
                                "oemCode": oem,
                                "method": "tabela_texto_nativo",
                                "confidence": "alta",
                            }
                        )


def parse_cross_table(
    source_id: str,
    path: Path,
    page_categories: dict[int, str],
    correspondences: list[dict[str, Any]],
    correspondence_seen: set[str],
) -> None:
    with pdfplumber.open(path) as pdf:
        for page_number, category in page_categories.items():
            page = pdf.pages[page_number - 1]
            for table in page.extract_tables():
                if len(table) < 2:
                    continue
                headers = table[0]
                for row in table[1:]:
                    entries: list[tuple[str, str]] = []
                    for header, cell in zip(headers, row):
                        code = normalize_code(cell)
                        if not code:
                            continue
                        brand_text = normalized_text(header)
                        if "TECFIL" in brand_text:
                            brand = "TECFIL"
                        elif "FRAM" in brand_text:
                            brand = "FRAM"
                        elif "MAHLE" in brand_text:
                            brand = "MAHLE"
                        elif "WEGA" in brand_text:
                            brand = "WEGA"
                        elif "VOX" in brand_text:
                            brand = "VOX"
                        elif "MANN" in brand_text or brand_text in {"NOVO", "N-FILTER"}:
                            brand = "MANN-FILTER"
                        else:
                            continue
                        entries.append((brand, code))
                    add_correspondences(
                        correspondences,
                        correspondence_seen,
                        source_id,
                        page_number,
                        category,
                        entries,
                        "tabela_texto_nativo",
                    )


def main() -> None:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    previous: dict[str, Any] = {}
    if OUTPUT_PATH.exists():
        try:
            previous = json.loads(OUTPUT_PATH.read_text(encoding="utf-8"))
        except Exception:
            previous = {}
    previous_sources = {item["id"]: item for item in previous.get("sources", [])}
    previous_pages = {
        (item["sourceId"], item["page"]): item for item in previous.get("pages", [])
    }
    pdftoppm = find_pdftoppm()
    ocr_engine: Any | None = None
    sources: list[dict[str, Any]] = []
    pages: list[dict[str, Any]] = []
    applications: list[dict[str, Any]] = []
    correspondences: list[dict[str, Any]] = []
    application_seen: set[str] = set()
    correspondence_seen: set[str] = set()

    for item in manifest["sources"]:
        path = PDF_DIR / item["filename"]
        if not path.exists():
            raise FileNotFoundError(path)
        document_hash = sha256_bytes(path)
        can_reuse_pages = previous_sources.get(item["id"], {}).get("documentHash") == document_hash
        reader = PdfReader(path)
        native_pages = 0
        ocr_pages = 0
        pending_pages = 0
        for page_number, page in enumerate(reader.pages, 1):
            cached_page = previous_pages.get((item["id"], page_number)) if can_reuse_pages else None
            if cached_page and cached_page.get("method") in {"texto_nativo", "ocr"}:
                text = cached_page.get("text") or ""
                method = cached_page["method"]
                quality = cached_page.get("quality")
            else:
                text = (page.extract_text() or "").strip()
                method = "texto_nativo"
                quality = min(1.0, len(text) / 500) if text else 0.0
                if len(text) < 40:
                    if ocr_engine is None:
                        ocr_engine = create_ocr_engine()
                    if ocr_engine is not None and pdftoppm is not None:
                        try:
                            ocr_text, ocr_quality = ocr_page(path, page_number, ocr_engine, pdftoppm)
                            if len(ocr_text) > len(text):
                                text = ocr_text
                                quality = ocr_quality
                                method = "ocr"
                        except Exception:
                            method = "ocr_pendente"
                    else:
                        method = "ocr_pendente"
            if method == "texto_nativo":
                native_pages += 1
            elif method == "ocr":
                ocr_pages += 1
            else:
                pending_pages += 1
            pages.append(
                {
                    "id": f"{item['id']}:p{page_number}",
                    "sourceId": item["id"],
                    "page": page_number,
                    "text": text or None,
                    "method": method,
                    "quality": quality,
                    "textHash": hashlib.sha256(text.encode("utf-8")).hexdigest() if text else None,
                }
            )

        status = "extraida" if pending_pages == 0 else "parcial_ocr_pendente"
        sources.append(
            {
                "id": item["id"],
                "manufacturer": item.get("manufacturer"),
                "title": item["title"],
                "type": item["type"],
                "localFile": str(path.relative_to(ROOT)).replace("\\", "/"),
                "documentHash": document_hash,
                "totalPages": len(reader.pages),
                "nativeTextPages": native_pages,
                "ocrPages": ocr_pages,
                "status": status,
                "importedAt": date.today().isoformat(),
                "active": 1,
            }
        )

        parser = item.get("parser")
        if parser == "wega_light":
            parse_wega_light(
                item["id"],
                path,
                applications,
                correspondences,
                application_seen,
                correspondence_seen,
            )
        elif parser == "mann_oil_cross":
            parse_cross_table(
                item["id"], path, {1: "oleo"}, correspondences, correspondence_seen
            )
        elif parser == "mann_air_fuel_cross":
            parse_cross_table(
                item["id"],
                path,
                {1: "combustivel", 2: "ar_motor"},
                correspondences,
                correspondence_seen,
            )

    output = {
        "version": 1,
        "generatedAt": date.today().isoformat(),
        "sources": sources,
        "pages": pages,
        "applications": applications,
        "crossReferences": correspondences,
        "summary": {
            "sources": len(sources),
            "pages": len(pages),
            "ocrPages": sum(source["ocrPages"] for source in sources),
            "applications": len(applications),
            "crossReferences": len(correspondences),
        },
    }
    OUTPUT_PATH.write_text(json.dumps(output, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(output["summary"], ensure_ascii=False))


if __name__ == "__main__":
    main()
