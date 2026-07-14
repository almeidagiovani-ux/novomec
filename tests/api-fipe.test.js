const test = require('node:test');
const assert = require('node:assert/strict');

const { _internals } = require('../src/api');

test('FIPE: seleciona somente a versao inequivoca pelos detalhes da placa', () => {
  const models = [
    { code: '1', name: 'Corsa Wind 1.0 MPF/MilleniumI/ EFI 2p' },
    { code: '2', name: 'Corsa Wind 1.0 MPF/MilleniumI/ EFI 4p' },
  ];

  const selected = _internals.selectModel(
    models,
    'CHEVROLET',
    'CORSA WIND',
    'Corsa Wind 1.0 MPF/MilleniumI/ EFI 4p',
  );
  assert.equal(selected.code, '2');
});

test('FIPE: bloqueia escolha arbitraria quando as versoes empatam', () => {
  const models = [
    { code: '1', name: 'Corsa Wind 1.0 EFI 2p' },
    { code: '2', name: 'Corsa Wind 1.0 EFI 4p' },
  ];

  assert.equal(_internals.selectModel(models, 'CHEVROLET', 'CORSA WIND', null), null);
});

test('FIPE: mapeia o campo codeFipe retornado pela API v2', () => {
  const result = _internals.mapFipeResponse({
    codeFipe: '004001-0',
    price: 'R$ 11.297,00',
  });

  assert.equal(result.codigo_fipe, '004001-0');
  assert.equal(result.valor_fipe, 'R$ 11.297,00');
});

test('APIBrasil: permanece desativada sem opt-in explicito', () => {
  const previous = process.env.ENABLE_APIBRASIL;
  delete process.env.ENABLE_APIBRASIL;
  assert.equal(_internals.isApiBrasilEnabled(), false);
  process.env.ENABLE_APIBRASIL = 'true';
  assert.equal(_internals.isApiBrasilEnabled(), true);

  if (previous === undefined) delete process.env.ENABLE_APIBRASIL;
  else process.env.ENABLE_APIBRASIL = previous;
});
