# pushFlash — ideia e prompt de início

> Documento de ideia criado em 2026-12-24 a partir de conversa do Caio com o Muse.
> Objetivo: o Claude iniciar a biblioteca a partir daqui, sem reinventar as decisões já tomadas.
>
> **Atualização de 2026-12-24:** o npm recusou publicar como `push-flash` por
> similaridade de nome com o pacote já existente `pushflash` (erro 403,
> "Package name too similar"). O projeto foi publicado como **`notiflash`**.
> Esse documento fica como registro histórico da ideia original; o nome real
> do pacote e tudo mais está no [README.md](README.md).

## O que é

**pushFlash** é uma biblioteca de notificações push para a web (Web Push) com uma
abstração absurda de simples: quem usa só chama função, nos dois lados.

- Nome no npm: **`push-flash`** (verificado livre em 2026-12-24; `pushflash` já existe e é de outra pessoa).
- Um pacote só, com a metade do Node e a metade do navegador juntas:
  - `index.js` — lado servidor (Node)
  - `browser.js` — lado navegador
  - `sw.js` — service worker pronto
- Funções em **português e inglês** (aliases), mesmo padrão das rotas PT/EN do Caio.
- Licença MIT, autor Caio (maintainer npm: `caiomultiversando`).

## Por que existe

Web Push é gratuito (padrão aberto; quem entrega é o serviço do fabricante do
navegador — FCM no Chrome, Apple no iPhone, Mozilla no Firefox), mas a
implementação crua é chata: chaves VAPID, service worker, assinatura,
criptografia, inscrição expirada. A pushFlash esconde tudo isso.

Caso de uso que motivou: **portal dos pais do ClasseID** — notificar o pai/mãe
quando a presença do aluno é registrada. Mas a lib é genérica, não é só pro ClasseID.

## Como deve ser o uso (a API alvo)

### Servidor (Node)

```js
const { criarNotificador } = require('push-flash');

const push = criarNotificador({ nome: 'ClasseID', email: 'contato@classeid.com.br' });

// o front manda a inscrição depois que o usuário aceita a permissão
app.post('/inscrever', (req, res) => push.inscrever(req.usuario.id, req.body));

// disparar
await push.notificar(paiId, 'Presença registrada', 'Fulano chegou às 07:12');
```

Aliases em inglês obrigatórios: `createNotifier`, `subscribe`, `notify`
(e equivalentes para qualquer outra função pública).

### Navegador

Sem bundler (caso do ClasseID), o servidor serve os arquivos de dentro do pacote:

```html
<script src="/pushflash.js"></script>
<script>
  // chamar no clique de um botão "Ativar notificações", nunca ao abrir a página
  PushFlash.ativar('/inscrever');
</script>
```

Com bundler, deve funcionar também: `import { ativar } from 'push-flash/browser'`.

No servidor, uma chamada expõe as rotas do front sozinha, algo como
`app.use(push.rotas())` servindo `/pushflash.js` e `/pushflash-sw.js`.
Quem usa **não escreve service worker nenhum**.

## Decisões já tomadas (não reabrir sem o Caio pedir)

1. **Permissão é a nativa do navegador.** Sem pop-up customizado de permissão.
   A lib só dispara o pedido; quem mostra é o Chrome/Safari.
2. **Pedir permissão só em ação do usuário** (clique em botão), nunca ao
   carregar a página — pedir do nada faz o navegador bloquear de vez.
3. **Um pacote npm só**, com cliente e servidor juntos. Nada de publicar duas coisas.
4. **Funções PT + EN** em toda a API pública.
5. **Auth não é trabalho da lib.** Quem é o usuário, quem pode se inscrever e
   quem pode notificar quem é decisão do app que usa a lib (mesmo princípio da
   sensive18 e da videolib: a lib faz uma coisa só).
6. **iPhone**: push de site só funciona com o site adicionado à tela inicial
   (iOS 16.4+). Isso é limitação da Apple; a lib/documentação deve deixar claro,
   não tentar contornar. Android/Chrome funciona sem instalar nada — PWA não é
   requisito geral.

## O que a lib precisa esconder por baixo

- Geração e persistência das chaves **VAPID**: gerar uma vez e guardar.
  Se a chave trocar, todas as inscrições existentes morrem — a lib tem que
  proteger o usuário disso (persistir em arquivo por padrão, permitir passar
  as próprias chaves por opção).
- O **service worker** pronto (receber push, mostrar notificação, clique abre a URL).
- Assinatura e criptografia do envio — usar a lib **`web-push`** por baixo,
  não reinventar criptografia.
- **Limpeza de inscrição expirada**: quando o serviço de push responde 410/404,
  apagar a inscrição sozinha.
- **Armazenamento das inscrições**: padrão simples (memória/arquivo) e opção de
  o app passar o próprio banco (no ClasseID seria o SQLite do servidor central).
  Interface de armazenamento pequena e documentada.
- Um usuário pode ter **várias inscrições** (celular + computador); notificar
  o usuário = notificar todos os aparelhos dele.
- Erros claros em português, dizendo o motivo e o que fazer — nada de erro cru
  da lib de baixo vazando pro usuário.

## Fora de escopo (não fazer)

- Pop-up/UI customizada de permissão.
- Login, cadastro ou qualquer auth.
- Fila/agendamento de notificações (quem agenda é o app).
- Push nativo de app mobile (FCM/APNs direto) — é Web Push, só navegador.
- Painel/dashboard.

## Entregáveis da primeira versão

1. Pacote `push-flash` funcionando de ponta a ponta: inscrever no navegador →
   notificar pelo Node → notificação aparece no celular.
2. README em português, simples, com payloads/exemplos explícitos do que enviar
   (simplificar a apresentação, nunca esconder o que o usuário precisa pra agir),
   incluindo a limitação do iPhone e o aviso de pedir permissão só no clique.
3. Exemplo mínimo rodável (servidor + página com botão) dentro do repo.
4. Testes do que dá pra testar sem navegador (geração/persistência de chaves,
   armazenamento, limpeza de inscrição expirada com mock do envio).
5. **Não publicar no npm sem o Caio mandar.** Deixar pronto pra publicar
   (`npm pack` conferido), publicação é decisão dele.

## Prompt pro Claude (copiar e colar)

```
Você vai criar do zero a biblioteca pushFlash, pacote npm `push-flash`.
Leia o arquivo ideia.md inteiro antes de escrever qualquer código: ele tem
as decisões já tomadas pelo Caio e elas não devem ser reabertas.

Resumo do que construir:
- Web Push com abstração máxima: quem usa só chama função, no Node e no navegador.
- Um pacote só: index.js (servidor), browser.js (navegador), sw.js (service worker pronto).
- API pública em português e inglês (aliases): criarNotificador/createNotifier,
  inscrever/subscribe, notificar/notify, ativar/enable no front.
- Usar a lib web-push por baixo para assinatura/criptografia. Não reinventar cripto.
- Chaves VAPID geradas uma vez e persistidas; trocar a chave mata as inscrições,
  então proteja o usuário disso.
- Inscrições: armazenamento padrão simples + opção de banco próprio via interface
  pequena; um usuário pode ter vários aparelhos; inscrição expirada (410/404)
  é apagada automaticamente.
- Permissão é a nativa do navegador, pedida só em clique do usuário. Sem UI customizada.
- Auth não é trabalho da lib.
- README em português com exemplos explícitos, limitação do iPhone
  (tela inicial, iOS 16.4+) e exemplo mínimo rodável.
- Testes do que for testável sem navegador.
- Não publique no npm. Deixe pronto e reporte o que foi feito e o que falta
  testar no celular de verdade.
```
