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
    data: { url: dados.url || '/' },
  };

  evento.waitUntil(self.registration.showNotification(titulo, opcoes));
});

self.addEventListener('notificationclick', function (evento) {
  evento.notification.close();
  const url = (evento.notification.data && evento.notification.data.url) || '/';

  evento.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (listaClientes) {
      for (const cliente of listaClientes) {
        if (cliente.url === url && 'focus' in cliente) {
          return cliente.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(url);
      }
    })
  );
});
