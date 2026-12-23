// 알림 담당. 앱이 닫혀 있어도 폰이 이 파일을 깨워서 알림을 띄운다.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// 앱 파일(글·사진 자료가 아니라 화면을 그리는 파일)만 폰에 보관해 빨리 연다.
const BOX = 'uri-app-v1';
const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js';
async function keep(req, res) {
  if (!res || !res.ok) return;
  const box = await caches.open(BOX);
  const u = new URL(req.url);
  // 같은 파일의 예전 버전은 치운다.
  if (u.search) for (const k of await box.keys()) { const o = new URL(k.url); if (o.pathname === u.pathname && o.search !== u.search) await box.delete(k); }
  await box.put(req, res);
}
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  const mine = u.origin === self.location.origin && u.href.startsWith(self.registration.scope);
  if (req.mode === 'navigate' && mine) {
    // 첫 화면: 새것을 먼저 찾고, 3초 안에 안 오면 보관해 둔 것으로 연다.
    const home = self.registration.scope;
    const net = fetch(req).then((res) => { if (res.ok) { const c = res.clone(); e.waitUntil(caches.open(BOX).then((b) => b.put(home, c))); } return res; });
    e.waitUntil(net.catch(() => {}));
    e.respondWith((async () => {
      const late = new Promise((r) => setTimeout(r, 3000));
      const first = await Promise.race([net.catch(() => null), late]);
      if (first) return first;
      return (await caches.match(home, { cacheName: BOX })) || net;
    })());
    return;
  }
  const lib = u.href === LIB;
  if (!lib && !(mine && (/^\?v=\d+$/.test(u.search) || u.pathname.includes('/img/')))) return;
  e.respondWith((async () => {
    const hit = await caches.match(req, { cacheName: BOX });
    const fresh = () => fetch(req).then(async (res) => { const c = res.clone(); e.waitUntil(keep(req, c).catch(() => {})); return res; });
    if (!hit) return fresh();
    if (!lib) e.waitUntil(fresh().catch(() => {}));
    return hit;
  })());
});

// 프라이버시: 무엇이 오든 이름과 글 내용은 띄우지 않고 정해진 문구만 보여 준다.
const TEXT = '새 알림이 있어요!';
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { /* 내용이 깨져도 알림은 띄운다 */ }
  e.waitUntil(self.registration.showNotification('우리의기록', {
    body: TEXT,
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
