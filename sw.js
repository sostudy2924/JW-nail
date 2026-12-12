// 알림을 누르면 사이트를 열어주는 최소한의 서비스 워커
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const hash = (e.notification.data && e.notification.data.hash) || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if ('focus' in c) { c.navigate(self.registration.scope + '#' + hash).catch(() => {}); return c.focus(); } }
    return self.clients.openWindow(self.registration.scope + '#' + hash);
  }));
});
