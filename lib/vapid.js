'use strict';

const fs = require('fs');
const path = require('path');
const webpush = require('web-push');
const { ErroPushFlash } = require('./erros');

const ARQUIVO_PADRAO = path.join(process.cwd(), '.push-flash-vapid.json');

// As chaves VAPID identificam o servidor pro serviço de push do navegador.
// Se a chave trocar, toda inscrição feita com a chave antiga para de funcionar —
// por isso persistimos em arquivo por padrão, em vez de gerar uma nova a cada boot.
function carregarOuGerarChaves(caminho) {
  const arquivo = caminho || ARQUIVO_PADRAO;

  if (fs.existsSync(arquivo)) {
    let conteudo;
    try {
      conteudo = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
    } catch (erro) {
      throw new ErroPushFlash(
        `O arquivo de chaves VAPID em "${arquivo}" existe mas não é um JSON válido (${erro.message}). ` +
          'Apague o arquivo pra gerar chaves novas (isso derruba todas as inscrições existentes) ou corrija o conteúdo.'
      );
    }
    if (!conteudo.publicKey || !conteudo.privateKey) {
      throw new ErroPushFlash(
        `O arquivo de chaves VAPID em "${arquivo}" está incompleto (faltou publicKey ou privateKey). ` +
          'Apague o arquivo pra gerar chaves novas (isso derruba todas as inscrições existentes) ou corrija o conteúdo.'
      );
    }
    return conteudo;
  }

  const chaves = webpush.generateVAPIDKeys();
  try {
    fs.mkdirSync(path.dirname(arquivo), { recursive: true });
    fs.writeFileSync(arquivo, JSON.stringify(chaves, null, 2), { mode: 0o600 });
  } catch (erro) {
    throw new ErroPushFlash(
      `Gerei as chaves VAPID mas não consegui salvar em "${arquivo}": ${erro.message}. ` +
        'Sem salvar, as chaves mudam a cada reinício e derrubam todas as inscrições feitas antes. ' +
        'Passe { arquivoChaves: "<caminho gravável>" } ou { chaves: { publicKey, privateKey } } com suas próprias chaves.'
    );
  }

  return chaves;
}

module.exports = { carregarOuGerarChaves, ARQUIVO_PADRAO };
