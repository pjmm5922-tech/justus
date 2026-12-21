// 알림 담당. 앱이 닫혀 있어도 폰이 이 파일을 깨워서 알림을 띄운다.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// 프라이버시: 무엇이 오든 이름과 글 내용은 띄우지 않고 정해진 문구만 보여 준다.
const TEXT = { chat: '새 메시지가 왔어요', bucket: '버킷리스트에 새로 담았어요', event: '새 일정이 생겼어요', memo: '새 메모가 있어요', record: '새 데이트 기록이 있어요' };
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { /* 내용이 깨져도 알림은 띄운다 */ }
  e.waitUntil(self.registration.showNotification('우리의기록', {
    body: TEXT[d.tag] || '새 소식이 있어요',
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
