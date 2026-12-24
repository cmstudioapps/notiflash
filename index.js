'use strict';

const fs = require('fs');
const path = require('path');
const webpush = require('web-push');

const { carregarOuGerarChaves } = require('./lib/vapid');
const { ArmazenamentoMemoria } = require('./lib/armazenamento-memoria');
const { ArmazenamentoArquivo } = require('./lib/armazenamento-arquivo');
const { ErroPushFlash } = require('./lib/erros');

const BROWSER_JS = fs.readFileSync(path.join(__dirname, 'browser.js'), 'utf8');
const SW_JS = fs.readFileSync(path.join(__dirname, 'sw.js'), 'utf8');

function criarNotificador(opcoes = {}) {
  const { email, assunto, chaves, arquivoChaves, armazenamento } = opcoes;

  const contato = assunto || (email ? `mailto:${email}` : null);
  if (!contato) {
    throw new ErroPushFlash(
      "Faltou o contato. Passe { email: 'voce@dominio.com' } (ou { assunto: 'mailto:...' } / " +
        "{ assunto: 'https://...' }) ao chamar criarNotificador — o serviço de push exige um jeito de falar com quem envia."
    );
  }

  const chavesVapid = chaves || carregarOuGerarChaves(arquivoChaves);

  try {
    webpush.setVapidDetails(contato, chavesVapid.publicKey, chavesVapid.privateKey);
  } catch (erro) {
    throw new ErroPushFlash(`As chaves VAPID fornecidas são inválidas: ${erro.message}`, { causa: erro });
  }

  const armazenar = armazenamento || new ArmazenamentoMemoria();

  async function inscrever(usuarioId, inscricao) {
    if (!usuarioId) {
      throw new ErroPushFlash('inscrever(usuarioId, inscricao) precisa do id do usuário como primeiro argumento.');
    }
    if (!inscricao || typeof inscricao !== 'object' || !inscricao.endpoint) {
      throw new ErroPushFlash(
        'A inscrição recebida está inválida (sem "endpoint"). Confira se essa rota recebe exatamente ' +
          'o objeto que o navegador gerou em PushManager.subscribe() / PushFlash.ativar().'
      );
    }
    await armazenar.salvar(String(usuarioId), inscricao);
    return { ok: true };
  }

  async function notificar(usuarioId, titulo, corpo, opcoesNotificacao = {}) {
    if (!usuarioId) {
      throw new ErroPushFlash('notificar(usuarioId, titulo, corpo) precisa do id do usuário como primeiro argumento.');
    }
    if (!titulo) {
      throw new ErroPushFlash('notificar precisa de um título pra notificação.');
    }

    const inscricoes = await armazenar.listarPorUsuario(String(usuarioId));
    if (!inscricoes.length) {
      return { enviados: 0, removidos: 0, motivo: 'usuário sem inscrição ativa' };
    }

    const payload = JSON.stringify({
      ...opcoesNotificacao,
      title: titulo,
      body: corpo || '',
      url: opcoesNotificacao.url || opcoesNotificacao.link || '/',
    });

    let enviados = 0;
    let removidos = 0;
    const falhas = [];

    await Promise.all(
      inscricoes.map(async (inscricao) => {
        try {
          await webpush.sendNotification(inscricao, payload);
          enviados += 1;
        } catch (erro) {
          if (erro.statusCode === 404 || erro.statusCode === 410) {
            // Inscrição expirada ou revogada pelo navegador: não é erro nosso, só limpa.
            await armazenar.remover(String(usuarioId), inscricao.endpoint);
            removidos += 1;
          } else {
            falhas.push(erro);
          }
        }
      })
    );

    if (falhas.length) {
      throw new ErroPushFlash(
        `Falhou o envio pra ${falhas.length} de ${inscricoes.length} aparelho(s) de "${usuarioId}": ` +
          `${falhas.map((erro) => erro.message).join('; ')}`,
        { causa: falhas[0] }
      );
    }

    return { enviados, removidos };
  }

  function rotas() {
    return function pushFlashMiddleware(req, res, next) {
      const url = (req.url || '').split('?')[0];

      if (url === '/pushflash.js') {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.end(BROWSER_JS);
        return;
      }

      if (url === '/pushflash-sw.js') {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.end(SW_JS);
        return;
      }

      if (url === '/pushflash-chave') {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(chavesVapid.publicKey);
        return;
      }

      if (typeof next === 'function') next();
    };
  }

  return {
    inscrever,
    subscribe: inscrever,
    notificar,
    notify: notificar,
    rotas,
    routes: rotas,
    chavePublica: chavesVapid.publicKey,
    publicKey: chavesVapid.publicKey,
  };
}

module.exports = {
  criarNotificador,
  createNotifier: criarNotificador,
  ArmazenamentoMemoria,
  ArmazenamentoArquivo,
  ErroPushFlash,
};
