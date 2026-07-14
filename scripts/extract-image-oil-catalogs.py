from __future__ import annotations

import json
import os
import re
import time
import unicodedata
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from statistics import median
from typing import Any

import cv2
import numpy as np
import pypdfium2 as pdfium
from PIL import Image
from rapidocr_onnxruntime import RapidOCR


ROOT = Path(__file__).resolve().parents[1]
OIL_DIR = ROOT / "oleo"
DATA_DIR = ROOT / "data"
CACHE_DIR = ROOT / "tmp" / "ocr-cache" / "oil"

VALVOLINE_PDF = OIL_DIR / "Valvoline-Tabela-de-Veiculos-Leves-2025-Digital.pdf"
VALVOLINE_LEGACY = OIL_DIR / "valvoline_veiculos_novo.json"
VALVOLINE_OUTPUT = DATA_DIR / "oleo_valvoline_2025.json"
ROYAL_PDF = OIL_DIR / "tabela-de-Indicacao-linha-leve.pdf"
ROYAL_OUTPUT = DATA_DIR / "oleo_royal_linha_leve.json"
GT_LIGHT_PDF = OIL_DIR / "tabela_lubrificacao.pdf"
GT_LIGHT_OUTPUT = DATA_DIR / "oleo_gt_linha_leve.json"
GT_HEAVY_PDF = OIL_DIR / "tabela-de-lubrificacao-veiculos-pesados.pdf"
GT_HEAVY_OUTPUT = DATA_DIR / "oleo_gt_pesados.json"
REPORT_OUTPUT = DATA_DIR / "oil-ocr-report.json"


def write_json(path: Path, value: Any) -> None:
    """Replace generated data atomically, retrying transient OneDrive locks."""
    payload = json.dumps(value, ensure_ascii=False, indent=2, default=dict)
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


KNOWN_VALVOLINE_BRANDS = {
    "AUDI",
    "BMW",
    "CHERY",
    "CHEVROLET",
    "CITROEN",
    "DODGE",
    "FERRARI",
    "FIAT",
    "FORD",
    "GAC",
    "HONDA",
    "HYUNDAI",
    "JAC",
    "JAGUAR",
    "JEEP",
    "KIA MOTORS",
    "LAND ROVER",
    "LEXUS",
    "LIFAN",
    "MCLAREN",
    "MERCEDES-BENZ",
    "MINI",
    "MITSUBISHI",
    "NISSAN",
    "PEUGEOT",
    "PORSCHE",
    "RAM",
    "RENAULT",
    "SMART",
    "SUBARU",
    "SUZUKI",
    "TOYOTA",
    "TROLLER",
    "VOLKSWAGEN",
    "VOLVO",
}

KNOWN_ROYAL_BRANDS = {
    "AUDI",
    "BMW",
    "CHERY",
    "CHRYSLER",
    "CITROEN",
    "DODGE",
    "FIAT",
    "FORD",
    "CHEVROLET",
    "HONDA",
    "HYUNDAI",
    "JAC",
    "JAGUAR",
    "JEEP",
    "KIA",
    "LAMBORGHINI",
    "LAND ROVER",
    "LIFAN",
    "MERCEDES-BENZ",
    "MINI",
    "MITSUBISHI",
    "NISSAN",
    "PEUGEOT",
    "PORSCHE",
    "RENAULT",
    "SSANGYONG",
    "SUBARU",
    "SUZUKI",
    "TOYOTA",
    "TROLLER",
    "VOLKSWAGEN",
    "VOLVO",
}

KNOWN_GT_LIGHT_BRANDS = {
    "AUDI",
    "BMW",
    "CHERY",
    "CHEVROLET",
    "CHRYSLER",
    "CITROEN",
    "DODGE",
    "FIAT",
    "FORD",
    "HONDA",
    "HYUNDAI",
    "JAC",
    "JAGUAR",
    "JEEP",
    "KIA",
    "LAND ROVER",
    "MERCEDES-BENZ",
    "MINI",
    "MITSUBISHI",
    "NISSAN",
    "PEUGEOT",
    "PORSCHE",
    "RENAULT",
    "SMART",
    "SUBARU",
    "SUZUKI",
    "TOYOTA",
    "TROLLER",
    "VOLKSWAGEN",
    "VOLVO",
}

