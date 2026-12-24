'use strict';

// Armazenamento padrão: guarda as inscrições em memória (Map).
// Some tudo quando o processo reinicia — serve pra testar ou pra apps
// descartáveis. Pra persistir de verdade, use ArmazenamentoArquivo ou
// passe { armazenamento } com uma implementação própria (mesma interface).
class ArmazenamentoMemoria {
  constructor() {
    this.porUsuario = new Map();
  }

  async salvar(usuarioId, inscricao) {
    const lista = this.porUsuario.get(usuarioId) || [];
    const semDuplicata = lista.filter((item) => item.endpoint !== inscricao.endpoint);
    semDuplicata.push(inscricao);
    this.porUsuario.set(usuarioId, semDuplicata);
  }

  async listarPorUsuario(usuarioId) {
    return this.porUsuario.get(usuarioId) || [];
  }

  async remover(usuarioId, endpoint) {
    const lista = this.porUsuario.get(usuarioId) || [];
    this.porUsuario.set(
      usuarioId,
      lista.filter((item) => item.endpoint !== endpoint)
    );
  }
}

module.exports = { ArmazenamentoMemoria };
