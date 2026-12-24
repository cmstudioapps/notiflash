'use strict';

class ErroPushFlash extends Error {
  constructor(mensagem, opcoes = {}) {
    super(mensagem);
    this.name = 'ErroPushFlash';
    if (opcoes.causa) this.cause = opcoes.causa;
  }
}

module.exports = { ErroPushFlash };
