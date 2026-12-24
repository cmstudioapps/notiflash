'use strict';

class ErroNotiflash extends Error {
  constructor(mensagem, opcoes = {}) {
    super(mensagem);
    this.name = 'ErroNotiflash';
    if (opcoes.causa) this.cause = opcoes.causa;
  }
}

module.exports = { ErroNotiflash };
