'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const webpush = require('web-push');

const { criarNotificador } = require('../index');

function criarPushDeTeste() {
  const chaves = webpush.generateVAPIDKeys();
  return criarNotificador({ email: 'teste@push-flash.dev', chaves });
}

test('notificar sem inscrição nenhuma não dá erro', async () => {
  const push = criarPushDeTeste();
  const resultado = await push.notificar('ninguem', 'Título', 'Corpo');
  assert.equal(resultado.enviados, 0);
  assert.equal(resultado.removidos, 0);
});

test('notificar envia pra todos os aparelhos do usuário', async () => {
  const push = criarPushDeTeste();
  const original = webpush.sendNotification;
  const chamadas = [];
  webpush.sendNotification = async (inscricao, payload) => {
    chamadas.push({ inscricao, payload });
  };

  try {
    await push.inscrever('u1', { endpoint: 'celular', keys: { p256dh: 'a', auth: 'b' } });
    await push.inscrever('u1', { endpoint: 'computador', keys: { p256dh: 'c', auth: 'd' } });

    const resultado = await push.notificar('u1', 'Presença registrada', 'Fulano chegou às 07:12');

    assert.equal(resultado.enviados, 2);
    assert.equal(resultado.removidos, 0);
    assert.equal(chamadas.length, 2);

    const payload = JSON.parse(chamadas[0].payload);
    assert.equal(payload.title, 'Presença registrada');
    assert.equal(payload.body, 'Fulano chegou às 07:12');
  } finally {
    webpush.sendNotification = original;
  }
});

test('inscrição expirada (410) é apagada sozinha', async () => {
  const push = criarPushDeTeste();
  const original = webpush.sendNotification;
  webpush.sendNotification = async (inscricao) => {
    if (inscricao.endpoint === 'expirado') {
      const erro = new Error('gone');
      erro.statusCode = 410;
      throw erro;
    }
  };

  try {
    await push.inscrever('u1', { endpoint: 'expirado', keys: { p256dh: 'a', auth: 'b' } });
    await push.inscrever('u1', { endpoint: 'vivo', keys: { p256dh: 'c', auth: 'd' } });

    const resultado = await push.notificar('u1', 'Título', 'Corpo');

    assert.equal(resultado.enviados, 1);
    assert.equal(resultado.removidos, 1);

    const restantes = await push.notificar('u1', 'Título', 'Corpo');
    assert.equal(restantes.enviados, 1);
  } finally {
    webpush.sendNotification = original;
  }
});

test('erro de envio que não é 404/410 propaga como ErroPushFlash', async () => {
  const push = criarPushDeTeste();
  const original = webpush.sendNotification;
  webpush.sendNotification = async () => {
    const erro = new Error('servidor de push fora do ar');
    erro.statusCode = 500;
    throw erro;
  };

  try {
    await push.inscrever('u1', { endpoint: 'a', keys: { p256dh: 'a', auth: 'b' } });
    await assert.rejects(() => push.notificar('u1', 'Título', 'Corpo'));
  } finally {
    webpush.sendNotification = original;
  }
});

test('aliases em inglês funcionam igual aos nomes em português', async () => {
  const push = criarPushDeTeste();
  assert.equal(push.subscribe, push.inscrever);
  assert.equal(push.notify, push.notificar);
  assert.equal(push.routes, push.rotas);
});
