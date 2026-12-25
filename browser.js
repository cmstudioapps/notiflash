'use strict';

/* Notiflash — lado navegador.
   Uso sem bundler: <script src="/notiflash.js"></script>, depois Notiflash.ativar('/inscrever').
   Uso com bundler ou Node puro (ESM): import { ativar } from 'notiflash/browser'.
   Uso com CommonJS: const { ativar } = require('notiflash/browser'). */

function urlBase64ParaUint8Array(base64) {
  const preenchimento = '='.repeat((4 - (base64.length % 4)) % 4);
  const base64Seguro = (base64 + preenchimento).replace(/-/g, '+').replace(/_/g, '/');
  const bruto = atob(base64Seguro);
  const saida = new Uint8Array(bruto.length);
  for (let i = 0; i < bruto.length; i++) saida[i] = bruto.charCodeAt(i);
  return saida;
}

// Chame isso dentro do clique de um botão (ex.: "Ativar notificações"),
// nunca ao carregar a página — pedir permissão sem gesto do usuário faz
// o navegador bloquear o pedido de vez.
async function ativar(urlInscrever, opcoes = {}) {
  if (!('serviceWorker' in navigator) || typeof window === 'undefined' || !('PushManager' in window)) {
    throw new Error('Esse navegador não suporta notificações push.');
  }

  const permissao = await Notification.requestPermission();
  if (permissao !== 'granted') {
    throw new Error('Permissão de notificação negada. O usuário precisa aceitar na caixa do navegador.');
  }

  const urlServiceWorker = opcoes.serviceWorker || '/notiflash-sw.js';
  const urlChave = opcoes.urlChave || '/notiflash-chave';

  const registro = await navigator.serviceWorker.register(urlServiceWorker);
  await navigator.serviceWorker.ready;

  let inscricao = await registro.pushManager.getSubscription();
  if (!inscricao) {
    const respostaChave = await fetch(urlChave);
    if (!respostaChave.ok) {
      throw new Error(
        `Não consegui buscar a chave pública VAPID em "${urlChave}" (status ${respostaChave.status}). ` +
          'Confira se o servidor tem app.use(push.rotas()) configurado.'
      );
    }
    const chavePublica = (await respostaChave.text()).trim();

    inscricao = await registro.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ParaUint8Array(chavePublica),
    });
  }

  const resposta = await fetch(urlInscrever, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(inscricao),
  });

  if (!resposta.ok) {
    throw new Error(`O servidor recusou a inscrição em "${urlInscrever}" (status ${resposta.status}).`);
  }

  return inscricao;
}

// 'sem-suporte' | 'negada' | 'nao-ativada' | 'ativada'
async function status() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return 'sem-suporte';
  if (typeof Notification === 'undefined') return 'sem-suporte';
  if (Notification.permission === 'denied') return 'negada';

  const registro = await navigator.serviceWorker.getRegistration();
  if (!registro) return 'nao-ativada';

  const inscricao = await registro.pushManager.getSubscription();
  return inscricao ? 'ativada' : 'nao-ativada';
}

if (typeof module === 'object' && typeof module.exports === 'object') {
  // Atribuições estáticas (não "module.exports = algumaVariavel") pra que o
  // Node consiga enxergar os exports nomeados também em ESM puro
  // (import { ativar } from 'notiflash/browser'), sem depender de bundler.
  module.exports.ativar = ativar;
  module.exports.enable = ativar;
  module.exports.status = status;
}

if (typeof window !== 'undefined') {
  window.Notiflash = { ativar, enable: ativar, status };
} else if (typeof self !== 'undefined') {
  self.Notiflash = { ativar, enable: ativar, status };
}
