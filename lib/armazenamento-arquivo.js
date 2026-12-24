'use strict';

const fs = require('fs');
const path = require('path');

// Armazenamento em arquivo JSON. Simples e sobrevive a reinícios — bom pra
// projetos pequenos. Pra algo maior (ex.: banco de dados próprio), implemente
// a mesma interface (salvar/listarPorUsuario/remover) e passe em { armazenamento }.
// As operações são enfileiradas pra não ler/escrever o arquivo em cima de si mesmo
// quando duas chamadas acontecem ao mesmo tempo.
class ArmazenamentoArquivo {
  constructor(caminho) {
    this.caminho = caminho || path.join(process.cwd(), '.push-flash-inscricoes.json');
    this.fila = Promise.resolve();
  }

  _ler() {
    if (!fs.existsSync(this.caminho)) return {};
    try {
      return JSON.parse(fs.readFileSync(this.caminho, 'utf8'));
    } catch {
      return {};
    }
  }

  _escrever(dados) {
    fs.mkdirSync(path.dirname(this.caminho), { recursive: true });
    fs.writeFileSync(this.caminho, JSON.stringify(dados, null, 2));
  }

  _enfileirar(tarefa) {
    this.fila = this.fila.then(tarefa, tarefa);
    return this.fila;
  }

  salvar(usuarioId, inscricao) {
    return this._enfileirar(() => {
      const dados = this._ler();
      const lista = (dados[usuarioId] || []).filter((item) => item.endpoint !== inscricao.endpoint);
      lista.push(inscricao);
      dados[usuarioId] = lista;
      this._escrever(dados);
    });
  }

  listarPorUsuario(usuarioId) {
    return this._enfileirar(() => {
      const dados = this._ler();
      return dados[usuarioId] || [];
    });
  }

  remover(usuarioId, endpoint) {
    return this._enfileirar(() => {
      const dados = this._ler();
      dados[usuarioId] = (dados[usuarioId] || []).filter((item) => item.endpoint !== endpoint);
      this._escrever(dados);
    });
  }
}

module.exports = { ArmazenamentoArquivo };
