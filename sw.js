// 알림 담당. 앱이 닫혀 있어도 폰이 이 파일을 깨워서 알림을 띄운다.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { /* 내용이 깨져도 알림은 띄운다 */ }
  const title = typeof d.title === 'string' && d.title ? d.title : '우리의기록';
  e.waitUntil(self.registration.showNotification(title, {
    body: typeof d.body === 'string' ? d.body : '새 소식이 있어요',
    icon: 'img/icon-192.png',
    badge: 'img/icon-192.png',
    tag: typeof d.tag === 'string' ? d.tag : 'uri',
    renotify: true,
    data: { path: typeof d.path === 'string' ? d.path : 'home' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const path = String((e.notification.data || {}).path || 'home').replace(/[^a-z0-9/_-]/gi, '');
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = list.find((c) => c.url.startsWith(self.registration.scope));
    if (open) { await open.focus(); open.postMessage({ go: path }); return; }
    await self.clients.openWindow(self.registration.scope + '#/' + path);
  })());
});