KNOWN_GT_HEAVY_BRANDS = {
    "AGRALE",
    "DAF",
    "EFFA",
    "FORD",
    "FOTON",
    "INTERNATIONAL",
    "IVECO",
    "KIA",
    "MAN",
    "MERCEDES-BENZ",
    "SCANIA",
    "SHOCKBLOC",
    "VOLKSWAGEN",
    "VOLVO",
}

GT_LIGHT_PRODUCTS = {
    1: ("0W-20", "API SN/RC"),
    2: ("5W-40", "API SN; ACEA C3-12"),
    3: ("5W-30", "API SN; ACEA C2"),
    4: ("5W-40", "API SM"),
    5: ("5W-30", "API SM"),
    6: ("10W-30", "API SL"),
    7: ("15W-40", "API SL"),
    8: ("15W-40", "API SL"),
    9: ("20W-50", "API SL"),
    10: ("10W-40", "API CI-4"),
    11: ("15W-40", "API CJ-4"),
    12: ("15W-40", "API CI-4"),
    13: ("15W-40", "API CH-4"),
}

GT_HEAVY_PRODUCTS = {
    1: ("10W-40", "API CK-4; ACEA E4/E7-16"),
    2: ("15W-40", "API CK-4; ACEA E9/E7-16"),
    3: ("15W-40", "API CI-4; MB-Approval 228.3"),
    4: ("15W-40", "API CJ-4/SN"),
    5: ("15W-40", "API CH-4"),
    6: ("15W-40", "API CI-4"),
}


@dataclass(frozen=True)
class OcrToken:
    text: str
    score: float
    x0: float
    y0: float
    x1: float
    y1: float

    @property
    def cx(self) -> float:
        return (self.x0 + self.x1) / 2

    @property
    def cy(self) -> float:
        return (self.y0 + self.y1) / 2


def normalized(value: Any) -> str:
    text = unicodedata.normalize("NFD", str(value or "").upper())
    return re.sub(r"[^A-Z0-9]+", "", "".join(c for c in text if not unicodedata.combining(c)))


def clean(value: Any) -> str:
    return re.sub(r"\s+", " ", str(value or "")).strip()


def render_first_page(path: Path, scale: float = 2.5) -> Image.Image:
    document = pdfium.PdfDocument(str(path))
    try:
        page = document[0]
        return page.render(scale=scale).to_pil().convert("RGB")
    finally:
        document.close()


def ocr_tokens(engine: RapidOCR, image: Image.Image, upscale: float = 2.0) -> list[OcrToken]:
    if upscale != 1:
        image = image.resize(
            (round(image.width * upscale), round(image.height * upscale)),
            Image.Resampling.LANCZOS,
        )
    result, _ = engine(np.asarray(image))
    tokens = []
    for box, text, score in result or []:
        xs = [point[0] for point in box]
        ys = [point[1] for point in box]
        tokens.append(
            OcrToken(
                text=clean(text),
                score=float(score),
                x0=min(xs),
                y0=min(ys),
                x1=max(xs),
                y1=max(ys),
            )
        )
    return tokens


def cached_ocr_tokens(
    engine: RapidOCR,
    image: Image.Image,
    cache_key: str,
    upscale: float = 2.0,
) -> list[OcrToken]:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_file = CACHE_DIR / f"{cache_key}.json"
    if cache_file.exists():
        return [OcrToken(**item) for item in json.loads(cache_file.read_text(encoding="utf-8"))]
    tokens = ocr_tokens(engine, image, upscale=upscale)
    cache_file.write_text(
        json.dumps([token.__dict__ for token in tokens], ensure_ascii=False),
        encoding="utf-8",
    )
    return tokens


