# Notiflash

Notificações push pra web (Web Push), do jeito mais simples possível: quem usa
só chama função — no servidor e no navegador. Sem pop-up customizado, sem
escrever service worker, sem mexer em criptografia.

Web Push é o padrão aberto que permite um site mandar notificação pro usuário
mesmo com o site fechado. É de graça: quem entrega é o serviço do próprio
fabricante do navegador (FCM no Chrome/Android, Apple no Safari/iPhone,
Mozilla no Firefox). O Notiflash esconde as peças chatas — chaves VAPID,
service worker, assinatura, criptografia e limpeza de inscrição expirada.

## Instalação

```bash
npm install notiflash
```

Exige **Node 18 ou mais novo**. Funciona com Express, Connect, Node `http`
puro, CommonJS e ES Modules, dos dois lados (servidor e navegador).

## Antes de começar: 3 coisas que todo mundo esquece

1. **Fora do `localhost`, só funciona em HTTPS.** Regra do navegador: service
   worker e Notification API só existem em contexto seguro.
2. **`Notiflash.ativar()` só dentro de um clique real do usuário** (botão,
   link), nunca ao carregar a página. Pedir permissão sem gesto faz o Chrome
   bloquear o pedido — em alguns casos de vez.
3. **O arquivo de chaves VAPID é dado do seu app.** Por padrão fica em
   `.notiflash-vapid.json` na pasta onde o processo roda. Se apagar ou
   recriar depois que gente já ativou notificação, todas as inscrições
   existentes morrem. Faça backup e persista como qualquer segredo de produção.

## Uso passo a passo

### 1. Crie o notificador no servidor

```js
const { criarNotificador } = require('notiflash');
// ou: import { criarNotificador } from 'notiflash';

const push = criarNotificador({ email: 'contato@seusite.com.br' });
```

Na primeira execução as chaves VAPID são geradas e salvas sozinhas; nas
seguintes, as mesmas são lidas do arquivo.

### 2. Sirva as rotas do front e receba a inscrição

```js
app.use(push.rotas());

app.post('/inscrever', (req, res) => push.inscrever(req.usuario.id, req.body));
```

`push.rotas()` expõe sozinho o script do navegador, o service worker e a
chave pública (tabela completa mais abaixo). A rota de inscrição é sua:
**autenticação não é trabalho da lib** — quem pode se inscrever e quem pode
notificar quem é decisão do seu app.

O que o navegador manda pra sua rota é exatamente o objeto de inscrição:

```json
{
  "endpoint": "https://fcm.googleapis.com/fcm/send/...",
  "keys": { "p256dh": "...", "auth": "..." }
}
```

Você não monta isso na mão: repasse `req.body` direto pra `push.inscrever`.

### 3. No HTML, ative no clique de um botão

```html
<button id="ativar">Ativar notificações</button>

<script src="/notiflash.js"></script>
<script>
  document.getElementById('ativar').addEventListener('click', async () => {
    try {
      await Notiflash.ativar('/inscrever');
      alert('Notificações ativadas!');
    } catch (erro) {
      alert('Não deu: ' + erro.message);
    }
  });
</script>
```

Com bundler ou ES Modules: `import { ativar } from 'notiflash/browser'`
(CommonJS: `const { ativar } = require('notiflash/browser')`).

### 4. Dispare a notificação

```js
const resultado = await push.notificar(
  usuarioId,
  'Pedido a caminho',
  'Seu pedido saiu para entrega',
  { url: '/pedidos/123' } // pra onde abre ao clicar (opcional, padrão '/')
);
// resultado = { id: 'uuid-da-notificação', enviados: 1, removidos: 0 }
```

Vai pra **todos os aparelhos** em que esse usuário ativou. Inscrições
expiradas são detectadas e apagadas sozinhas (campo `removidos`). Se o
usuário não tiver inscrição ativa, retorna
`{ id: null, enviados: 0, removidos: 0, motivo: 'usuário sem inscrição ativa' }`,
sem erro.

## Referência da API

### Servidor: `criarNotificador(opcoes)`

| Opção | Obrigatório | O que faz |
| --- | --- | --- |
| `email` | Sim (ou `assunto`) | Contato exigido pelo protocolo Web Push. Vira `mailto:` + email por baixo. |
| `assunto` | Sim (ou `email`) | Valor pronto: `'mailto:...'` ou `'https://...'`. Se passar os dois, `assunto` vence. |
| `arquivoChaves` | Não | Caminho do arquivo das chaves VAPID. Padrão: `.notiflash-vapid.json` em `process.cwd()`. |
| `chaves` | Não | `{ publicKey, privateKey }` pra você controlar onde as chaves ficam (variável de ambiente, secret manager). Com isso, nenhum arquivo é lido ou escrito. |
| `armazenamento` | Não | Objeto com a interface de armazenamento abaixo. Padrão: em memória (some ao reiniciar). |

