// Pix de apoio estático (RENOVACAO_REV2 §6.5, R11): código "copia e cola" no padrão BR Code (EMV MPM),
// sem valor, sem integração e sem confirmação automática. A chave vem da configuração do servidor.

/** CRC16/CCITT-FALSE (polinômio 0x1021, início 0xFFFF), exigido pelo BR Code no campo 63. */
export function crc16(text: string) {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i += 1) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function field(id: string, value: string) {
  if (value.length > 99) throw new Error(`Campo ${id} longo demais.`);
  return `${id}${String(value.length).padStart(2, "0")}${value}`;
}

/** Texto em maiúsculas, sem acentos e só com caracteres seguros, para nome e cidade do recebedor. */
export function pixText(value: string, max: number) {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9 .-]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

function validCnpj(digits: string) {
  if (!/^\d{14}$/.test(digits) || /^(\d)\1{13}$/.test(digits)) return false;
  const check = (length: number) => {
    const weights = length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = weights.reduce((total, weight, index) => total + weight * Number(digits[index]), 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return check(12) === Number(digits[12]) && check(13) === Number(digits[13]);
}

export type PixKey = { kind: "cnpj"; value: string; display: string } | { kind: "aleatoria"; value: string; display: string };

/**
 * Aceita só chave aleatória (EVP) ou CNPJ, nunca CPF, telefone ou e-mail pessoal (R11).
 * Retorna null para qualquer outra coisa, e a página de apoio fica indisponível.
 */
export function parsePixKey(raw: string | undefined): PixKey | null {
  const value = raw?.trim() ?? "";
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    return { kind: "aleatoria", value: value.toLowerCase(), display: value.toLowerCase() };
  }
  const digits = value.replace(/[.\-/\s]/g, "");
  if (validCnpj(digits)) {
    return { kind: "cnpj", value: digits, display: `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}` };
  }
  return null;
}

export type PixConfig = { key: PixKey; merchantName: string; merchantCity: string };

export function readPixConfig(env: Record<string, string | undefined>): PixConfig | null {
  const key = parsePixKey(env.PIX_KEY);
  if (!key) return null;
  const merchantName = pixText(env.PIX_MERCHANT_NAME || "Freela Limeira", 25);
  const merchantCity = pixText(env.PIX_MERCHANT_CITY || "Limeira", 15);
  if (!merchantName || !merchantCity) return null;
  return { key, merchantName, merchantCity };
}

/** Código BR Code estático, sem valor: quem apoia digita o valor no app do banco. */
export function staticPixPayload(config: PixConfig) {
  const account = field("00", "br.gov.bcb.pix") + field("01", config.key.value);
  const body = field("00", "01") + field("26", account) + field("52", "0000") + field("53", "986") + field("58", "BR")
    + field("59", config.merchantName) + field("60", config.merchantCity) + field("62", field("05", "***")) + "6304";
  return body + crc16(body);
}
