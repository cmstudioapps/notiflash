'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { carregarOuGerarChaves } = require('../lib/vapid');
const { ErroPushFlash } = require('../lib/erros');

function arquivoTemporario() {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'push-flash-')), 'vapid.json');
}

test('gera chaves novas quando o arquivo não existe', () => {
  const arquivo = arquivoTemporario();
  const chaves = carregarOuGerarChaves(arquivo);

  assert.ok(chaves.publicKey);
  assert.ok(chaves.privateKey);
  assert.ok(fs.existsSync(arquivo));
});

test('reaproveita as mesmas chaves em chamadas seguintes', () => {
  const arquivo = arquivoTemporario();
  const primeira = carregarOuGerarChaves(arquivo);
  const segunda = carregarOuGerarChaves(arquivo);

  assert.equal(segunda.publicKey, primeira.publicKey);
  assert.equal(segunda.privateKey, primeira.privateKey);
});

test('erro claro quando o arquivo de chaves está corrompido', () => {
  const arquivo = arquivoTemporario();
  fs.writeFileSync(arquivo, '{ isso não é json');

  assert.throws(() => carregarOuGerarChaves(arquivo), ErroPushFlash);
});

test('erro claro quando o arquivo de chaves está incompleto', () => {
  const arquivo = arquivoTemporario();
  fs.writeFileSync(arquivo, JSON.stringify({ publicKey: 'so-tem-essa' }));

  assert.throws(() => carregarOuGerarChaves(arquivo), ErroPushFlash);
});