Retorna `push`, com os métodos abaixo e `push.chavePublica` /
`push.publicKey` (a chave pública VAPID em texto).

### `push.inscrever(usuarioId, inscricao)`

- `usuarioId`: string ou número (convertido pra string; `123` e `'123'` são o
  mesmo usuário). Um usuário pode ter várias inscrições, uma por aparelho;
  reativar no mesmo aparelho substitui, não duplica.
- `inscricao`: o objeto que `Notiflash.ativar()` mandou pra sua rota.
- Retorna `{ ok: true }`. Sem `usuarioId` ou sem `inscricao.endpoint`, lança
  `ErroNotiflash` explicando o motivo.

### `push.notificar(usuarioId, titulo, corpo, opcoes)`

| Argumento | Obrigatório | Detalhe |
| --- | --- | --- |
| `usuarioId` | Sim | Mesmo id usado em `inscrever`. |
| `titulo` | Sim | Título da notificação. |
| `corpo` | Não | Texto da notificação. |
| `opcoes.url` / `opcoes.link` | Não | Pra onde abrir ao clicar. Padrão `'/'`. Caminho relativo ou URL completa; se já houver aba aberta exatamente nessa URL, ela é focada em vez de abrir outra. |
| `opcoes.icon` | Não | URL do ícone grande. |
| `opcoes.badge` | Não | URL do ícone pequeno (status bar, Android). |

Só `url`/`link`, `icon` e `badge` são lidos pelo service worker incluso;
outras chaves em `opcoes` vão no payload, mas são ignoradas por ele.

Retorna `{ id, enviados, removidos }`: `enviados` é quantos aparelhos o
serviço de push aceitou entregar; `removidos`, quantas inscrições expiradas
foram apagadas no envio. Falha que não seja inscrição expirada lança
`ErroNotiflash` com a mensagem de cada falha.

### `push.statusNotificacao(id)` (opcional)

```js
push.statusNotificacao(resultado.id);
// => { enviados: 1, entregues: 1, clicados: 0 }
```

`entregues` = aparelhos que confirmaram que a notificação apareceu na tela
(quem confirma é o service worker incluso, mesmo com o site fechado);
`clicados` = cliques (clique também conta como entregue). Fica em memória:
some se o servidor reiniciar, e id desconhecido lança `ErroNotiflash`.
Entrega depende do aparelho estar online em algum momento — o serviço de
push segura a mensagem e entrega quando ele reconectar.

### `push.rotas()`

Middleware `(req, res, next)` no padrão Express/Connect. Intercepta só estas
rotas e deixa o resto passar:

| Rota | Método | O que faz |
| --- | --- | --- |
| `/notiflash.js` | GET | Script do navegador. |
| `/notiflash-sw.js` | GET | Service worker pronto. |
| `/notiflash-chave` | GET | Chave pública VAPID em texto puro (o `ativar` busca sozinho). |
| `/notiflash-entregue` | POST | Interno: confirmação de entrega do service worker. |
| `/notiflash-clique` | POST | Interno: confirmação de clique do service worker. |

Funciona plug-and-play em Express/Connect; em Node `http` puro, chame o
middleware manualmente. Fastify nativo, Koa e Next.js não usam esse formato —
dá pra adaptar chamando `push.rotas()` dentro da rota deles.

> Monte **sem prefixo**, direto na raiz (`app.use(push.rotas())`). Com
> prefixo (`app.use('/api', push.rotas())`), as rotas mudam de caminho e você
> precisa passar `serviceWorker: '/api/notiflash-sw.js'` e
> `urlChave: '/api/notiflash-chave'` pro `Notiflash.ativar()` — e ajustar o
> `<script src>` também.

### Navegador: `Notiflash.ativar(urlInscrever, opcoes)`

```js
await Notiflash.ativar('/inscrever', {
  serviceWorker: '/notiflash-sw.js', // opcional, padrão já é esse
  urlChave: '/notiflash-chave',      // opcional, padrão já é esse
});
```

Por dentro, nessa ordem: pede a permissão nativa do navegador, registra o
service worker, cria (ou reaproveita) a inscrição push do aparelho e manda
pra `urlInscrever` via `POST` JSON. Rejeita com erro claro se o navegador não
suporta push, a permissão foi negada, a chave não pôde ser buscada ou o
servidor recusou a inscrição — sempre trate com `try/catch`.

### `Notiflash.status()`

Sem pedir permissão nem registrar nada — útil pra decidir se mostra o botão
"Ativar" ou "Notificações ativadas":

