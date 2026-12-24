'use strict';

// Acompanha entrega/clique de cada notificação disparada por notificar().
// Fica em memória de propósito: é um recurso opcional de observação, não de
// persistência de dados — some se o servidor reiniciar, e tudo bem.
class RegistroNotificacoes {
  constructor() {
    this.notificacoes = new Map();
  }

  criar(id, enviados) {
    this.notificacoes.set(id, {
      enviados,
      entregues: new Set(),
      clicados: new Set(),
      criadoEm: Date.now(),
    });
  }

  marcarEntregue(id, endpoint) {
    const registro = this.notificacoes.get(id);
    if (!registro) return;
    registro.entregues.add(endpoint);
  }

  marcarClique(id, endpoint) {
    const registro = this.notificacoes.get(id);
    if (!registro) return;
    registro.clicados.add(endpoint);
    registro.entregues.add(endpoint); // quem clicou, necessariamente recebeu
  }

  status(id) {
    const registro = this.notificacoes.get(id);
    if (!registro) return null;
    return {
      enviados: registro.enviados,
      entregues: registro.entregues.size,
      clicados: registro.clicados.size,
    };
  }
}

module.exports = { RegistroNotificacoes };
