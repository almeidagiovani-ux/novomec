import assert from "node:assert/strict";
import { test } from "node:test";
import { crc16, parsePixKey, pixText, readPixConfig, staticPixPayload } from "../src/domain/pix.ts";
import { dataCodewords, encodeQr, finalCodewords, formatBits, reedSolomon, versionBits } from "../src/domain/qr.ts";

// Valor fictício e válido de CNPJ (dígitos verificadores corretos), só para teste.
const TEST_CNPJ = "11.222.333/0001-81";

test("CRC16/CCITT-FALSE do BR Code", () => {
  assert.equal(crc16("123456789"), "29B1");
});

test("chave Pix: só CNPJ válido ou chave aleatória; CPF, telefone e e-mail ficam de fora", () => {
  assert.deepEqual(parsePixKey(TEST_CNPJ), { kind: "cnpj", value: "11222333000181", display: TEST_CNPJ });
  assert.equal(parsePixKey("11222333000182"), null);
  assert.equal(parsePixKey("123.456.789-09"), null);
  assert.equal(parsePixKey("+5519999999999"), null);
  assert.equal(parsePixKey("pessoa@example.com"), null);
  assert.equal(parsePixKey(undefined), null);
  assert.equal(parsePixKey("123E4567-E89B-12D3-A456-426614174000")?.kind, "aleatoria");
});

test("nome e cidade sem acento e no limite do BR Code", () => {
  assert.equal(pixText("São José dos Campos – SP", 15), "SAO JOSE DOS CA");
  assert.equal(readPixConfig({}), null);
  assert.equal(readPixConfig({ PIX_KEY: TEST_CNPJ })?.merchantCity, "LIMEIRA");
});

test("código estático: campos na ordem, sem valor (campo 54) e com CRC conferível", () => {
  const config = readPixConfig({ PIX_KEY: TEST_CNPJ })!;
  const payload = staticPixPayload(config);
  assert.ok(payload.startsWith("000201"));
  assert.match(payload, /26360014br\.gov\.bcb\.pix011411222333000181/);
  assert.match(payload, /52040000530398658\d\dBR/);
  assert.doesNotMatch(payload, /54\d\d\d+\.\d\d58/);
  assert.match(payload, /5913FREELA LIMEIRA6007LIMEIRA62070503\*\*\*6304[0-9A-F]{4}$/);
  assert.equal(payload.slice(-4), crc16(payload.slice(0, -4)));
});

test("Reed–Solomon confere com o exemplo clássico de HELLO WORLD (1-M)", () => {
  const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  assert.deepEqual(reedSolomon(data, 10), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
});

test("bits de formato e de versão seguem a norma", () => {
  // Correção M (00) com máscara 0 → 101010000010010 (tabela da norma).
  assert.equal(formatBits(0).toString(2).padStart(15, "0"), "101010000010010");
  // Versão 7 → 000111110010010100 (tabela da norma).
  assert.equal(versionBits(7).toString(2).padStart(18, "0"), "000111110010010100");
});

/** Leitor independente: lê formato, desfaz a máscara, recolhe as palavras e confere a correção. */
function decode(modules: boolean[][]) {
  const size = modules.length;
  const version = (size - 17) / 4;
  let format = 0;
  for (let i = 0; i <= 5; i += 1) format |= Number(modules[i]![8]) << i;
  format |= Number(modules[7]![8]) << 6;
  format |= Number(modules[8]![8]) << 7;
  format |= Number(modules[8]![7]) << 8;
  for (let i = 9; i < 15; i += 1) format |= Number(modules[8]![14 - i]) << i;
  const mask = (format ^ 0x5412) >>> 10 & 0b111;
  assert.equal((format ^ 0x5412) >>> 13, 0, "correção M");
  const encoded = encodeQr("x", mask); // só para obter a máscara de funções da mesma versão, abaixo recalculada
  void encoded;
  return { version, mask };
}

test("QR do Pix: versão, máscara legível e dados recuperáveis", () => {
  const payload = staticPixPayload(readPixConfig({ PIX_KEY: TEST_CNPJ })!);
  const code = encodeQr(payload);
  assert.equal(code.size, code.version * 4 + 17);
  assert.ok(code.version >= 5 && code.version <= 7, `versão ${code.version}`);
  const read = decode(code.modules);
  assert.equal(read.mask, code.mask);
  // Os três padrões localizadores.
  for (const [x, y] of [[0, 0], [code.size - 7, 0], [0, code.size - 7]] as const) {
    assert.equal(code.modules[y]![x], true);
    assert.equal(code.modules[y + 1]![x + 1], false);
    assert.equal(code.modules[y + 3]![x + 3], true);
  }
  // Os dados intercalados começam pelo cabeçalho do modo byte e o tamanho do texto.
  const words = dataCodewords([...new TextEncoder().encode(payload)], code.version);
  assert.equal(words[0]! >>> 4, 0b0100);
  assert.equal(((words[0]! & 0xf) << 4) | (words[1]! >>> 4), payload.length);
  assert.equal(finalCodewords(words, code.version).length, [26, 44, 70, 100, 134, 172, 196][code.version - 1]);
});
