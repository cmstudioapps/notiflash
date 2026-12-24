'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { ArmazenamentoMemoria } = require('../lib/armazenamento-memoria');
const { ArmazenamentoArquivo } = require('../lib/armazenamento-arquivo');

function arquivoTemporario() {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'push-flash-')), 'inscricoes.json');
}

for (const [nome, criar] of [
  ['ArmazenamentoMemoria', () => new ArmazenamentoMemoria()],
  ['ArmazenamentoArquivo', () => new ArmazenamentoArquivo(arquivoTemporario())],
]) {
  test(`${nome}: salva e lista inscrições de um usuário`, async () => {
    const armazenamento = criar();
    await armazenamento.salvar('u1', { endpoint: 'a' });

    const lista = await armazenamento.listarPorUsuario('u1');
    assert.equal(lista.length, 1);
    assert.equal(lista[0].endpoint, 'a');
  });

  test(`${nome}: um usuário pode ter várias inscrições (vários aparelhos)`, async () => {
    const armazenamento = criar();
    await armazenamento.salvar('u1', { endpoint: 'celular' });
    await armazenamento.salvar('u1', { endpoint: 'computador' });

    const lista = await armazenamento.listarPorUsuario('u1');
    assert.equal(lista.length, 2);
  });

  test(`${nome}: salvar duas vezes o mesmo endpoint não duplica`, async () => {
    const armazenamento = criar();
    await armazenamento.salvar('u1', { endpoint: 'a', keys: { p256dh: '1' } });
    await armazenamento.salvar('u1', { endpoint: 'a', keys: { p256dh: '2' } });

    const lista = await armazenamento.listarPorUsuario('u1');
    assert.equal(lista.length, 1);
    assert.equal(lista[0].keys.p256dh, '2');
  });

  test(`${nome}: remover tira só o endpoint pedido`, async () => {
    const armazenamento = criar();
    await armazenamento.salvar('u1', { endpoint: 'a' });
    await armazenamento.salvar('u1', { endpoint: 'b' });

    await armazenamento.remover('u1', 'a');

    const lista = await armazenamento.listarPorUsuario('u1');
    assert.equal(lista.length, 1);
    assert.equal(lista[0].endpoint, 'b');
  });

  test(`${nome}: usuário sem inscrição retorna lista vazia`, async () => {
    const armazenamento = criar();
    const lista = await armazenamento.listarPorUsuario('ninguem');
    assert.deepEqual(lista, []);
  });
}
