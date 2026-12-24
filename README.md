# pushFlash

Notificações push pra web (Web Push), do jeito mais simples possível: quem usa
só chama função — no servidor e no navegador. Sem pop-up customizado, sem
escrever service worker, sem mexer em criptografia.

Feita pra qualquer nível: se você só sabe chamar uma função e colar um
`<script>`, já dá pra usar.

## Por que

Web Push é de graça — o padrão é aberto e quem entrega a notificação é o
próprio fabricante do navegador (FCM no Chrome/Android, Apple no iPhone,
Mozilla no Firefox). O chato é a implementação crua: gerar chaves VAPID,
escrever um service worker, assinar e criptografar o envio, limpar inscrição
que expirou. O pushFlash esconde tudo isso.

## Instalação

```bash
npm install push-flash
```

## Uso em 4 passos

### 1. Crie o notificador no servidor

```js
const { criarNotificador } = require('push-flash');

const push = criarNotificador({ email: 'contato@seusite.com.br' });
```

O `email` é exigido pelo protocolo Web Push (é o contato que os servidores do
Chrome/Firefox/etc usam se precisarem falar com você sobre o envio). Na
primeira execução o pushFlash gera as chaves VAPID sozinho e salva num
arquivo (`.push-flash-vapid.json`, na pasta onde o processo roda) — não
precisa gerar nada na mão.

> ⚠️ Não apague nem troque esse arquivo depois de ter gente inscrita: trocar
> a chave VAPID derruba **todas** as inscrições existentes (todo mundo teria
> que ativar de novo). Se quiser controlar isso você mesmo, passe
> `{ chaves: { publicKey, privateKey } }` ou `{ arquivoChaves: '<caminho>' }`.

### 2. Sirva as rotas do front e receba a inscrição

```js
app.use(push.rotas());

app.post('/inscrever', (req, res) => push.inscrever(req.usuario.id, req.body));
```

`push.rotas()` é um middleware (Express/Connect) que expõe sozinho:

| Rota | Conteúdo |
| --- | --- |
| `GET /pushflash.js` | script do navegador |
| `GET /pushflash-sw.js` | service worker pronto |
| `GET /pushflash-chave` | chave pública VAPID (texto puro) |

A rota de inscrição (`/inscrever` no exemplo acima) é sua — você decide o
caminho e quem é `req.usuario.id`. **Autenticação não é trabalho da lib**:
quem pode se inscrever e quem pode notificar quem é decisão do seu app.

### 3. No HTML, ative no clique de um botão

```html
<button id="ativar">Ativar notificações</button>

<script src="/pushflash.js"></script>
<script>
  document.getElementById('ativar').addEventListener('click', async () => {
    await PushFlash.ativar('/inscrever');
  });
</script>
```

Com bundler (webpack/vite/esbuild), importe em vez do `<script>`:

```js
import { ativar } from 'push-flash/browser';

botao.addEventListener('click', () => ativar('/inscrever'));
```

> ⚠️ Chame `ativar()` **só dentro de um clique real do usuário** (botão,
> link), nunca ao carregar a página. Pedir permissão sem gesto do usuário faz
> o navegador bloquear o pedido — às vezes de vez, sem aviso.

`ativar()` pede a permissão nativa do navegador (não existe pop-up
customizado aqui: quem mostra a caixinha é o Chrome/Safari/Firefox), registra
o service worker, assina a inscrição e manda pro `/inscrever` do seu
servidor. Dá pra chamar de novo sem problema — se já estiver inscrito, reusa
a inscrição existente em vez de duplicar.

### 4. Dispare a notificação

```js
await push.notificar(paiId, 'Presença registrada', 'Fulano chegou às 07:12');
```

Pronto — a notificação aparece em **todos os aparelhos** em que esse usuário
ativou (celular e computador contam como inscrições separadas do mesmo
usuário). Inscrições que o navegador revogou ou que expiraram são detectadas
pela própria resposta do envio (`410`/`404`) e apagadas automaticamente, sem
precisar fazer nada.

`notificar` aceita um quarto argumento opcional com mais campos pro payload:

```js
await push.notificar(paiId, 'Título', 'Corpo', {
  url: '/presenca/123', // pra onde abre quando a pessoa clica na notificação
  icon: '/icone.png',
});
```

## Aliases em inglês

Toda função pública tem equivalente em inglês:

| Português | Inglês |
| --- | --- |
| `criarNotificador` | `createNotifier` |
| `inscrever` / `push.inscrever` | `subscribe` / `push.subscribe` |
| `notificar` / `push.notificar` | `notify` / `push.notify` |
| `push.rotas` | `push.routes` |
| `PushFlash.ativar` | `PushFlash.enable` |

Use o par que preferir — são a mesma função, não precisa escolher um lado do
projeto inteiro.

## Guardando as inscrições em outro lugar

Por padrão as inscrições ficam em memória (somem se o processo reiniciar).
Pra persistir em arquivo, sem precisar de banco:

```js
const { criarNotificador, ArmazenamentoArquivo } = require('push-flash');

const push = criarNotificador({
  email: 'contato@seusite.com.br',
  armazenamento: new ArmazenamentoArquivo('./dados/inscricoes.json'),
});
```

Pra usar seu próprio banco (Postgres, SQLite, Mongo etc.), implemente essa
interface pequena e passe em `armazenamento`:

```js
const meuArmazenamento = {
  async salvar(usuarioId, inscricao) {
    /* grava/atualiza a inscrição desse usuário, identificada por inscricao.endpoint */
  },
  async listarPorUsuario(usuarioId) {
    /* retorna um array de inscrições desse usuário (pode ser []) */
  },
  async remover(usuarioId, endpoint) {
    /* remove a inscrição com esse endpoint */
  },
};
```

## Limitação do iPhone

No iPhone/iPad, push de site **só funciona depois que o site é adicionado à
tela de início** ("Adicionar à Tela de Início", a partir do iOS 16.4). Isso é
limitação da Apple, não dá pra contornar — o pushFlash não tenta disfarçar
isso, só avisa: em iOS, chame `PushFlash.ativar()` normalmente, mas deixe
claro pro usuário que ele precisa instalar o site primeiro.

No Android/Chrome e no desktop (Chrome, Edge, Firefox) funciona direto no
navegador, sem instalar nada.

## O que o pushFlash explicitamente não faz

- Não mostra pop-up/UI customizada de permissão — a caixinha é sempre a
  nativa do navegador.
- Não cuida de login, cadastro ou autenticação.
- Não agenda nem enfileira notificações — quem decide quando notificar é o
  seu app, a lib só envia na hora que você chama `notificar`.
- Não manda push nativo de app mobile (isso é FCM/APNs direto, outra coisa).
- Não tem painel/dashboard.

## Rodando o exemplo

Tem um exemplo completo em [`example/`](example/): servidor Express +
página com botão.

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

Os testes cobrem o que dá pra testar sem navegador de verdade: geração e
persistência das chaves VAPID, armazenamento (memória e arquivo) e a lógica
de envio/limpeza de inscrição expirada (com o envio mockado). O fluxo do
navegador (pedir permissão, registrar service worker, clicar na notificação)
precisa ser conferido manualmente num celular/navegador real.

## Licença

MIT
