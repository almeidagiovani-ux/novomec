import pdfplumber, json, re

gt = r"C:\Users\Yam\OneDrive\Desktop\novomec\oleo\tabela-de-aplicacao-gt-oil-marco-2024.pdf"

BRANDS = {"AUDI","CHEVROLET","FORD","KIA MOTORS","MERCEDES-BENZ","PORSCHE","TOYOTA"}
BRAND_NORM = {"KIA MOTORS":"KIA","MERCEDES-BENZ":"MERCEDES"}

def parse_ano(s):
    s = (s or "").strip()
    m = re.match(r"(\d{2})\s*[-–]\s*(\d{2})", s)
    if m:
        return 2000+int(m.group(1)), 2000+int(m.group(2))
    m = re.match(r"(\d{2})", s)
    if m:
        return 2000+int(m.group(1)), 2000+int(m.group(1))
    return None, None

def parse_cap(s):
    s = (s or "").strip().replace(",", ".")
    try:
        return float(s)
    except:
        return None

def colmap(header_row):
    # header_row example 5-col: ['MODELO','TIPO','ANO','(L)','LUBRIFICANTE']
    # 9-col (PORSCHE): ['',None,'TIPO',None,'ANO',None,'(L)',None,'LUBRIFICANTE']
    idx = {}
    for i,c in enumerate(header_row):
        if c is None: continue
        cu = c.strip().upper()
        if cu == "MODELO": idx["modelo"]=i
        elif cu == "TIPO": idx["tipo"]=i
        elif cu == "ANO": idx["ano"]=i
        elif cu == "(L)": idx["cap"]=i
        elif "LUB" in cu: idx["lub"]=i
    return idx

rows = []
with pdfplumber.open(gt) as pdf:
    tables = pdf.pages[0].extract_tables()
    for t in tables:
        if not t: continue
        brand = (t[0][0] or "").strip().upper() if t[0] and t[0][0] else ""
        if brand not in BRANDS:
            continue
        marca = BRAND_NORM.get(brand, brand)
        # find header row
        hidx = None
        for ri,r in enumerate(t):
            if r and any(c and "MODELO" in str(c).upper() for c in r):
                hidx = ri; break
        if hidx is None: continue
        cm = colmap(t[hidx])
        if "modelo" not in cm or "cap" not in cm: continue
        for r in t[hidx+1:]:
            if not r: continue
            modelo = (r[cm["modelo"]] or "").strip()
            if not modelo or modelo.upper()=="MODELO": continue
            def splitcell(i):
                v = r[i] if i is not None and i < len(r) else None
                if v is None: return [""]
                return [x.strip() for x in str(v).split("\n")]
            tipos = splitcell(cm.get("tipo"))
            anos  = splitcell(cm.get("ano"))
            caps  = splitcell(cm.get("cap"))
            n = max(len(tipos),len(anos),len(caps))
            for k in range(n):
                tipo = tipos[k] if k < len(tipos) else (tipos[-1] if tipos else "")
                ano  = anos[k]  if k < len(anos)  else (anos[-1] if anos else "")
                cap  = caps[k]  if k < len(caps)  else (caps[-1] if caps else "")
                ai, af = parse_ano(ano)
                c = parse_cap(cap)
                if c is None: continue
                rows.append({
                    "marca": marca,
                    "modelo": modelo.strip(),
                    "motor": tipo,
                    "ano_inicio": ai,
                    "ano_fim": af,
                    "capacidade_litros": c,
                    "fonte": "GT Oil tabela aplicacao mar/2024",
                    "verificado": True,
                })

print("total rows:", len(rows))
from collections import Counter
print("por marca:", dict(Counter(r["marca"] for r in rows)))
# sample
for r in rows[:5]:
    print(r)

with open(r"C:\Users\Yam\OneDrive\Desktop\novomec\oleo\gt_oil_capacidades.json","w",encoding="utf-8") as f:
    json.dump(rows, f, ensure_ascii=False, indent=1)
print("saved gt_oil_capacidades.json")
