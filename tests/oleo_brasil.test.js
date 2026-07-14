const test = require('node:test');
const assert = require('node:assert');
const oleobrasil = require('../src/oleobrasil');

// Golden dataset: base nacional BR (AI) — sempre verificado=false (conferir manual OEM).
test('oleo_brasil: Fiat Argo 2023 1.0 Firefly -> 5W-30 / 3.5L', () => {
  const r = oleobrasil.consultarOleoBrasil('fiat', 'argo', 2023, '1.0 firefly');
  assert.ok(r);
  assert.strictEqual(r.viscosidade, '5W-30');
  assert.strictEqual(r.capacidade_litros, 3.5);
  assert.strictEqual(r.certificacao, 'Fiat 9.55535-S1');
  assert.strictEqual(r.verificado, false);
});

test('oleo_brasil: Chevrolet Onix 2023 1.0 -> 0W-20 / 4.0L', () => {
  const r = oleobrasil.consultarOleoBrasil('chevrolet', 'onix', 2023, '1.0 flex');
  assert.ok(r);
  assert.strictEqual(r.viscosidade, '0W-20');
  assert.strictEqual(r.capacidade_litros, 4.0);
});

test('oleo_brasil: Toyota Corolla 2023 2.0 -> 0W-20 / 4.0L', () => {
  const r = oleobrasil.consultarOleoBrasil('toyota', 'corolla', 2023, '2.0 flex');
  assert.ok(r);
  assert.strictEqual(r.viscosidade, '0W-20');
  assert.strictEqual(r.capacidade_litros, 4.0);
});

test('oleo_brasil: veiculo ausente -> null', () => {
  assert.strictEqual(oleobrasil.consultarOleoBrasil('marcaquerida', 'modelox', 2023, ''), null);
});