| Valor | Significado |
| --- | --- |
| `'sem-suporte'` | Navegador sem Notification API / Service Worker. |
| `'negada'` | Permissão negada antes (só o usuário reverte, nas configurações do navegador). |
| `'nao-ativada'` | Suporta, não foi negado, mas ainda não tem inscrição ativa. |
| `'ativada'` | Já funciona nesse aparelho/navegador. |

## Armazenamento das inscrições

Padrão: em memória — serve pra protótipo, some ao reiniciar o processo.

Persistir em arquivo, sem banco:

```js
const { criarNotificador, ArmazenamentoArquivo } = require('notiflash');

const push = criarNotificador({
  email: 'contato@seusite.com.br',
  armazenamento: new ArmazenamentoArquivo('./dados/inscricoes.json'),
});
```

Usar seu próprio banco (Postgres, SQLite, Mongo...): implemente 3 métodos
(todos podem ser `async`) e passe em `armazenamento`:

```js
const meuArmazenamento = {
  // Grava ou substitui a inscrição desse usuário identificada por
  // inscricao.endpoint (mesmo endpoint = substituir, não duplicar).
  async salvar(usuarioId, inscricao) {},

  // Todas as inscrições desse usuário (pode ser []).
  async listarPorUsuario(usuarioId) {
    return [];
  },

  // Remove a inscrição com esse endpoint (chamado sozinho quando ela expira).
  async remover(usuarioId, endpoint) {},
};
```

`usuarioId` sempre chega como string. `inscricao` é o objeto cru do
navegador (`{ endpoint, keys: { p256dh, auth } }`) — salve inteiro, sem
reestruturar.

## Aliases em inglês

Toda função pública tem equivalente em inglês — é a mesma função, use o par
que preferir:

| Português | Inglês |
| --- | --- |
| `criarNotificador` | `createNotifier` |
| `push.inscrever` | `push.subscribe` |
| `push.notificar` | `push.notify` |
| `push.rotas` | `push.routes` |
| `push.statusNotificacao` | `push.notificationStatus` |
| `Notiflash.ativar` | `Notiflash.enable` |

## Limitação do iPhone

No iPhone/iPad, push de site **só funciona depois que o site é adicionado à
Tela de Início** (compartilhar → "Adicionar à Tela de Início"), a partir do
iOS 16.4. É limitação da Apple; deixe isso claro na sua interface, ou o
pedido de permissão nem aparece. No Android/Chrome e em desktop (Chrome,
Edge, Firefox, Safari no Mac) funciona direto, sem instalar nada.

## Erros

Todo erro previsível é lançado como `ErroNotiflash`, com mensagem em
português dizendo o que aconteceu e o que fazer:

```js
const { ErroNotiflash } = require('notiflash');

try {
  await push.notificar(usuarioId, titulo, corpo);
} catch (erro) {
  if (erro instanceof ErroNotiflash) {
    // erro esperado/tratável — mostre erro.message
  } else {
    throw erro;
  }
}
```

## Checklist: "ativei mas a notificação não chega"

1. **Produção sem HTTPS?** Não funciona fora de `localhost`.
2. **Permissão negada antes?** `Notiflash.status()` retornando `'negada'` só o
   usuário reverte, nas configurações do site no navegador.
3. **Navegador fechado de vez no desktop?** A push só chega quando ele abrir
   de novo. No Android e no iPhone (instalado na Tela de Início), chega com
   tudo fechado.
4. **`usuarioId` de `notificar` é o mesmo de `inscrever`?** `123` e `'123'`
   batem; `'123 '` com espaço, não.
5. **Arquivo de chaves VAPID mudou desde a ativação?** Inscrição anterior
   morreu — precisa ativar de novo.
6. **`notificar` lançou `ErroNotiflash` e o erro foi engolido?** Confira se
   não há um `catch` silencioso em volta da chamada.

## O que o Notiflash não faz

- Pop-up/UI customizada de permissão — a caixinha é sempre a nativa do navegador.
- Login, cadastro ou autenticação.
- Agendamento ou fila de notificações — quem decide quando notificar é o seu app.
- Push nativo de app mobile (FCM/APNs direto é outra coisa).
- Painel/dashboard.

## Exemplo incluso

Exemplo completo em [`example/`](example/): servidor Express + página com botão.

```bash
npm install
node example/servidor.js
```

Abra `http://localhost:3000`, clique em "Ativar notificações", aceite a
permissão e depois em "Mandar notificação de teste".

## Testes

```bash
npm test
```

Cobrem o que dá pra testar sem navegador: chaves VAPID, armazenamento,
envio/limpeza de inscrição expirada (envio mockado) e rastreamento de
entrega/clique. O fluxo do navegador precisa ser conferido num
navegador/celular real.

## Licença

MIT
