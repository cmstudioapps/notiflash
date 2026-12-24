/* pushFlash — service worker pronto.
   Quem usa a lib não precisa escrever nem entender esse arquivo:
   ele é servido automaticamente por push.rotas() em /pushflash-sw.js. */

self.addEventListener('push', function (evento) {
  let dados = {};
  try {
    dados = evento.data ? evento.data.json() : {};
  } catch (erro) {
    dados = { title: 'Notificação', body: evento.data ? evento.data.text() : '' };
  }

  const titulo = dados.title || 'Notificação';
  const opcoes = {
    body: dados.body || '',
    icon: dados.icon,
    badge: dados.badge,
    data: { url: dados.url || '/', id: dados.id },
  };

  // Mostra a notificação e, se ela veio de notificar()/notify() (tem um id),
  // avisa o servidor que foi entregue. Isso acontece mesmo com o site e o
  // navegador fechados — o sistema acorda o service worker só pra processar a push.
  evento.waitUntil(
    self.registration.showNotification(titulo, opcoes).then(function () {
      if (!dados.id) return;
      return self.registration.pushManager.getSubscription().then(function (inscricao) {
        if (!inscricao) return;
        return fetch('/pushflash-entregue', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: dados.id, endpoint: inscricao.endpoint }),
        }).catch(function () {
          /* confirmação é best-effort: se falhar, não atrapalha a notificação já mostrada */
        });
      });
    })
  );
});

self.addEventListener('notificationclick', function (evento) {
  const dadosNotificacao = evento.notification.data || {};
  const url = dadosNotificacao.url || '/';
  const id = dadosNotificacao.id;
  evento.notification.close();

  evento.waitUntil(
    Promise.resolve()
      .then(function () {
        if (!id) return;
        return self.registration.pushManager.getSubscription().then(function (inscricao) {
          if (!inscricao) return;
          return fetch('/pushflash-clique', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: id, endpoint: inscricao.endpoint }),
          }).catch(function () {});
        });
      })
      .then(function () {
        return clients.matchAll({ type: 'window', includeUncontrolled: true });
      })
      .then(function (listaClientes) {
        // cliente.url sempre vem absoluto; "url" pode ter sido passado relativo
        // (ex.: "/presenca/123"), então precisa resolver os dois do mesmo jeito
        // antes de comparar — senão nunca reaproveita uma aba já aberta.
        const urlAbsoluta = new URL(url, self.location.origin).href;
        for (const cliente of listaClientes) {
          if (cliente.url === urlAbsoluta && 'focus' in cliente) {
            return cliente.focus();
          }
        }
        if (clients.openWindow) {
          return clients.openWindow(urlAbsoluta);
        }
      })
  );
});