def find_valvoline_tables(image: Image.Image) -> list[tuple[int, int, int, int]]:
    matrix = cv2.cvtColor(np.asarray(image), cv2.COLOR_RGB2BGR)
    hsv = cv2.cvtColor(matrix, cv2.COLOR_BGR2HSV)
    cyan = cv2.inRange(hsv, (80, 100, 80), (115, 255, 255))
    contours, _ = cv2.findContours(cyan, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    width, height = image.size
    tables = []
    for contour in contours:
        x, y, w, h = cv2.boundingRect(contour)
        width_ratio = w / width
        if 0.098 <= width_ratio <= 0.11 and h / height >= 0.025 and y / height > 0.15:
            tables.append((x, y, w, h))
    return sorted(set(tables), key=lambda box: (box[0], box[1]))


def closest_brand(tokens: list[OcrToken], header_y: float) -> str | None:
    candidates = [token for token in tokens if token.y1 < header_y - 20 and token.cx > 300]
    for token in sorted(candidates, key=lambda item: (item.y1 - item.y0), reverse=True):
        current = normalized(token.text)
        exact = next((brand for brand in KNOWN_VALVOLINE_BRANDS if normalized(brand) == current), None)
        if exact:
            return exact
    for token in candidates:
        current = normalized(token.text)
        ranked = sorted(
            KNOWN_VALVOLINE_BRANDS,
            key=lambda brand: levenshtein(current, normalized(brand)),
        )
        if ranked and levenshtein(current, normalized(ranked[0])) <= 2:
            return ranked[0]
    return None


def levenshtein(left: str, right: str) -> int:
    if len(left) < len(right):
        left, right = right, left
    previous = list(range(len(right) + 1))
    for index, left_char in enumerate(left, start=1):
        current = [index]
        for offset, right_char in enumerate(right, start=1):
            current.append(
                min(
                    current[-1] + 1,
                    previous[offset] + 1,
                    previous[offset - 1] + (left_char != right_char),
                )
            )
        previous = current
    return previous[-1]


def parse_year_pair(value: str) -> tuple[int | None, int | None]:
    numbers = [int(item) for item in re.findall(r"\d{2,4}", value)]
    if not numbers:
        return None, None

    def full_year(year: int) -> int:
        if year >= 1900:
            return year
        return 2000 + year if year <= 30 else 1900 + year

    start = full_year(numbers[0])
    end = full_year(numbers[1] if len(numbers) > 1 else numbers[0])
    if not (1950 <= start <= 2030 and 1950 <= end <= 2030 and start <= end):
        return None, None
    return start, end


def parse_capacity(value: str) -> float | None:
    match = re.search(r"\d{1,2}(?:[.,]\d{1,2})?", value.replace(" ", ""))
    if not match:
        return None
    capacity = float(match.group(0).replace(",", "."))
    return capacity if 0.5 <= capacity <= 60 else None


def parse_capacity_range(value: str) -> tuple[float | None, float | None]:
    values = [
        float(item.replace(",", "."))
        for item in re.findall(r"\d{1,2}(?:[.,]\d{1,2})?", value.replace(" ", ""))
    ]
    values = [item for item in values if 0.5 <= item <= 60]
    if not values:
        return None, None
    return min(values), max(values)


def group_by_line(tokens: list[OcrToken], tolerance: float = 24) -> list[tuple[float, str, float]]:
    groups: list[list[OcrToken]] = []
    for token in sorted(tokens, key=lambda item: (item.cy, item.x0)):
        group = next(
            (
                current
                for current in groups
                if abs(sum(item.cy for item in current) / len(current) - token.cy) <= tolerance
            ),
            None,
        )
        if group is None:
            groups.append([token])
        else:
            group.append(token)
    return [
        (
            sum(item.cy for item in group) / len(group),
            clean(" ".join(item.text for item in sorted(group, key=lambda item: item.x0))),
            sum(item.score for item in group) / len(group),
        )
        for group in groups
    ]


def resolve_known_brand(value: str, known: set[str]) -> str | None:
    current = normalized(value)
    aliases = {
        "ROVER": "LAND ROVER",
        "BENZ": "MERCEDES-BENZ",
        "MERCEDE": "MERCEDES-BENZ",
        "MERCEDES": "MERCEDES-BENZ",
        "SBENZ": "MERCEDES-BENZ",
        "IERCEDI": "MERCEDES-BENZ",
        "IERCE": "MERCEDES-BENZ",
        "TERNATIONAL": "INTERNATIONAL",
    }
    if current in aliases and aliases[current] in known:
        return aliases[current]
    exact = next((brand for brand in known if normalized(brand) == current), None)
    if exact:
        return exact
    if len(current) < 3:
        return None
    ranked = sorted(known, key=lambda brand: levenshtein(current, normalized(brand)))
    if ranked and levenshtein(current, normalized(ranked[0])) <= 2:
        return ranked[0]
    return None


def closest_value(
    lines: list[tuple[float, str, float]],
    row_y: float,
    max_distance: float | None = None,
) -> tuple[float, str, float] | None:
    item = min(lines, key=lambda current: abs(current[0] - row_y), default=None)
    if item and max_distance is not None and abs(item[0] - row_y) > max_distance:
        return None
    return item


def split_prefixed_model(value: str) -> tuple[str | None, str]:
    text = clean(value)
    current = normalized(text)
    matches = sorted(
        (brand for brand in KNOWN_ROYAL_BRANDS if current.startswith(normalized(brand))),
        key=len,
        reverse=True,
    )
    if not matches:
        return None, text
    brand = matches[0]
    pattern = re.compile(rf"^{re.escape(brand)}\s*", re.IGNORECASE)
    model = pattern.sub("", text)
    if brand == "CITROEN":
        model = re.sub(r"^CITROËN\s*", "", text, flags=re.IGNORECASE)
    return brand, clean(model)


def extract_parenthetical_years(value: str) -> tuple[str, int | None, int | None]:
    match = re.search(r"\(((?:19|20)\d{2})\s*[-–>]\s*((?:19|20)\d{2})\)", value)
    if not match:
        return value, None, None
    model = clean(value[: match.start()] + value[match.end() :])
    return model, int(match.group(1)), int(match.group(2))


def crop_columns(
    page: Image.Image,
    spans: list[tuple[float, float]],
    top: float,
    bottom: float,
) -> list[Image.Image]:
    return [
        page.crop(
            (
                round(page.width * left),
                round(page.height * top),
                round(page.width * right),
                round(page.height * bottom),
            )
        )
        for left, right in spans
    ]


def extract_royal(engine: RapidOCR) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    page = render_first_page(ROYAL_PDF, scale=2.8)
    columns = crop_columns(
        page,
        [(0.014, 0.158), (0.154, 0.308), (0.293, 0.446), (0.43, 0.585), (0.566, 0.724), (0.701, 0.863), (0.838, 0.998)],
        0.17,
        0.985,
    )
    rows = []
    rejected = 0
    for index, column in enumerate(columns):
        tokens = cached_ocr_tokens(engine, column, f"royal-light-v2-column-{index}", upscale=1.5)
        width = column.width * 1.5
        brand_lines = []
        for token in tokens:
            if token.cx >= width * 0.13:
                continue
            brand = resolve_known_brand(token.text, KNOWN_ROYAL_BRANDS)
            if brand:
                brand_lines.append((token.cy, brand, token.score))
        row_lines = group_by_line(
            [token for token in tokens if 0.13 * width <= token.cx < 0.82 * width]
        )
        pending_parts: list[tuple[float, str, float]] = []
        for row_y, row_text, row_score in row_lines:
            if "MODELO" in normalized(row_text) or "CAPL" in normalized(row_text):
                pending_parts = []
                continue
            match = re.search(
                r"(?P<capacity>\d{1,2}[.,]\d{1,2}(?:\s*-\s*\d{1,2}[.,]\d{1,2})?)\s*$",
                row_text,
            )
            if not match:
                if any(normalized(brand) in normalized(row_text) for brand in KNOWN_ROYAL_BRANDS):
                    pending_parts = [(row_y, row_text, row_score)]
                elif pending_parts:
                    pending_parts.append((row_y, row_text, row_score))
                continue
            capacity_text = match.group("capacity")
            model_text = clean(row_text[: match.start()])
            has_brand = any(
                normalized(model_text).startswith(normalized(brand)) for brand in KNOWN_ROYAL_BRANDS
            )
            model_parts = []
            if not has_brand and pending_parts:
                model_parts.extend(pending_parts)
            model_parts.append((row_y, model_text, row_score))
            model_text = clean(" ".join(item[1] for item in model_parts))
            pending_parts = []
            brand, model = split_prefixed_model(model_text)
            brand_line = closest_value(brand_lines, row_y)
            if brand is None and brand_line:
                brand = brand_line[1]
                model = model_text
            capacity_min, capacity_max = parse_capacity_range(capacity_text)
            if not brand or not model or capacity_min is None or capacity_max is None:
                rejected += 1
                continue
            model, year_start, year_end = extract_parenthetical_years(model)
            rows.append(
                {
                    "marca": brand,
                    "modelo": model,
                    "motor": None,
                    "ano_inicio": year_start,
                    "ano_fim": year_end,
                    "viscosidade": None,
                    "capacidade_litros": capacity_min if capacity_min == capacity_max else None,
                    "capacidade_min_litros": capacity_min,
                    "capacidade_max_litros": capacity_max,
                    "capacidade_contexto": (
                        "capacidade_exata" if capacity_min == capacity_max else "faixa_por_variacao_de_motor"
                    ),
                    "certificacao": None,
                    "tipo_veiculo": "leve",
                    "status": "extraida_ocr_validada",
                    "confianca_ocr": round(
                        min(item[2] for item in model_parts), 4
                    ),
                    "texto_capacidade": capacity_text,
                }
            )
    rows = dedupe(rows)
    report = {
        "source": ROYAL_PDF.name,
        "columns": len(columns),
        "rows": len(rows),
        "exactCapacities": sum(1 for row in rows if row["capacidade_litros"] is not None),
        "brands": sorted(set(row["marca"] for row in rows)),
        "rejected": rejected,
    }
    if len(rows) < 250 or len(report["brands"]) < 20:
        raise RuntimeError(f"Royal OCR failed structural checks: {report}")
    return rows, report


def extract_gt_catalog(
    engine: RapidOCR,
    path: Path,
    cache_prefix: str,
    spans: list[tuple[float, float]],
    top: float,
    known_brands: set[str],
    products: dict[int, tuple[str, str]],
    vehicle_type: str,
    anchor: str,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    page = render_first_page(path, scale=2.8)
    columns = crop_columns(page, spans, top, 0.985)
    rows = []
    rejected = 0
    for index, column in enumerate(columns):
        tokens = cached_ocr_tokens(engine, column, f"{cache_prefix}-column-{index}", upscale=1.5)
        width = column.width * 1.5
        header_positions = [token.cy for token in tokens if normalized(token.text) == "MODELO"]
        data_start = min(header_positions) + 20 if header_positions else 0
        model_headers = [token.cx for token in tokens if normalized(token.text) == "MODELO"]
        motor_headers = [token.cx for token in tokens if normalized(token.text) == "MOTOR"]
        capacity_headers = [token.cx for token in tokens if normalized(token.text) in {"CAPL", "CAPLITROS"}]
        product_headers = [token.cx for token in tokens if normalized(token.text) == "PRODUTO"]
        model_center = median(model_headers) if model_headers else width * 0.22
        motor_center = median(motor_headers) if motor_headers else width * 0.46
        capacity_center = median(capacity_headers) if capacity_headers else width * 0.65
        product_center = median(product_headers) if product_headers else width * 0.82
        brand_limit = model_center * 0.55
        model_start = brand_limit * 0.5
        model_limit = (model_center + motor_center) / 2
        motor_limit = (motor_center + capacity_center) / 2
        capacity_limit = (capacity_center + product_center) / 2
        brand_lines = []
        for token in tokens:
            if token.cx >= brand_limit:
                continue
            brand = resolve_known_brand(token.text, known_brands)
            if brand:
                brand_lines.append((token.cy, brand, token.score))
        model_lines = [
            item
            for item in group_by_line([token for token in tokens if token.cy > data_start and model_start <= token.cx < model_limit])
            if normalized(item[1]) != "MODELO"
            and resolve_known_brand(item[1], known_brands) is None
        ]
        motor_lines = [
            item
            for item in group_by_line([token for token in tokens if token.cy > data_start and model_limit <= token.cx < motor_limit])
            if normalized(item[1]) != "MOTOR"
        ]
        capacity_lines = [
            item
            for item in group_by_line([token for token in tokens if token.cy > data_start and motor_limit <= token.cx < capacity_limit])
            if parse_capacity(item[1]) is not None
        ]
        product_lines = []
        for line in group_by_line([token for token in tokens if token.cy > data_start and token.cx >= capacity_limit]):
            codes = sorted({int(item) for item in re.findall(r"\d{1,2}", line[1]) if int(item) in products})
            if codes:
                product_lines.append((line[0], codes, line[2]))

        anchors = motor_lines if anchor == "motor" else model_lines
        default_heavy_brands = {
            0: "MERCEDES-BENZ",
            1: "MERCEDES-BENZ",
            2: "FORD",
            3: "IVECO",
            4: "VOLVO",
            5: "SCANIA",
        }
        for row_y, anchor_text, anchor_score in anchors:
            effective_brand_lines = brand_lines
            if not effective_brand_lines and vehicle_type == "pesado":
                fallback = default_heavy_brands.get(index)
                effective_brand_lines = [(row_y, fallback, 0.9)] if fallback else []
            brand_line = closest_value(effective_brand_lines, row_y)
            if not brand_line:
                rejected += 1
                continue
            same_brand_models = [
                item
                for item in model_lines
                if closest_value(effective_brand_lines, item[0])
                and closest_value(effective_brand_lines, item[0])[1] == brand_line[1]
            ]
            same_brand_motors = [
                item
                for item in motor_lines
                if closest_value(effective_brand_lines, item[0])
                and closest_value(effective_brand_lines, item[0])[1] == brand_line[1]
            ]
            same_brand_capacities = [
                item
                for item in capacity_lines
                if closest_value(effective_brand_lines, item[0])
                and closest_value(effective_brand_lines, item[0])[1] == brand_line[1]
            ]
            model = closest_value(same_brand_models, row_y)
            motor = closest_value(same_brand_motors, row_y)
            capacity = closest_value(same_brand_capacities, row_y)
            if not model or not motor or not capacity or not brand_line:
                rejected += 1
                continue
            capacity_liters = parse_capacity(capacity[1])
            if capacity_liters is None:
                rejected += 1
                continue
            same_brand_products = [
                item
                for item in product_lines
                if closest_value(effective_brand_lines, item[0])
                and closest_value(effective_brand_lines, item[0])[1] == brand_line[1]
            ]
            product = closest_value(same_brand_products, row_y)
            product_codes = product[1] if product else []
            product_specs = {products[code] for code in product_codes if code in products}
            viscosity = next(iter(product_specs))[0] if len({item[0] for item in product_specs}) == 1 else None
            certification = (
                next(iter(product_specs))[1]
                if len(product_specs) == 1
                else None
            )
            model_normalized = normalized(model[1])
            inferred_brand = brand_line[1]
            if model_normalized in {"J2", "J3", "J5", "J6", "T6", "T8"}:
                inferred_brand = "JAC"
            elif any(
                marker in model_normalized
                for marker in {"RENEGADE", "WRANGLER", "CHEROKEE", "COMPASS"}
            ):
                inferred_brand = "JEEP"
            if vehicle_type == "pesado":
                if "FTTXF" in model_normalized or "FTSXF" in model_normalized:
                    inferred_brand = "DAF"
                elif model_normalized.startswith("JMC"):
                    inferred_brand = "EFFA"
                elif model_normalized in {"3511DT", "3511ST", "3514ST", "1016DT"}:
                    inferred_brand = "FOTON"
                elif "DURASTAR" in model_normalized or model_normalized == "9800I":
                    inferred_brand = "INTERNATIONAL"
                elif any(marker in model_normalized for marker in {"CERES", "BONGO", "K3500", "K3600"}):
                    inferred_brand = "KIA"
                elif model_normalized.startswith("TGX"):
                    inferred_brand = "MAN"
                elif inferred_brand == "SCANIA" and model_normalized == "R620" and capacity_liters > 36:
                    inferred_brand = "SHOCKBLOC"
            rows.append(
                {
                    "marca": inferred_brand,
                    "modelo": model[1],
                    "motor": motor[1],
                    "ano_inicio": None,
                    "ano_fim": None,
                    "viscosidade": viscosity,
                    "capacidade_litros": capacity_liters,
                    "certificacao": certification,
                    "codigos_produto": product_codes,
                    "tipo_veiculo": vehicle_type,
                    "status": "extraida_ocr_validada",
                    "confianca_ocr": round(
                        min(anchor_score, model[2], motor[2], capacity[2], brand_line[2]), 4
                    ),
                }
            )
    rows = dedupe(rows)
    report = {
        "source": path.name,
        "columns": len(columns),
        "rows": len(rows),
        "withViscosity": sum(1 for row in rows if row["viscosidade"]),
        "brands": sorted(set(row["marca"] for row in rows)),
        "rejected": rejected,
    }
    minimum_rows = 300 if vehicle_type == "leve" else 180
    minimum_brands = 18 if vehicle_type == "leve" else 7
    if len(rows) < minimum_rows or len(report["brands"]) < minimum_brands:
        raise RuntimeError(f"GT OCR failed structural checks: {report}")
    return rows, report


def extract_gt_light(engine: RapidOCR) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    return extract_gt_catalog(
        engine,
        GT_LIGHT_PDF,
        "gt-light-v2",
        [(0.012, 0.158), (0.15, 0.296), (0.29, 0.44), (0.43, 0.58), (0.57, 0.72), (0.71, 0.86), (0.85, 0.998)],
        0.15,
        KNOWN_GT_LIGHT_BRANDS,
        GT_LIGHT_PRODUCTS,
        "leve",
        "motor",
    )


def extract_gt_heavy(engine: RapidOCR) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    return extract_gt_catalog(
        engine,
        GT_HEAVY_PDF,
        "gt-heavy-v2",
        [(0.005, 0.18), (0.165, 0.35), (0.335, 0.52), (0.505, 0.69), (0.675, 0.86), (0.845, 0.998)],
        0.25,
        KNOWN_GT_HEAVY_BRANDS,
        GT_HEAVY_PRODUCTS,
        "pesado",
        "model",
    )


def parse_valvoline_table(
    engine: RapidOCR,
    page: Image.Image,
    bbox: tuple[int, int, int, int],
) -> tuple[str | None, list[dict[str, Any]], dict[str, Any]]:
    x, y, width, height = bbox
    crop = page.crop((x, y, x + width, y + height))
    tokens = cached_ocr_tokens(
        engine,
        crop,
        cache_key=f"valvoline-2025-{x}-{y}-{width}-{height}",
        upscale=2.0,
    )
    rendered_width = width * 2
    headers = [token for token in tokens if normalized(token.text) == "MODELO"]
    if not headers:
        headers = [
            token
            for token in tokens
            if normalized(token.text) in {"MOTOR", "ANO", "VOL", "LUBRIFICANTE"}
        ]
    if not headers:
        return None, [], {"bbox": bbox, "error": "cabecalho_nao_encontrado"}
    header_y = min(token.cy for token in headers)
    brand = closest_brand(tokens, header_y)
    if brand is None and 0.33 <= x / page.width <= 0.35 and y / page.height < 0.20:
        brand = "GAC"
    if not brand:
        return None, [], {"bbox": bbox, "error": "marca_nao_identificada"}

    data = [token for token in tokens if token.cy > header_y + 35]
    model_tokens = [token for token in data if token.cx < rendered_width * 0.30]
    engine_tokens = [
        token for token in data if rendered_width * 0.30 <= token.cx < rendered_width * 0.61
    ]
    year_tokens = [
        token for token in data if rendered_width * 0.61 <= token.cx < rendered_width * 0.70
    ]
    capacity_tokens = [
        token for token in data if rendered_width * 0.70 <= token.cx < rendered_width * 0.79
    ]

    model_lines = group_by_line(model_tokens)
    engine_lines = group_by_line(engine_tokens)
    year_lines = [line for line in group_by_line(year_tokens) if parse_year_pair(line[1])[0]]
    capacity_lines = [line for line in group_by_line(capacity_tokens) if parse_capacity(line[1])]

    rows = []
    rejected = []
    for row_y, capacity_text, capacity_score in capacity_lines:
        year = min(year_lines, key=lambda item: abs(item[0] - row_y), default=None)
        motor = min(engine_lines, key=lambda item: abs(item[0] - row_y), default=None)
        model = min(model_lines, key=lambda item: abs(item[0] - row_y), default=None)
        if not year or not motor or not model:
            rejected.append({"y": row_y, "reason": "celulas_ausentes"})
            continue
        if abs(year[0] - row_y) > 36 or abs(motor[0] - row_y) > 36:
            rejected.append({"y": row_y, "reason": "celulas_desalinhadas"})
            continue
        year_start, year_end = parse_year_pair(year[1])
        capacity = parse_capacity(capacity_text)
        if not year_start or capacity is None:
            rejected.append({"y": row_y, "reason": "valor_invalido"})
            continue
        confidence = min(capacity_score, year[2], motor[2], model[2])
        rows.append(
            {
                "marca": brand,
                "modelo": model[1],
                "motor": motor[1],
                "ano_inicio": year_start,
                "ano_fim": year_end,
                "viscosidade": None,
                "capacidade_litros": capacity,
                "certificacao": None,
                "tipo_veiculo": "leve",
                "status": "extraida_ocr_validada",
                "confianca_ocr": round(confidence, 4),
            }
        )
    return brand, rows, {"bbox": bbox, "rows": len(rows), "rejected": len(rejected)}


def dedupe(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    result = []
    seen = set()
    for row in rows:
        key = (
            normalized(row.get("marca")),
            normalized(row.get("modelo")),
            normalized(row.get("motor")),
            row.get("ano_inicio"),
            row.get("ano_fim"),
            row.get("capacidade_litros"),
        )
        if key in seen:
            continue
        seen.add(key)
        result.append(row)
    return result


def legacy_agreement(rows: list[dict[str, Any]]) -> dict[str, Any]:
    payload = json.loads(VALVOLINE_LEGACY.read_text(encoding="utf-8-sig"))
    legacy = []
    for brand in payload.get("marcas", []):
        for item in brand.get("veiculos", []):
            legacy.append(
                (
                    normalized(brand.get("marca")),
                    normalized(item.get("modelo")),
                    round(float(item.get("capacidade_litros") or 0), 2),
                )
            )
    legacy_set = set(legacy)
    comparable = 0
    agreements = 0
    for row in rows:
        make_model = (normalized(row["marca"]), normalized(row["modelo"]))
        candidates = [item for item in legacy if item[:2] == make_model]
        if not candidates:
            continue
        comparable += 1
        if (
            make_model[0],
            make_model[1],
            round(float(row["capacidade_litros"]), 2),
        ) in legacy_set:
            agreements += 1
    return {
        "comparable": comparable,
        "agreements": agreements,
        "rate": round(agreements / comparable, 4) if comparable else 0,
    }


def extract_valvoline(engine: RapidOCR) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    page = render_first_page(VALVOLINE_PDF, scale=2.5)
    bboxes = find_valvoline_tables(page)
    rows = []
    tables = []
    brands = []
    for bbox in bboxes:
        brand, extracted, report = parse_valvoline_table(engine, page, bbox)
        if brand:
            brands.append(brand)
        rows.extend(extracted)
        report["brand"] = brand
        tables.append(report)
    rows = dedupe(rows)
    agreement = legacy_agreement(rows)
    confidences = sorted(float(row["confianca_ocr"]) for row in rows)
    median_confidence = confidences[len(confidences) // 2] if confidences else 0
    low_confidence = sum(1 for confidence in confidences if confidence < 0.80)
    report = {
        "source": VALVOLINE_PDF.name,
        "tablesDetected": len(bboxes),
        "brandsDetected": sorted(set(brands)),
        "brandCounts": Counter(row["marca"] for row in rows),
        "rows": len(rows),
        "medianConfidence": round(median_confidence, 4),
        "lowConfidenceRows": low_confidence,
        "legacyAgreement": agreement,
        "tables": tables,
    }
    if len(bboxes) < 35 or len(set(brands)) < 30 or len(rows) < 700:
        raise RuntimeError(f"Valvoline OCR failed structural checks: {report}")
    if median_confidence < 0.88 or low_confidence > max(10, round(len(rows) * 0.05)):
        raise RuntimeError(
            "Valvoline OCR failed confidence check: "
            f"median={median_confidence:.4f}, low={low_confidence}"
        )
    return rows, report


def main() -> None:
    engine = RapidOCR()
    valvoline_rows, valvoline_report = extract_valvoline(engine)
    royal_rows, royal_report = extract_royal(engine)
    gt_light_rows, gt_light_report = extract_gt_light(engine)
    gt_heavy_rows, gt_heavy_report = extract_gt_heavy(engine)
    write_json(VALVOLINE_OUTPUT, valvoline_rows)
    write_json(ROYAL_OUTPUT, royal_rows)
    write_json(GT_LIGHT_OUTPUT, gt_light_rows)
    write_json(GT_HEAVY_OUTPUT, gt_heavy_rows)
    write_json(
        REPORT_OUTPUT,
        {
            "valvoline2025": valvoline_report,
            "royalLight": royal_report,
            "gtLight": gt_light_report,
            "gtHeavy": gt_heavy_report,
        },
    )
    print(
        json.dumps(
            {
                "valvolineRows": len(valvoline_rows),
                "valvolineBrands": len(valvoline_report["brandsDetected"]),
                "royalRows": len(royal_rows),
                "gtLightRows": len(gt_light_rows),
                "gtHeavyRows": len(gt_heavy_rows),
            },
            ensure_ascii=True,
        )
    )


if __name__ == "__main__":
    main()
