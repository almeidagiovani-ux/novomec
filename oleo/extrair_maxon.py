import pdfplumber, json, re, os, collections

PDF = "C:\\Users\\Yam\\OneDrive\\Desktop\\novomec\\oleo\\TABELA-LUBRIFICACAO-MAXON-OIL-DIGITAL-1.pdf"
OUT = "C:\\Users\\Yam\\OneDrive\\Desktop\\novomec\\data\\oleo_maxon.json"

with pdfplumber.open(PDF) as pdf:
    pg = pdf.pages[0]
    tables = pg.extract_tables()
    fulltext = pg.extract_text() or ""

# ---- parse product-code legend (#1..#23) ----
hdr = "1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23"
i = fulltext.find(hdr)
j = fulltext.find("MODELO", i)
legend_txt = fulltext[i:j]
parts = re.split(r"\sM\s", legend_txt)
products = [p.strip() for p in parts if p.strip() and "N OIL" in p]

def visc_of(p):
    chunk = p.split("N OIL")[0]
    nums = re.findall(r"\d+", chunk)
    if len(nums) == 3:
        return f"{nums[0]}W{nums[1]}0"
    if len(nums) == 2:
        return f"{nums[0]}W{nums[1]}"
    return None

def grade_of(p):
    m = re.search(r"N OIL\s+(.+?)(?:\n|$)", p)
    if not m:
        return None
    g = m.group(1).strip()
    g = g.replace("ULTR A", "ULTRA").replace("ULT RA", "ULTRA")
    return g

legend = {}
for idx, p in enumerate(products, start=1):
    legend[idx] = {"viscosidade": visc_of(p), "certificacao": grade_of(p)}

print("legend products:", len(products))
for k in sorted(legend):
    print(k, legend[k])

# ---- parse brand tables ----
def reverse_brand(code):
    return " ".join(code[::-1].strip().upper().split())

records = []
for t in tables:
    if not t or len(t) < 2:
        continue
    row0 = t[0]
    brand_code = str(row0[0] or "").strip()
    if not brand_code:
        continue
    marca = reverse_brand(brand_code)
    # header row is the one containing 'MODELO'
    hidx = next((k for k, r in enumerate(t) if r and str(r[1] or "").strip().upper() == "MODELO"), None)
    if hidx is None:
        continue
    data_rows = t[hidx + 1:]
    # zip multi-line cells
    modelo_lines, motor_lines, cap_lines, prod_lines = [], [], [], []
    current_modelo = None
    for r in data_rows:
        modelo = (r[1] or "").strip()
        motor = (r[2] or "").strip()
        cap = (r[3] or "").strip()
        prod = (r[4] or "").strip()
        # split multi-line
        ms = [x for x in modelo.split("\n") if x.strip()]
        mo = [x for x in motor.split("\n") if x.strip()]
        cs = [x for x in cap.split("\n") if x.strip()]
        ps = [x for x in prod.split("\n") if x.strip()]
        n = max(len(ms), len(mo), len(cs), len(ps), 1)
        for kk in range(n):
            mm = ms[kk] if kk < len(ms) else None
            if mm:
                current_modelo = mm
            modelo_lines.append(current_modelo)
            motor_lines.append(mo[kk] if kk < len(mo) else (motor_lines[-1] if motor_lines else None))
            cap_lines.append(cs[kk] if kk < len(cs) else (cap_lines[-1] if cap_lines else None))
            prod_lines.append(ps[kk] if kk < len(ps) else (prod_lines[-1] if prod_lines else None))
    for kk in range(len(modelo_lines)):
        modelo = modelo_lines[kk]
        if not modelo:
            continue
        cap_raw = cap_lines[kk] or ""
        mcap = re.search(r"(\d+)[,.](\d+)", cap_raw)
        if not mcap:
            continue
        capacidade = float(f"{mcap.group(1)}.{mcap.group(2)}")
        prod_raw = prod_lines[kk] or ""
        nums = [int(x) for x in re.findall(r"\d+", prod_raw)]
        visc = None
        cert = None
        if nums:
            code = nums[0]
            if code in legend:
                visc = legend[code]["viscosidade"]
                cert = legend[code]["certificacao"]
        records.append({
            "marca": marca,
            "modelo": modelo,
            "motor": (motor_lines[kk] or "").strip(),
            "ano_inicio": None,
            "ano_fim": None,
            "viscosidade": visc,
            "capacidade_litros": capacidade,
            "certificacao": cert,
            "tipo_veiculo": "leve",
            "fonte": "Maxon Oil tabela lubrificacao digital",
            "verificado": 1,
        })

print("maxon records (raw):", len(records))
# dedupe by (marca, modelo, motor)
seen = set()
uniq = []
for r in records:
    key = (r["marca"], r["modelo"], r["motor"])
    if key in seen:
        continue
    seen.add(key)
    uniq.append(r)
print("maxon records (uniq):", len(uniq))

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w", encoding="utf-8") as f:
    json.dump(uniq, f, ensure_ascii=False, indent=1)
print("wrote", OUT)
