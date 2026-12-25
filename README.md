# Notiflash

Notificações push pra web (Web Push), do jeito mais simples possível: quem usa
só chama função — no servidor e no navegador. Sem pop-up customizado, sem
escrever service worker, sem mexer em criptografia.

Feita pra qualquer nível: se você só sabe chamar uma função e colar um
`<script>`, já dá pra usar. Esse README tenta não deixar nenhuma dúvida pelo
caminho — se algo não ficou claro, é falha do README, não sua.

## Índice

- [O que é Web Push (e por que isso é chato de fazer na mão)](#o-que-é-web-push-e-por-que-isso-é-chato-de-fazer-na-mão)
- [Instalação](#instalação)
- [Antes de começar: 3 coisas que todo mundo esquece](#antes-de-começar-3-coisas-que-todo-mundo-esquece)
- [Uso passo a passo](#uso-passo-a-passo)
- [Referência completa da API](#referência-completa-da-api)
  - [Servidor: `criarNotificador(opcoes)`](#servidor-criarnotificadoropcoes)
  - [`push.inscrever(usuarioId, inscricao)`](#pushinscreverusuarioid-inscricao)
  - [`push.notificar(usuarioId, titulo, corpo, opcoes)`](#pushnotificarusuarioid-titulo-corpo-opcoes)
  - [`push.statusNotificacao(id)`](#pushstatusnotificacaoid)
  - [`push.rotas()`](#pushrotas)
  - [Navegador: `Notiflash.ativar(urlInscrever, opcoes)`](#navegador-notiflashativarurlinscrever-opcoes)
  - [`Notiflash.status()`](#notiflashstatus)
- [Armazenamento das inscrições](#armazenamento-das-inscrições)
- [Status de entrega e clique (opcional)](#status-de-entrega-e-clique-opcional)
- [Pra onde abre quando a pessoa clica na notificação](#pra-onde-abre-quando-a-pessoa-clica-na-notificação)
- [Aliases em inglês](#aliases-em-inglês)
- [Limitação do iPhone](#limitação-do-iphone)
- [Erros: como a lib avisa quando algo está errado](#erros-como-a-lib-avisa-quando-algo-está-errado)
- [Checklist: "ativei mas a notificação não chega"](#checklist-ativei-mas-a-notificação-não-chega)
- [O que o Notiflash explicitamente não faz](#o-que-o-notiflash-explicitamente-não-faz)
- [Rodando o exemplo incluso](#rodando-o-exemplo-incluso)
- [Testes](#testes)
- [Publicando uma nova versão](#publicando-uma-nova-versão)
- [Licença](#licença)

## O que é Web Push (e por que isso é chato de fazer na mão)

Web Push é o padrão aberto que permite um site mandar notificação pro usuário
mesmo com o site fechado — a mesma caixinha que aparece no canto da tela que
apps nativos usam. É de graça: quem entrega a notificação é o serviço do
próprio fabricante do navegador (FCM no Chrome/Android, Apple no Safari/iPhone,
Mozilla no Firefox), seu servidor só manda pra eles.

O problema é que a implementação crua tem um monte de peça:

1. Gerar um par de chaves (VAPID) que identifica seu servidor.
2. Escrever um **service worker** — um arquivo JS que o navegador roda em
   segundo plano, separado da página, e que é quem efetivamente recebe a push
   e manda mostrar a notificação.
3. No navegador, pedir permissão e registrar uma inscrição
   (`PushManager.subscribe`) usando a chave VAPID.
4. Mandar essa inscrição pro servidor e guardar.
5. Na hora de notificar, assinar e **criptografar** o conteúdo (o payload da
   push trafega criptografado ponta a ponta).
6. Detectar quando uma inscrição expirou (o navegador às vezes invalida
   silenciosamente) e limpar — senão seu servidor fica tentando mandar pra
   quem não existe mais.

O Notiflash faz os 6 passos por você. Você só chama `push.inscrever(...)` e
`push.notificar(...)` do lado do servidor, e `Notiflash.ativar(...)` do lado
do navegador.

## Instalação

```bash
npm install notiflash
```

Exige **Node 18 ou mais novo**. Não tem nenhuma outra dependência de
framework — funciona com Express, Fastify (adaptando o meio-de-campo, veja
[`push.rotas()`](#pushrotas)), ou qualquer coisa que fale com `req`/`res` do
Node puro.

Funciona com **CommonJS e ES Modules**, dos dois lados (servidor e
navegador) — `require('notiflash')` e `import { ... } from 'notiflash'` são
equivalentes, assim como `require('notiflash/browser')` e
`import { ... } from 'notiflash/browser'`. Use o que o seu projeto já usa, não
precisa configurar nada extra.

## Antes de começar: 3 coisas que todo mundo esquece

Essas três travam gente que nunca mexeu com Web Push antes. Leia antes de
abrir um issue achando que está quebrado:

1. **Fora do `localhost`, só funciona em HTTPS.** Isso não é regra do
   Notiflash, é regra do navegador: service worker e Notification API só
   existem em "contexto seguro" (HTTPS) ou em `localhost`/`127.0.0.1`. Se seu
   servidor de produção não tem HTTPS, nada disso vai funcionar — e o
   navegador nem avisa com um erro claro, às vezes só silenciosamente não
   registra o service worker.
2. **`Notiflash.ativar()` só pode ser chamado dentro de um clique real do
   usuário** (`onclick` de botão/link), nunca `window.onload`,
   `useEffect` sem gesto, `setTimeout`, etc. Pedir permissão de notificação
   sem o usuário ter acabado de clicar em algo faz o Chrome bloquear o pedido
   — em alguns casos **de vez**, sem o usuário poder reverter fácil.
3. **O arquivo de chaves VAPID é parte dos dados do seu app, não lixo
   temporário.** Por padrão ele fica em `.notiflash-vapid.json` na pasta
   onde o processo roda. Se você apagar ou recriar esse arquivo depois que
   gente já ativou notificação, **todas as inscrições existentes morrem** —
   todo mundo precisaria clicar em "Ativar" de novo. Trate esse arquivo como
   trataria uma variável de ambiente de produção: faça backup, não coloque
   no `.gitignore` sem persistir em outro lugar (ex.: variável de ambiente,
   secret manager), não recrie à toa.

## Uso passo a passo

### 1. Crie o notificador no servidor

CommonJS (`require`):

```js
const { criarNotificador } = require('notiflash');

const push = criarNotificador({ email: 'contato@seusite.com.br' });
```

ES Modules (`import`) — funciona igual, em Node puro ou com bundler:

```js
import { criarNotificador } from 'notiflash';

const push = criarNotificador({ email: 'contato@seusite.com.br' });
```

Na primeira execução, o Notiflash gera as chaves VAPID sozinho e salva em
`.notiflash-vapid.json`. Da segunda execução em diante, ele lê as mesmas
chaves desse arquivo — você não faz nada manual.

### 2. Sirva as rotas do front e receba a inscrição

```js
app.use(push.rotas());

app.post('/inscrever', (req, res) => push.inscrever(req.usuario.id, req.body));
```

`push.rotas()` expõe sozinho os arquivos e endpoints que o navegador precisa
(veja a [tabela completa](#pushrotas)). A rota de inscrição é sua — o
caminho (`/inscrever`) e `req.usuario.id` são decisão do seu app.
**Autenticação não é trabalho da lib**: quem pode se inscrever e quem pode
notificar quem é sempre decisão de quem usa o Notiflash.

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

Com bundler (webpack/vite/esbuild) ou em Node puro com ES Modules:

```js
import { ativar } from 'notiflash/browser';

botao.addEventListener('click', () => ativar('/inscrever'));
```

Ou com CommonJS:

```js
const { ativar } = require('notiflash/browser');
```

### 4. Dispare a notificação

```js
const resultado = await push.notificar(
  paiId,
  'Presença registrada',
  'Fulano chegou às 07:12'
);
// resultado = { id: 'a1b2c3...', enviados: 1, removidos: 0 }
```

Isso manda pra **todos os aparelhos** em que esse usuário ativou (celular e
computador contam como duas inscrições separadas do mesmo usuário — ver
[armazenamento](#armazenamento-das-inscrições)). Inscrições que expiraram são
detectadas e apagadas sozinhas (veja o campo `removidos`).

## Referência completa da API

### Servidor: `criarNotificador(opcoes)`

```js
const push = criarNotificador({
  email: 'contato@seusite.com.br',   // ou use "assunto" abaixo
  assunto: 'mailto:contato@seusite.com.br', // alternativa a "email"
  arquivoChaves: './dados/vapid.json',      // opcional, caminho das chaves VAPID
  chaves: { publicKey, privateKey },        // opcional, pula geração/leitura de arquivo
  armazenamento: new ArmazenamentoArquivo('./dados/inscricoes.json'), // opcional
});
```

| Opção | Obrigatório | O que faz |
| --- | --- | --- |
| `email` | Sim (ou `assunto`) | Vira `assunto: 'mailto:' + email` por baixo. É o contato exigido pelo protocolo Web Push — os servidores de push dos navegadores podem usar isso pra falar com você se algo der errado no envio. |
| `assunto` | Sim (ou `email`) | Alternativa a `email` quando você quer passar o valor pronto: `'mailto:...'` ou uma URL `'https://...'`. Se passar os dois, `assunto` vence. |
| `arquivoChaves` | Não | Caminho do arquivo onde salvar/ler as chaves VAPID. Padrão: `.notiflash-vapid.json` na pasta onde o processo roda (`process.cwd()`). |
| `chaves` | Não | Passe `{ publicKey, privateKey }` pra você mesmo controlar como e onde as chaves ficam guardadas (ex.: variável de ambiente, secret manager). Quando presente, a lib **não** lê nem escreve nenhum arquivo. |
| `armazenamento` | Não | Objeto que implementa a [interface de armazenamento](#armazenamento-das-inscrições). Padrão: em memória (`ArmazenamentoMemoria`), some ao reiniciar o processo. |

Se faltar `email`/`assunto`, ou se as `chaves` passadas forem inválidas, a
função lança um `ErroNotiflash` explicando exatamente o que falou e o que
fazer — não precisa adivinhar.

Retorna um objeto `push` com os métodos abaixo, mais:

- `push.chavePublica` / `push.publicKey`: a chave pública VAPID em texto, se
  você precisar dela em algum lugar fora do fluxo padrão de
  `Notiflash.ativar()`.

### `push.inscrever(usuarioId, inscricao)`

```js
app.post('/inscrever', (req, res) => push.inscrever(req.usuario.id, req.body));
```

- `usuarioId` (string ou número): identificador de quem está se inscrevendo.
  É convertido pra string internamente, então `123` e `'123'` são o mesmo
  usuário.
- `inscricao` (objeto): exatamente o objeto que `Notiflash.ativar()` manda
  pro seu endpoint — não precisa (e não deve) montar isso na mão.

Retorna `{ ok: true }`. Se `usuarioId` faltar ou `inscricao` não tiver
`endpoint`, lança `ErroNotiflash` com o motivo.

Um mesmo `usuarioId` pode ter **várias inscrições** (um por aparelho/navegador
em que ativou). Ativar de novo no mesmo aparelho não duplica — a inscrição
anterior daquele aparelho é substituída.

### `push.notificar(usuarioId, titulo, corpo, opcoes)`

```js
const resultado = await push.notificar(paiId, 'Título', 'Corpo', {
  url: '/presenca/123', // pra onde abre quando a pessoa clica (ver seção própria)
  icon: '/icone-192.png',
  badge: '/badge-72.png',
});
```

| Argumento | Obrigatório | Tipo | Detalhe |
| --- | --- | --- | --- |
| `usuarioId` | Sim | string/número | Mesmo id usado em `inscrever`. |
| `titulo` | Sim | string | Título mostrado na notificação. |
| `corpo` | Não | string | Texto da notificação. Se omitir, fica vazio. |
| `opcoes.url` / `opcoes.link` | Não | string | Pra onde abrir ao clicar. Padrão `'/'`. Veja [a seção dedicada](#pra-onde-abre-quando-a-pessoa-clica-na-notificação). |
| `opcoes.icon` | Não | string (URL) | Ícone grande da notificação. |
| `opcoes.badge` | Não | string (URL) | Ícone pequeno (status bar, Android). |

> Só `url`/`link`, `icon` e `badge` são lidos pelo service worker incluso.
> Qualquer outra chave que você passar em `opcoes` vai dentro do payload
> enviado, mas o `sw.js` padrão **ignora** o que não for essas três — se
> precisar de campos extras (ex.: `vibrate`, `actions`, `tag`), isso hoje é
> fora do escopo da v1 (fica pra uma próxima versão, com o Caio decidindo se
> entra).

Retorna:

```js
{ id: 'uuid-da-notificação', enviados: 2, removidos: 0 }
```

- `id`: identificador dessa notificação específica. Guarde se quiser consultar
  [`statusNotificacao`](#pushstatusnotificacaoid) depois.
- `enviados`: quantos aparelhos o serviço de push **aceitou** entregar
  (não é confirmação de que já apareceu na tela — ver próxima seção).
- `removidos`: quantas inscrições estavam expiradas/revogadas e foram
  apagadas automaticamente durante esse envio.

Se o usuário não tiver nenhuma inscrição ativa, não dá erro: retorna
`{ id: null, enviados: 0, removidos: 0, motivo: 'usuário sem inscrição ativa' }`.

Se o envio falhar por um motivo que **não** é inscrição expirada (ex.: chave
VAPID errada, serviço de push fora do ar), a função lança `ErroNotiflash` com
a mensagem original de cada falha.

### `push.statusNotificacao(id)`

Veja a seção [Status de entrega e clique](#status-de-entrega-e-clique-opcional)
— é opcional e documentada em detalhe lá embaixo.

### `push.rotas()`

```js
app.use(push.rotas());
```

Retorna um middleware no formato `(req, res, next)` — o padrão clássico do
Express/Connect. Ele intercepta exatamente estas rotas e deixa todo o resto
passar pro `next()`:

| Rota | Método | O que faz |
| --- | --- | --- |
| `/notiflash.js` | GET | Serve o script do navegador (o mesmo conteúdo de `notiflash/browser`). |
| `/notiflash-sw.js` | GET | Serve o service worker pronto. |
| `/notiflash-chave` | GET | Devolve a chave pública VAPID em texto puro — `Notiflash.ativar()` busca aqui sozinho. |
| `/notiflash-entregue` | POST | Uso interno: o service worker chama aqui pra confirmar que uma notificação apareceu na tela. |
| `/notiflash-clique` | POST | Uso interno: o service worker chama aqui quando a pessoa clica na notificação. |

Você **não precisa** chamar essas rotas na mão nem documentá-las pro seu
time — elas existem só pra fazer o `Notiflash.ativar()` e o service worker
funcionarem sozinhos. A única rota que você escreve é a de inscrição (ex.:
`/inscrever`), que **não** faz parte de `push.rotas()` de propósito, porque
ela precisa da sua lógica de autenticação.

#### Frameworks suportados por `push.rotas()`

Funciona plug-and-play (só `app.use(push.rotas())`) em qualquer servidor que
siga o padrão Express/Connect:

- **Express** — o caso documentado acima.
- **Connect** puro, ou qualquer coisa que monte middlewares nesse formato.
- **Node `http` puro**, chamando a função manualmente:
  ```js
  const middleware = push.rotas();
  http.createServer((req, res) => {
    middleware(req, res, () => {
      // sua lógica pra quando a rota não é do notiflash
    });
  });
  ```

**Não** funciona plug-and-play em frameworks que não usam esse formato de
middleware — Fastify no modo nativo (usa hooks/plugins próprios, não
`(req, res, next)`), Koa (usa `ctx`, não `req`/`res` direto) ou Next.js
(roteamento por arquivo, sem conceito de middleware global). Nesses casos dá
pra adaptar chamando `push.rotas()` manualmente dentro da rota deles, mas não
é automático — e nesse caso vale testar a rota na mão primeiro
(`curl -i http://localhost:PORTA/notiflash-sw.js` deve devolver `200`, não
`404`).

> ⚠️ **Se você montar `push.rotas()` com um prefixo** (ex.:
> `app.use('/api', push.rotas())`), as rotas passam a existir em
> `/api/notiflash.js`, `/api/notiflash-sw.js` etc. — mas `Notiflash.ativar()`
> por padrão busca em `/notiflash-sw.js` e `/notiflash-chave` (sem prefixo).
> Nesse caso, passe os caminhos corretos explicitamente:
> ```js
> await Notiflash.ativar('/inscrever', {
>   serviceWorker: '/api/notiflash-sw.js',
>   urlChave: '/api/notiflash-chave',
> });
> ```
> E troque o `<script src="/notiflash.js">` pelo caminho com prefixo também.
> Monte `push.rotas()` **sem prefixo**, direto na raiz do app, se não tiver um
> motivo específico para isso — evita esse tipo de descompasso.

### Navegador: `Notiflash.ativar(urlInscrever, opcoes)`

```js
await Notiflash.ativar('/inscrever', {
  serviceWorker: '/notiflash-sw.js', // opcional, caminho customizado
  urlChave: '/notiflash-chave',      // opcional, caminho customizado
});
```

| Argumento | Obrigatório | Detalhe |
| --- | --- | --- |
| `urlInscrever` | Sim | Rota do seu servidor que recebe a inscrição (a que você ligou em `push.inscrever`). |
| `opcoes.serviceWorker` | Não | Caminho do arquivo do service worker. Padrão `/notiflash-sw.js` (o que `push.rotas()` já serve). Só mude se tiver um motivo específico (ex.: servir de outro caminho por causa de escopo de service worker). |
| `opcoes.urlChave` | Não | De onde buscar a chave pública VAPID. Padrão `/notiflash-chave`. |

O que acontece por dentro, nessa ordem:

1. Pede a permissão nativa do navegador (`Notification.requestPermission()`).
   Se o usuário negar, a função rejeita com um erro claro — trate isso com
   `try/catch`.
2. Registra o service worker.
3. Se ainda não existir uma inscrição push nesse aparelho, busca a chave
   pública VAPID e cria uma (`PushManager.subscribe`). Se já existir (usuário
   clicou em ativar de novo), reaproveita em vez de duplicar.
4. Manda a inscrição pro `urlInscrever` via `POST` com `Content-Type:
   application/json`.
5. Retorna o objeto de inscrição (você normalmente não precisa fazer nada
   com o retorno — é só pra inspeção/debug).

Lança erro (rejeita a Promise) se: o navegador não suporta push, a permissão
foi negada, não conseguiu buscar a chave VAPID, ou o servidor recusou a
inscrição (resposta não-2xx em `urlInscrever`). Sempre encapsule em
`try/catch` ou `.catch()`.

### `Notiflash.status()`

```js
const estado = await Notiflash.status();
```

Devolve uma destas strings, sem pedir permissão nem registrar nada — útil pra
decidir se mostra o botão "Ativar" ou já mostra "Notificações ativadas":

| Valor | Significado |
| --- | --- |
| `'sem-suporte'` | Navegador não suporta Notification API / Service Worker. |
| `'negada'` | Usuário já negou permissão antes (só ele mesmo reverte, nas configurações do navegador). |
| `'nao-ativada'` | Suporta, não foi negado, mas ainda não tem inscrição ativa. |
| `'ativada'` | Já está tudo funcionando nesse aparelho/navegador. |

## Armazenamento das inscrições

Por padrão as inscrições ficam **em memória** — somem se o processo
reiniciar. Serve pra protótipo/teste, não pra produção.

### Persistir em arquivo (sem precisar de banco)

```js
const { criarNotificador, ArmazenamentoArquivo } = require('notiflash');
// ou: import { criarNotificador, ArmazenamentoArquivo } from 'notiflash';

const push = criarNotificador({
  email: 'contato@seusite.com.br',
  armazenamento: new ArmazenamentoArquivo('./dados/inscricoes.json'),
});
```

### Usar seu próprio banco (Postgres, SQLite, Mongo, etc.)

Implemente esta interface (3 métodos, todos podem ser `async`) e passe em
`armazenamento`:

```js
const meuArmazenamento = {
  // Grava ou substitui a inscrição desse usuário identificada por inscricao.endpoint.
  // Se já existir uma inscrição com o mesmo endpoint, deve substituir (não duplicar).
  async salvar(usuarioId, inscricao) {},

  // Retorna um array com todas as inscrições desse usuário (pode ser []).
  async listarPorUsuario(usuarioId) {
    return [];
  },

  // Remove a inscrição com esse endpoint específico (chamado automaticamente
  // quando o serviço de push responde que a inscrição expirou/foi revogada).
  async remover(usuarioId, endpoint) {},
};
```

`usuarioId` sempre chega como string. `inscricao` é o objeto cru que o
navegador gerou (tem pelo menos `{ endpoint, keys: { p256dh, auth } }`) — salve
ele inteiro, sem tentar reestruturar os campos.

## Status de entrega e clique (opcional)

`notificar()`/`notify()` devolve um `id`. Guarde-o se quiser saber depois se
a notificação realmente chegou e se a pessoa clicou:

```js
const resultado = await push.notificar(paiId, 'Presença registrada', '...');

// em algum momento depois:
push.statusNotificacao(resultado.id);
// => { enviados: 1, entregues: 1, clicados: 0 }
```

| Campo | O que significa |
| --- | --- |
| `enviados` | Quantos aparelhos o serviço de push **aceitou** entregar. Confirmação de aceite, não de exibição. |
| `entregues` | Quantos aparelhos confirmaram que a notificação **apareceu na tela**. Quem confirma é o próprio service worker incluso — você não escreve nada pra isso funcionar. Funciona mesmo com o site e o navegador fechados, porque o sistema acorda o service worker só pra processar a push. |
| `clicados` | Quantos aparelhos em que a pessoa **clicou** na notificação (clique sempre conta como entregue também). |

Pontos importantes:

- É **opcional**: se você nunca chamar `statusNotificacao`, nada muda no
  resto do fluxo.
- Fica **em memória**, igual o armazenamento padrão de inscrições — some se o
  servidor reiniciar. É um recurso de observação pontual (ex.: debug, ou
  mostrar "✓✓ entregue" por alguns minutos numa tela de admin), não um
  histórico permanente.
- Se você chamar `statusNotificacao` com um `id` que nunca existiu ou cujo
  rastreamento já foi perdido (reinício do servidor), a função lança
  `ErroNotiflash` explicando isso — não retorna um objeto zerado silencioso,
  porque isso esconderia um bug de "guardei o id errado" atrás de um
  "ninguém recebeu ainda".
- **"Entregue" depende do aparelho estar online em algum momento.** Se o
  celular do pai estiver sem internet, a entrega fica pendente — o serviço de
  push (FCM/etc.) segura a mensagem e tenta entregar quando ele reconectar
  (dentro do prazo de retenção deles, normalmente dias). `entregues` só sobe
  quando isso de fato acontecer.

## Pra onde abre quando a pessoa clica na notificação

Passe `url` (ou `link`, são sinônimos) em `notificar`:

```js
await push.notificar(paiId, 'Presença registrada', 'Fulano chegou às 07:12', {
  url: '/presenca/123',
});
```

Pode ser um caminho relativo ao seu site (`/presenca/123`) ou uma URL
completa (`https://seusite.com.br/presenca/123`). Comportamento ao clicar:

- Se já existir uma aba/janela aberta **exatamente nessa URL**, o Notiflash
  só traz ela pra frente (foca), em vez de abrir outra.
- Senão, abre uma aba nova nessa URL.
- Se você não passar `url`, o padrão é `'/'` (a raiz do site).

Isso é tratado pelo service worker incluso — não precisa escrever nada no
front pra esse redirecionamento funcionar.

## Aliases em inglês

Toda função pública tem equivalente em inglês. São a mesma função (mesmo
objeto, só com dois nomes) — use o par que preferir, não precisa escolher um
idioma pro projeto inteiro:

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
iOS 16.4. Isso é limitação da própria Apple — o Notiflash não tenta
contornar, só avisa: chame `Notiflash.ativar()` normalmente em iOS, mas deixe
claro na sua interface que a pessoa precisa instalar o site primeiro, ou o
pedido de permissão nem vai aparecer.

No Android/Chrome e em qualquer navegador de desktop (Chrome, Edge, Firefox,
Safari no Mac) funciona direto, sem precisar instalar nada.

## Erros: como a lib avisa quando algo está errado

Todo erro previsível (configuração faltando, dado inválido, id desconhecido)
é lançado como `ErroNotiflash`, com mensagem em português explicando **o que**
aconteceu e **o que fazer** — nunca uma mensagem crua vazando de uma
dependência interna. Pra distinguir programaticamente:

```js
const { ErroNotiflash } = require('notiflash');
// ou: import { ErroNotiflash } from 'notiflash';

try {
  await push.notificar(usuarioId, titulo, corpo);
} catch (erro) {
  if (erro instanceof ErroNotiflash) {
    // erro esperado/tratável — mostre erro.message pro usuário/log
  } else {
    throw erro; // algo inesperado, deixa subir
  }
}
```

## Checklist: "ativei mas a notificação não chega"

Na ordem mais provável de ser a causa:

1. **Site em produção sem HTTPS?** Não funciona fora de `localhost`. Precisa
   de certificado válido.
2. **Permissão foi negada antes?** Rode `Notiflash.status()` — se vier
   `'negada'`, só o próprio usuário reverte, em "Configurações do site" do
   navegador. A lib não tem como forçar um novo pedido.
3. **O navegador/processo do navegador foi fechado de vez (não só a aba)?**
   Em desktop, se o Chrome foi encerrado completamente (não só a janela), a
   push só chega quando ele for aberto de novo. Em Android e no iPhone
   (instalado na Tela de Início) isso não é problema — funciona como app
   nativo mesmo fechado.
4. **O `usuarioId` passado em `notificar` é o mesmo usado em `inscrever`?**
   Lembre que é convertido pra string — `123` e `'123'` batem, mas um espaço
   a mais (`'123 '`) não.
5. **O arquivo de chaves VAPID mudou desde que a pessoa ativou?** Se o
   `.notiflash-vapid.json` (ou o que você configurou em `chaves`/
   `arquivoChaves`) foi recriado, toda inscrição anterior morreu — precisa
   ativar de novo.
6. **`push.notificar` lançou `ErroNotiflash` e você engoliu o erro?** Confira
   se não tem um `catch` silencioso em volta da chamada.

## O que o Notiflash explicitamente não faz

- Não mostra pop-up/UI customizada de permissão — a caixinha é sempre a
  nativa do navegador.
- Não cuida de login, cadastro ou autenticação.
- Não agenda nem enfileira notificações — quem decide quando notificar é o
  seu app, a lib só envia na hora que você chama `notificar`.
- Não manda push nativo de app mobile (isso é FCM/APNs direto, outra coisa).
- Não tem painel/dashboard.

## Rodando o exemplo incluso

Tem um exemplo completo em [`example/`](example/): servidor Express + página
com botão.

```bash
npm install
node example/servidor.js
```

Abra `http://localhost:3000`, clique em "Ativar notificações", aceite a
permissão e depois clique em "Mandar notificação de teste".

## Testes

```bash
npm test
```

Os testes automatizados cobrem o que dá pra testar sem navegador de verdade:
geração/persistência das chaves VAPID, armazenamento (memória e arquivo), a
lógica de envio/limpeza de inscrição expirada (com o envio mockado) e o
rastreamento de entrega/clique. O fluxo do navegador em si (pedir permissão,
registrar service worker, clicar na notificação de verdade) precisa ser
conferido manualmente num navegador/celular real — não tem como automatizar
isso sem um navegador de verdade recebendo uma push de verdade.

## Publicando uma nova versão

O pacote já está pronto pra publicar (`npm pack --dry-run` pra conferir o
conteúdo do tarball antes). A publicação em si é manual:

```bash
npm login        # se ainda não estiver logado
npm publish
```

## Licença

MIT
