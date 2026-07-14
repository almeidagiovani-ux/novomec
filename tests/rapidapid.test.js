const test = require('node:test');
const assert = require('node:assert/strict');

const { _internals } = require('../src/rapidapid');

test('RapidAPI: nao escolhe o primeiro modelo quando o nome nao existe', () => {
  const models = [
    { id: 1, name: 'Alero (1999 - 2004)' },
    { id: 2, name: 'Aveo (2005 - 2011)' },
  ];
  assert.equal(_internals.selectModel(models, 'CORSA WIND', 1999), null);
});

test('RapidAPI: exige ano e cilindrada compativeis na versao', () => {
  const types = [
    { id: 1, name: '1.8 16V (1998 - 2002)' },
    { id: 2, name: '1.0 8V (1998 - 2002)' },
  ];
  assert.equal(_internals.selectType(types, 1999, '1.0 EFI').id, 2);
  assert.equal(_internals.selectType(types, 2008, '1.0 EFI'), null);
});

test('RapidAPI: interpreta faixa de ano aberta sem produzir NaN', () => {
  assert.deepEqual(_internals.parseYearRange('Modelo (2018 - )'), { start: 2018, end: 9999 });
});
