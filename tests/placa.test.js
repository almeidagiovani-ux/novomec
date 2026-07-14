const test = require('node:test');
const assert = require('node:assert');
const { validarPlaca, normalizarPlaca, formatarPlaca } = require('../src/placa');

test('placa: formato antigo ABC1234 e valido', () => {
  assert.strictEqual(validarPlaca('ABC1234').valido, true);
  assert.strictEqual(validarPlaca('ABC1234').formato, 'antiga');
});

test('placa: formato Mercosul ABC1D23 e valido', () => {
  const r = validarPlaca('ABC1D23');
  assert.strictEqual(r.valido, true);
  assert.strictEqual(r.formato, 'mercosul');
});

test('placa: rejeita tamanho incorreto (apos normalizar)', () => {
  assert.strictEqual(validarPlaca('ABC123').valido, false);
});

test('placa: rejeita formato invalido de 7 caracteres', () => {
  // 2 letras + 5 numeros nao casa nenhum dos dois formatos
  assert.strictEqual(validarPlaca('AB12345').valido, false);
});

test('placa: rejeita formato invalido (letra onde deveria ser numero)', () => {
  // ABC1D2D tem letra na 6a posicao (deveria ser numero)
  assert.strictEqual(validarPlaca('ABC1D2D').valido, false);
});

test('placa: normaliza maiusculas e remove caracteres', () => {
  assert.strictEqual(normalizarPlaca('abc-1234'), 'ABC1234');
  assert.strictEqual(normalizarPlaca('abc1d23'), 'ABC1D23');
});

test('placa: formata para exibicao', () => {
  assert.strictEqual(formatarPlaca('ABC1234'), 'ABC 1234');
  assert.strictEqual(formatarPlaca('ABC1D23'), 'ABC 1D23');
});
