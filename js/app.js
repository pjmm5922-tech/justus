import { store, photos } from './store.js?v=46';
import { SIDO, KINDS, CONTINENTS, LANDS, TASTES, PLACES, CITY } from './data.js?v=46';
import { MAP_VIEW, MAP_UNITS } from './korea.js?v=46';
import { WORLD_VIEW, WORLD } from './world.js?v=46';

const $app = document.getElementById('app');
const S = () => store.state;
const ui = { boot: true, authMode: 'in', spaceMode: 'new', info: '', form: {}, err: '', toast: '', bucket: { region: '전체', kind: '전체' }, mapScope: '국내', mapSel: '', mapZoom: 1, worldSel: '', worldZoom: 1, mapFocus: false, travelScope: '국내', busy: false };

/* ---------- 도우미 ---------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const dayDiff = (a, b) => Math.round((a - b) / 86400000);
// 받침에 따라 조사 고르기: josa('시윤', '과', '와') → '시윤과'
function josa(word, withBatchim, without) {
  const c = String(word).charCodeAt(String(word).length - 1);
  if (c < 0xac00 || c > 0xd7a3) return word + without;
  const jong = (c - 0xac00) % 28;
  if (withBatchim === '으로' && jong === 8) return word + without;
  return word + (jong ? withBatchim : without);
}
const comma = (n) => n.toLocaleString('ko-KR');
const mdText = (s) => { const d = parseYmd(s); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };
const fullDate = (s) => { const d = parseYmd(s); return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`; };
function ago(ts) {
  const d = dayDiff(today(), new Date(new Date(ts).setHours(0, 0, 0, 0)));
  if (d < 1) return '오늘';
  if (d < 30) return `${d}일 전`;
  if (d < 365) return `${Math.floor(d / 30)}달 전`;
  return `${Math.floor(d / 365)}년 전`;
}
function sourceOf(url) {
  if (!url) return '직접';
  let h = '';
  try { h = new URL(url).hostname; } catch { return '링크'; }
  if (/instagram\.com$/.test(h)) return '인스타';
  if (/tiktok\.com$/.test(h)) return '틱톡';
  if (/youtube\.com$|youtu\.be$/.test(h)) return '유튜브';
  if (/naver\.(com|me)$/.test(h)) return '네이버';
  return '링크';
}
function cleanUrl(raw) {
  let u = (raw || '').trim();
  if (!u) return '';
  const m = u.match(/https?:\/\/\S+/i);
  if (m) u = m[0];
  else if (/^[\w-]+(\.[\w-]+)+/.test(u)) u = 'https://' + u;
  try {
    const p = new URL(u);
    return p.protocol === 'http:' || p.protocol === 'https:' ? p.href : null;
  } catch { return null; }
}
const placeLabel = (it) => (it.region === '해외' ? [it.country || '해외', it.area].filter(Boolean).join(' · ') : [it.region, it.area].filter(Boolean).join(' '));
const bucketItems = () => S().items.filter((i) => i.status === 'bucket');
const doneItems = () => S().items.filter((i) => i.status === 'done').sort((a, b) => (a.record.date < b.record.date ? 1 : -1));
// 기록 도우미: 대표 사진, 몇 박 며칠, 날짜 범위
const coverOf = (rec) => (rec.cover && rec.photos.includes(rec.cover) ? rec.cover : rec.photos[0]);
const tripText = (rec) => (rec.nights > 0 ? `${rec.nights}박 ${rec.nights + 1}일` : '');
function tripDates(rec) {
  if (!(rec.nights > 0)) return fullDate(rec.date);
  const end = parseYmd(rec.date); end.setDate(end.getDate() + rec.nights);
  return `${fullDate(rec.date)} ~ ${end.getMonth() + 1}월 ${end.getDate()}일`;
}
// "안동" → "경북": 적은 글자에 들어 있는 도시 이름 중 가장 긴 것으로 지도 칸을 고른다.
const CITY_KEYS = Object.entries(CITY).flatMap(([sido, names]) => names.map((n) => [n, sido])).sort((a, b) => b[0].length - a[0].length);
function guessSido(text) {
  const t = (text || '').replace(/\s/g, '');
  if (t.length < 2) return '';
  const hit = CITY_KEYS.find(([n]) => t.includes(n));
  return hit ? hit[1] : '';
}
// 지도 단위(시·군). 광역시·특별시·세종은 통째로 하나다.
const UNIT = Object.fromEntries(MAP_UNITS.map((u) => [u.k, u]));
const METRO = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종'];
const ALIAS = { 황리단길: '경주', 분당: '성남', 판교: '성남', 일산: '고양', 동탄: '화성', 안면도: '태안', 마산: '창원', 진해: '창원', 애월: '제주', 협재: '제주', 우도: '제주', 성산: '서귀포', 중문: '서귀포', 울릉도: '울릉', 독도: '울릉' };
const unitsOf = (sido) => MAP_UNITS.filter((u) => u.s === sido);
function guessUnit(sido, text) {
  if (METRO.includes(sido)) return sido;
  const t = (text || '').replace(/\s/g, '');
  const list = unitsOf(sido).slice().sort((a, b) => b.n.length - a.n.length);
  const direct = list.find((u) => t.includes(u.n) && !(u.n === '제주' && /서귀포/.test(t)));
  const alias = Object.keys(ALIAS).find((a) => t.includes(a) && list.some((u) => u.n === ALIAS[a]));
  if (alias && !(direct && direct.n !== sido)) return list.find((u) => u.n === ALIAS[alias]).k;
  return direct ? direct.k : '';
}
function unitKey(it) {
  if (it.region === '해외' || it.casual) return '';
  if (METRO.includes(it.region)) return it.region;
  if (it.sgg && UNIT[it.sgg] && UNIT[it.sgg].s === it.region) return it.sgg;
  // 고른 시·도 안에서 못 찾으면, 적어 둔 도시 이름으로 전국에서 찾는다. (예: 경북으로 골랐지만 "여수"라고 적은 기록)
  return guessUnit(it.region, `${it.area || ''} ${it.title}`) || guessAnywhere(it.area) || guessAnywhere(it.title);
}
function guessAnywhere(text) {
  const t = (text || '').replace(/\s/g, '');
  if (t.length < 2) return '';
  const hits = MAP_UNITS.filter((u) => t.includes(u.n)).sort((x, y) => y.n.length - x.n.length);
  if (!hits.length) {
    const a = Object.keys(ALIAS).find((k) => t.includes(k));
    const viaAlias = a ? MAP_UNITS.filter((u) => u.n === ALIAS[a]) : [];
    return viaAlias.length === 1 ? viaAlias[0].k : '';
  }
  const best = hits.filter((u) => u.n.length === hits[0].n.length);
  return best.length === 1 ? best[0].k : '';
}
const unitHint = (f) => {
  if (METRO.includes(f.region)) return `지도에서는 ${f.region} 모양에 채워져요.`;
  if (f.sgg && UNIT[f.sgg]) return `지도에서는 ${UNIT[f.sgg].n} 모양에 채워져요.`;
  return (f.area || '').trim() ? '아래에서 시·군을 직접 골라 주세요.' : '도시 이름을 적으면 지도에서 알아서 찾아요. 예: 안동';
};
const sggOptions = (f) => `<option value="">시·군 고르기</option>${unitsOf(f.region).map((u) => `<option value="${esc(u.k)}"${u.k === f.sgg ? ' selected' : ''}>${esc(u.n)}</option>`).join('')}`;
const cityHint = (text, region) => {
  if (!(text || '').trim()) return '도시 이름을 적으면 지도 칸을 알아서 골라요. 예: 안동 → 경북';
  return guessSido(text) ? `지도에서는 ${region} 칸에 채워져요.` : '아래에서 지도 칸을 직접 골라 주세요.';
};
const findItem = (id) => S().items.find((i) => i.id === id);
const me = () => S().settings.me;
const nameOf = (uid) => { const s = S().settings; const i = s.ids.indexOf(uid); return i >= 0 ? s.names[i] : '알 수 없음'; };
const isWarm = (uid) => uid !== S().settings.ids[0];
const lastRegion = { get: () => localStorage.getItem('uri.lastRegion') || '부산', set: (v) => localStorage.setItem('uri.lastRegion', v) };

const I = {
  svg: (p, size = 22, sw = 2) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`,
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  bucket: '<path d="M6 4h12v16l-6-4-6 4z"/>',
  chat: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 3.5V17A2.5 2.5 0 0 1 4 14.5z"/>',
  send: '<path d="M5 12h13"/><path d="M12 5l7 7-7 7"/>',
  camera: '<rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="12" cy="13.5" r="3.5"/><path d="M8 7l1.5-3h5L16 7"/>',
  map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
  bag: '<rect x="4" y="8" width="16" height="12" rx="2"/><path d="M9 8V5h6v3"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16"/>',
  memo: '<path d="M6 4h9l4 4v12H6z"/><path d="M9 12h7M9 16h5"/>',
  next: '<path d="M9 6l6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  bell: '<path d="M6 16V11a6 6 0 0112 0v5l2 2H4z"/><path d="M10 21h4"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  list: '<path d="M4 7l2 2 3-3M4 15l2 2 3-3M13 8h7M13 16h7"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  heart: '<path d="M12 20s-7-4.6-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.4-7 10-7 10z"/>',
  out: '<path d="M14 5h5v5M19 5l-8 8M11 6H6a1 1 0 00-1 1v11a1 1 0 001 1h11a1 1 0 001-1v-5"/>',
  pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
};
const flag = (done, size = 22) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${done ? '#E8703A' : '#FFFFFF'}" stroke="${done ? '#B4491A' : '#2F3E4E'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 5h11l-2 4 2 4H6z"/><path d="M6 21V4" fill="none"/></svg>`;

/* ---------- 길 찾기(화면 전환) ---------- */
const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return ''; } };
function route() {
  const [name = 'home', arg = ''] = location.hash.replace(/^#\/?/, '').split('/');
  return { name: name || 'home', arg: safeDecode(arg) };
}
const go = (path) => { if (location.hash === '#/' + path) onRoute(); else location.hash = '#/' + path; };

/* ---------- Face ID · 지문 잠금 (이 폰에만 적용되는 화면 잠금) ---------- */
const b64 = {
  enc: (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  dec: (str) => Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)),
};
const bio = {
  can: false,
  open: false,
  hiddenAt: 0,
  get id() { return localStorage.getItem('uri.bio'); },
  locked() { return !!store.user && !!this.id && !this.open; },
  async check() {
    try { this.can = !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); }
    catch { this.can = false; }
  },
  async enable() {
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: '우리의기록', id: location.hostname },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: '우리의기록 잠금', displayName: '우리의기록 잠금' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      attestation: 'none',
      timeout: 60000,
    } });
    localStorage.setItem('uri.bio', b64.enc(cred.rawId));
    this.open = true;
  },
  disable() { localStorage.removeItem('uri.bio'); },
  async unlock() {
    await navigator.credentials.get({ publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rpId: location.hostname,
      allowCredentials: [{ type: 'public-key', id: b64.dec(this.id) }],
      userVerification: 'required',
      timeout: 60000,
    } });
    this.open = true;
  },
};

/* ---------- 알림 (앱을 닫아도 울리는 알림) ---------- */
const push = {
  can: 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
  on: false,
  get denied() { return this.can && Notification.permission === 'denied'; },
  async check() {
    if (!this.can || Notification.permission !== 'granted') return;
    try {
      const reg = await navigator.serviceWorker.register('sw.js');
      this.on = !!(await reg.pushManager.getSubscription());
    } catch { this.on = false; }
  },
  async enable() {
    if ((await Notification.requestPermission()) !== 'granted') throw new Error('URI_PUSH_DENIED');
    await navigator.serviceWorker.register('sw.js');
    const reg = await navigator.serviceWorker.ready;
    const { publicKey } = await store.fn('key');
    const pad4 = '='.repeat((4 - (publicKey.length % 4)) % 4);
    const raw = atob((publicKey + pad4).replace(/-/g, '+').replace(/_/g, '/'));
    const old = await reg.pushManager.getSubscription();
    if (old) await old.unsubscribe();
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)) });
    await store.fn('subscribe', { sub: sub.toJSON() });
    this.on = true;
  },
  async disable() {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && (await reg.pushManager.getSubscription());
    if (sub) { await store.fn('unsubscribe', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
    this.on = false;
  },
};
// 상대방 폰에 알림을 보낸다. 실패해도 저장에는 영향이 없게 조용히 넘긴다.
// 잠금 화면에서 옆 사람이 볼 수 있으니 글 내용은 아예 보내지 않는다.
const PING = '새 알림이 있어요!';
function ping(kind) {
  if (!S().settings || S().settings.alone) return;
  store.fn('send', { kind, text: PING }).catch(() => {});
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (e) => {
    const p = e.data && typeof e.data.go === 'string' ? e.data.go.replace(/[^a-z0-9/_-]/gi, '') : '';
    if (p) go(p);
  });
}

const MAX_PHOTOS = 5; // 좋은 사진만 골라 담는다. 전에 더 많이 올린 기록은 그대로 둔다.
const views = {};
const NAV = [['home', '홈', I.home], ['bucket', '버킷', I.bucket], null, ['map', '지도', I.map], ['chat', '대화', I.chat]];
const nav = (cur) => `<nav class="nav" aria-label="주 메뉴">${NAV.map((n) => {
  if (!n) return `<button class="fab" data-act="quick" aria-label="새로 만들기">${I.svg(I.plus, 26, 2.4)}</button>`;
  const [k, label, ic] = n;
  return `<a href="#/${k}" class="${k === cur ? 'on' : ''}"${k === cur ? ' aria-current="page"' : ''}>${I.svg(ic, 24, k === cur ? 2.1 : 1.7)}<span>${label}</span>${k === 'chat' && k !== cur && unread() ? '<span class="dot" aria-label="새 메시지"></span>' : ''}</a>`;
}).join('')}</nav>`;
const backBar = (title, backTo, right = '') => `<div class="row"><a class="iconbtn" href="#/${backTo}" aria-label="뒤로">${I.svg(I.back)}</a><div class="h2 grow">${esc(title)}</div>${right}</div>`;

/* ---------- 화면 그리기와 전환 ---------- */
const DEPTH = { cal: 1, memos: 1, event: 2, memo: 2, chat: 0, home: 0, bucket: 0, records: 0, map: 0, travel: 0, settings: 1, add: 1, item: 1, write: 2, search: 1, keeps: 1, year: 1, join: 1 };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const buzz = (ms = 8) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch { /* 지원 안 함 */ } };
const scrollMemo = {};
let lastKey = '';
let lastName = '';
let lastDepth = 0;
let entering = '';

function onRoute() {
  const r = route();
  ui.err = '';
  const key = r.name + '/' + r.arg;
  const changed = key !== lastKey;
  if (!changed) { render(); return; }
  const sc = $app.querySelector('.scroll');
  if (sc && lastKey) scrollMemo[lastKey] = sc.scrollTop;
  const from = lastDepth;
  const to = r.arg && r.name === 'add' ? 2 : DEPTH[r.name] ?? 0;
  const dir = !lastName ? 'tab' : to > from ? 'forward' : to < from ? 'back' : 'tab';
  initForm(r);
  lastKey = key;
  lastName = r.name;
  lastDepth = to;
  const draw = () => {
    if (key !== lastKey) return; // 그 사이 다른 화면으로 옮겼으면 그쪽이 그린다
    entering = dir;
    render();
    entering = '';
    const sc2 = $app.querySelector('.scroll');
    if (sc2) sc2.scrollTop = r.name === 'chat' ? sc2.scrollHeight : dir === 'forward' ? 0 : scrollMemo[key] || 0;
  };
  if (document.startViewTransition && !calm() && !ui.boot) {
    document.documentElement.dataset.dir = dir;
    const vt = document.startViewTransition(draw);
    // 빠르게 연달아 이동하면 앞 전환이 건너뛰어진다. 오류가 아니므로 조용히 넘긴다.
    [vt.ready, vt.finished, vt.updateCallbackDone].forEach((p) => p && p.catch(() => {}));
  } else draw();
}
function render() {
  const r = route();
  let html;
  if (ui.boot) html = '<div class="scroll" role="status" aria-label="불러오는 중이에요"><div class="sk" style="height:24px;width:40%"></div><div class="sk" style="height:64px;width:80%"></div><div class="sk hero"></div><div class="sk" style="height:64px"></div><div class="sk" style="height:96px"></div></div>';
  else if (!store.user) html = views.auth();
  else if (bio.locked()) html = views.lock();
  else if (!store.agreedTo(POLICY)) html = views.agree();
  else if (!S().settings) html = views.space();
  else html = (views[r.name] || views.home)(r.arg);
  const sc = $app.querySelector('.scroll');
  const keep = sc && $app.dataset.view === r.name ? sc.scrollTop : 0;
  const wasChat = $app.dataset.view === 'chat';
  const mw = $app.querySelector('.mapwrap');
  const keepMap = mw && $app.dataset.view === r.name ? [mw.scrollLeft, mw.scrollTop] : null;
  $app.innerHTML = `<div class="screen${entering ? ' enter-' + entering : ''}">${html}</div>`;
  $app.dataset.view = r.name;
  draftSave();
  const sc2 = $app.querySelector('.scroll');
  if (sc2) sc2.scrollTop = keep;
  if (sc2 && r.name === 'chat' && store.user && S().settings) {
    const box = document.getElementById('chatlist');
    if (box) box.parts = chatParts();
    const typed = $app.querySelector('.chatbar input[name=text]');
    if (typed && ui.form.text) typed.value = ui.form.text; // 다시 그려도 쓰던 글은 남긴다
    if (!wasChat) chatStick = true;
    if (chatStick) sc2.scrollTop = sc2.scrollHeight;
    bindChat(box && sc2);
    markSeen();
  } else bindChat(null);
  const mw2 = $app.querySelector('.mapwrap');
  if (mw2 && ui.mapFocus) {
    const world = mw2.classList.contains('world');
    const u = world ? NATION[ui.worldSel] : UNIT[ui.mapSel];
    const view = world ? WORLD_VIEW : MAP_VIEW;
    const k = mw2.scrollWidth / view[0];
    const [cx, cy] = u ? u.c : [view[0] / 2, view[1] / 2];
    mw2.scrollLeft = cx * k - mw2.clientWidth / 2;
    mw2.scrollTop = cy * k - mw2.clientHeight / 2;
    ui.mapFocus = false;
  } else if (mw2 && keepMap) { mw2.scrollLeft = keepMap[0]; mw2.scrollTop = keepMap[1]; }
  hydratePhotos($app);
  if (entering === 'tab' && !calm()) countUp();
}
// 이미 받아 둔 사진은 그 자리에서 바로 넣어 깜빡임을 없애고, 처음 받는 사진은 부드럽게 띄운다.
function hydratePhotos(root) {
  root.querySelectorAll('[data-photo]').forEach((img) => {
    const svgImg = img.tagName.toLowerCase() === 'image';
    const put = (u) => { if (svgImg) img.setAttribute('href', u); else img.src = u; };
    const ready = photos.cached(img.dataset.photo);
    if (ready) { put(ready); return; }
    img.classList.add('ld');
    photos.url(img.dataset.photo).then((u) => {
      if (!u) return;
      if (!svgImg) img.addEventListener('load', () => img.classList.remove('ld'), { once: true });
      put(u);
      if (svgImg) img.classList.remove('ld');
    });
  });
}
function countUp() {
  $app.querySelectorAll('[data-count]').forEach((el) => {
    const end = Number(el.dataset.count);
    if (!(end > 0)) return;
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / 700);
      el.textContent = comma(Math.round(end * (1 - Math.pow(1 - p, 3))));
      if (p < 1 && el.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/* ---------- 알림 · 확인 창 · 사진 크게 보기 (화면을 다시 그려도 사라지지 않게 따로 띄운다) ---------- */
let toastTimer;
function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = msg;
  requestAnimationFrame(() => el.classList.add('show'));
  buzz();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}
function ask({ title, body = '', ok = '확인', danger = false }) {
  return new Promise((resolve) => {
    const back = document.activeElement;
    const el = document.createElement('div');
    el.className = 'sheetwrap';
    el.innerHTML = `<div class="sheet" role="alertdialog" aria-modal="true" aria-labelledby="sheet-t" aria-describedby="sheet-b">
      <div class="grab" aria-hidden="true"></div>
      <div class="h2" id="sheet-t" style="font-size:18px;line-height:26px">${esc(title)}</div>
      <div class="body" id="sheet-b">${esc(body)}</div>
      <button class="btn${danger ? ' dangerbtn' : ''}" data-ok>${esc(ok)}</button>
      <button class="btn light" data-no>취소</button>
    </div>`;
    const close = (v) => {
      document.removeEventListener('keydown', onKey);
      el.classList.remove('show');
      setTimeout(() => el.remove(), calm() ? 0 : 220);
      if (back && back.isConnected) back.focus();
      resolve(v);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') close(false);
      if (e.key === 'Tab') {
        const btns = [...el.querySelectorAll('button')];
        const i = btns.indexOf(document.activeElement);
        e.preventDefault();
        btns[(i + (e.shiftKey ? btns.length - 1 : 1)) % btns.length].focus();
      }
    };
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('[data-no]')) close(false);
      else if (e.target.closest('[data-ok]')) { buzz(12); close(true); }
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    el.querySelector('[data-no]').focus();
  });
}
// 가운데 + 버튼: 새로 만들 것을 고르는 창
function quickSheet() {
  const back = document.activeElement;
  const el = document.createElement('div');
  el.className = 'sheetwrap';
  const rows = [['write', I.camera, '데이트 기록하기', '다녀온 곳에 사진과 한 줄'], ['add', I.bucket, '가고 싶은 곳 담기', '인스타·틱톡 링크'], ['event/' + ymd(new Date()), I.cal, '일정 추가', '캘린더에 넣기'], ['memo/new', I.memo, '메모 쓰기', '둘이 같이 쓰는 메모']];
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="새로 만들기">
    <div class="grab" aria-hidden="true"></div>
    ${rows.map(([to, ic, t, d]) => `<a class="qrow" href="#/${to}"><span class="lead">${I.svg(ic, 22, 1.7)}</span><span class="col grow" style="gap:0"><b>${t}</b><span class="sub">${d}</span></span>${I.svg(I.next, 18)}</a>`).join('')}
    <button class="btn light" data-no>닫기</button>
  </div>`;
  const close = () => {
    document.removeEventListener('keydown', onKey);
    el.classList.remove('show');
    setTimeout(() => el.remove(), calm() ? 0 : 220);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') { close(); if (back && back.isConnected) back.focus(); }
    if (e.key === 'Tab') {
      const f = [...el.querySelectorAll('a,button')];
      const i = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
    }
  };
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-no]') || e.target.closest('a')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  el.querySelector('a').focus();
}
function viewPhotos(ids, index, caps) {
  const back = document.activeElement;
  const el = document.createElement('div');
  el.className = 'viewer';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', '사진 크게 보기');
  el.innerHTML = `<div class="vrow">${ids.map((p, i) => `<div class="vcell"><img data-photo="${p}" alt="사진 ${i + 1}"></div>`).join('')}</div>
    <div class="vtop"><div class="vcount" aria-live="polite">${index + 1} / ${ids.length}</div><button class="iconbtn" data-close aria-label="닫기">${I.svg(I.x, 20, 2.2)}</button></div>${caps ? '<a class="vcap"></a>' : ''}`;
  const row = el.querySelector('.vrow');
  const cells = [...row.children];
  // 보고 있는 사진과 그 앞뒤만 받아 온다. (앨범은 사진이 많다)
  const show = (i) => {
    for (let k = i - 1; k <= i + 2; k++) { const c = cells[k]; if (c && !c.dataset.h) { c.dataset.h = '1'; hydratePhotos(c); } }
    el.querySelector('.vcount').textContent = `${i + 1} / ${ids.length}`;
    const cap = caps && caps[i];
    const box = el.querySelector('.vcap');
    if (box && cap) { box.href = '#/item/' + cap.id; box.innerHTML = `<b>${esc(cap.t)}</b><span>${esc(cap.s)} · 눌러서 기록 보기</span>`; }
  };
  const close = () => {
    document.removeEventListener('keydown', onKey);
    el.classList.remove('show');
    setTimeout(() => el.remove(), calm() ? 0 : 200);
    if (back && back.isConnected) back.focus();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight') row.scrollBy({ left: row.clientWidth, behavior: 'smooth' });
    if (e.key === 'ArrowLeft') row.scrollBy({ left: -row.clientWidth, behavior: 'smooth' });
    if (e.key === 'Tab') { e.preventDefault(); el.querySelector('[data-close]').focus(); }
  };
  el.addEventListener('click', (e) => { if (e.target.closest('[data-close]') || e.target.closest('.vcap') || e.target.classList.contains('vcell')) close(); });
  let cur = index;
  row.addEventListener('scroll', () => {
    const i = Math.max(0, Math.min(ids.length - 1, Math.round(row.scrollLeft / row.clientWidth)));
    if (i !== cur) { cur = i; show(i); }
  }, { passive: true });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(el);
  show(index);
  row.scrollLeft = row.clientWidth * index;
  requestAnimationFrame(() => el.classList.add('show'));
  el.querySelector('[data-close]').focus();
}

// 쓰다 만 글을 폰에 적어 두었다가, 같은 화면을 다시 열면 불러온다. (저장하거나 버리면 지운다)
const DRAFT = 'uri.draft';
const DRAFT_ON = ['add', 'write', 'memo', 'event'];
const draft = { key: '', base: '', timer: 0, restored: false, shared: false };
const draftKeyOf = (r) => (r.name === 'event' && !String(r.arg || '').startsWith('cal-') ? 'event/new' : `${r.name}/${r.arg || ''}`);
function draftSave() {
  if (!draft.key) return;
  clearTimeout(draft.timer);
  draft.timer = setTimeout(() => {
    if (!draft.key || !store.user || draftKeyOf(route()) !== draft.key) return;
    try {
      const now = JSON.stringify(ui.form);
      if (now === draft.base) return; // 아직 아무것도 안 썼다
      localStorage.setItem(DRAFT, JSON.stringify({ uid: store.user.id, key: draft.key, at: Date.now(), form: ui.form }));
    } catch { /* 저장 공간이 없으면 건너뛴다 */ }
  }, 400);
}
function draftClear() {
  clearTimeout(draft.timer);
  draft.key = ''; draft.restored = false;
  localStorage.removeItem(DRAFT);
}
function draftLoad(r) {
  clearTimeout(draft.timer);
  draft.key = ''; draft.restored = false;
  if (!store.user || !S().settings || !DRAFT_ON.includes(r.name)) return;
  draft.key = draftKeyOf(r);
  draft.base = JSON.stringify(ui.form);
  if (draft.shared) return; // 방금 공유로 넘어온 링크가 먼저다
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT) || 'null');
    if (!d || d.uid !== store.user.id || d.key !== draft.key || Date.now() - d.at > 14 * 86400000 || !d.form) return;
    ui.form = { ...ui.form, ...d.form };
    draft.restored = true;
  } catch { /* 깨진 내용이면 무시 */ }
}
const draftBar = () => (draft.restored ? '<div class="draftbar"><span>쓰던 글을 불러왔어요.</span><button type="button" class="pill" data-act="draft-drop">새로 쓰기</button></div>' : '');

function initForm(r) {
  draft.shared = false;
  initFormInner(r);
  draftLoad(r);
}
function initFormInner(r) {
  const s = store.user ? S().settings : null;
  const last = lastRegion.get();
  if (!s) {
    ui.form = { ...ui.form };
  } else if (r.name === 'add') {
    const shared = sessionStorage.getItem('uri.share') || '';
    draft.shared = !!shared;
    sessionStorage.removeItem('uri.share');
    const sharedText = shared ? sessionStorage.getItem('uri.shareText') || '' : '';
    sessionStorage.removeItem('uri.shareText');
    const it = r.arg ? findItem(r.arg) : null;
    ui.form = it
      ? { url: it.url || '', title: it.title, region: it.region, area: it.area || '', sgg: unitKey(it), continent: it.continent || '아시아', country: it.country || '', kind: it.kind, note: it.note || '', info: '' }
      : { url: shared, title: '', region: last, area: '', sgg: guessUnit(last, ''), continent: '아시아', country: '', kind: '맛집', note: '', info: sharedText };
    ui.linkNote = '';
    if (!it && sharedText) { const got = fillFromInfo(sharedText); if (got.length) setTimeout(() => toast(`같이 온 글에서 ${got.join('·')} 칸을 채웠어요`), 400); }
    if (!it && shared) setTimeout(lookupLink, 0);
  } else if (r.name === 'event') {
    const it = r.arg.startsWith('cal-') ? findItem(r.arg) : null;
    const day = /^\d{4}-\d{2}-\d{2}$/.test(r.arg) ? r.arg : ymd(new Date());
    ui.form = it ? { title: it.title, date: it.date, time: it.time || '', note: it.note || '' } : { title: '', date: day, time: '', note: '' };
  } else if (r.name === 'memo') {
    const it = findItem(r.arg);
    ui.form = it ? { title: it.title, text: it.text || '' } : { title: '', text: '' };
  } else if (r.name === 'write') {
    const it = r.arg ? findItem(r.arg) : null;
    const rec = it && it.record;
    ui.form = {
      title: it ? it.title : '', region: it ? it.region : last, area: it ? it.area || '' : '', sgg: it ? unitKey(it) : guessUnit(last, ''),
      continent: (it && it.continent) || '아시아', country: (it && it.country) || '', kind: it ? it.kind : '여행',
      date: rec ? rec.date : ymd(today()), nights: String(rec ? rec.nights || 0 : 0), line: rec ? rec.line : '',
      photos: rec ? rec.photos.slice() : [], cover: rec ? coverOf(rec) || '' : '', orig: rec ? rec.photos.slice() : [], casual: !!(it && it.casual),
    };
  } else if (r.name === 'item') {
    ui.form = { comment: '' };
  } else if (r.name === 'join') {
    ui.form = { code: '', name: s.myName };
  } else if (r.name === 'search') {
    ui.form = { q: ui.searchQ || '' };
    setTimeout(searchChat, 0);
  } else if (r.name === 'settings' && s) {
    ui.form = { name: s.myName, start: s.start };
  } else {
    ui.form = {};
  }
}

/* ---------- 처음 설정 · 잠금 ---------- */
const privacyCard = () => `
  <div class="card">
    <div class="h2" style="margin-bottom:8px">우리 둘만 보는 공간</div>
    <div class="checks">
      <div>${I.svg(I.check, 18, 2.4)}<span>기록과 사진은 두 사람 계정으로만 열려요</span></div>
      <div>${I.svg(I.check, 18, 2.4)}<span>공개되거나 검색되지 않아요</span></div>
      <div>${I.svg(I.check, 18, 2.4)}<span>언제든 내려받거나 지울 수 있어요</span></div>
    </div>
  </div>`;
const inviteCard = () => `
  <div class="card col" style="gap:8px">
    <div class="h2">애인을 초대해 주세요</div>
    <div class="body">애인이 가입한 뒤 "초대 코드로 들어가기"에 아래 코드를 넣으면 두 계정이 연결돼요.</div>
    <div class="between"><div class="num" style="font-size:22px;font-weight:700;letter-spacing:2px">${esc(S().settings.code)}</div><button class="btn sm light" data-act="copy-code">코드 복사</button></div>
    <a class="btn text" href="#/join" style="align-self:flex-start;padding-left:0">애인이 이미 공간을 만들었나요? 초대 코드로 들어가기</a>
  </div>`;

/* ---------- 개인정보 안내 (가입할 때 동의를 받는다) ---------- */
const POLICY = 1; // 안내문 내용이 바뀌면 숫자를 올린다. 그러면 모두에게 다시 확인을 받는다.
const POLICY_TEXT = [
  ['이 앱은', '개인이 만들어 가까운 사람들과 써 보는 시험판이에요. 회사가 운영하는 서비스가 아니에요.'],
  ['모으는 것', '이메일 주소와 비밀번호(비밀번호는 알아볼 수 없게 바뀌어 저장돼요), 앱 안에서 쓰는 이름, 사귀기 시작한 날, 두 사람이 직접 올린 기록·사진·일정·메모·대화, 알림을 켰다면 그 폰으로 알림을 보내는 데 필요한 주소.'],
  ['쓰는 곳', '로그인하고, 두 사람의 기록을 보여 주고, 알림을 보내는 데에만 써요. 광고나 분석에 쓰지 않고, 다른 곳에 넘기거나 팔지 않아요.'],
  ['저장되는 곳', '자료는 이 앱을 만든 사람이 관리하는 인터넷 보관소(Supabase라는 클라우드 서비스)에 저장돼요. 글과 사진을 만든 사람도 못 보게 따로 잠근 것은 아니어서, 만든 사람은 관리 화면에서 내용을 볼 수 있는 위치에 있어요. 고장을 고쳐 달라고 직접 부탁받은 경우가 아니면 열어 보지 않아요.'],
  ['누가 볼 수 있나', '연결된 두 사람의 계정만 볼 수 있어요. 다른 커플은 볼 수 없게 막혀 있어요.'],
  ['지우는 방법', '설정에서 "모든 기록 지우기"를 누르면 버킷리스트·기록·사진·일정·메모·간직한 말이 지워져요. 대화는 내가 보낸 메시지를 하나씩 지울 수 있어요. "계정 탈퇴"를 누르면 계정이 지워지고, 두 사람이 모두 탈퇴하면 남은 기록과 대화도 함께 지워져요. 한 사람만 탈퇴하면 함께 쓴 기록은 남은 사람에게 그대로 남아요.'],
  ['알아 둘 점', '시험판이라 예고 없이 멈추거나 자료가 사라질 수 있어요. 소중한 기록은 설정의 "자료 내려받기"로 가끔 받아 두세요. 만 14세 미만은 쓸 수 없어요.'],
  ['문의', '이 앱을 알려 준 사람에게 말해 주세요.'],
];
const policyHtml = () => POLICY_TEXT.map(([t, b]) => `<div class="pol"><b>${t}</b><p>${b}</p></div>`).join('');
function policySheet() {
  const back = document.activeElement;
  const el = document.createElement('div');
  el.className = 'sheetwrap';
  el.innerHTML = `<div class="sheet tall" role="dialog" aria-modal="true" aria-labelledby="pol-t">
    <div class="grab" aria-hidden="true"></div>
    <div class="h2" id="pol-t">개인정보 안내</div>
    <div class="polscroll" tabindex="0">${policyHtml()}</div>
    <button class="btn light" data-no>닫기</button>
  </div>`;
  const close = () => {
    document.removeEventListener('keydown', onKey);
    el.classList.remove('show');
    setTimeout(() => el.remove(), calm() ? 0 : 220);
    if (back && back.isConnected) back.focus();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); if (e.key === 'Tab') { e.preventDefault(); el.querySelector('[data-no]').focus(); } };
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-no]')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  el.querySelector('[data-no]').focus();
}
// 이미 가입한 사람도 한 번은 안내를 읽고 확인해야 들어갈 수 있다.
views.agree = () => `<div class="scroll">
    <div class="col"><h1 class="h1 s">개인정보 안내</h1><div class="sub">쓰기 전에 한 번만 읽고 확인해 주세요.</div></div>
    <div class="card col" style="gap:14px">${policyHtml()}</div>
    ${ui.err ? `<div class="err" role="alert">${esc(ui.err)}</div>` : ''}
    <button class="btn" data-act="agree">읽었고 동의해요</button>
    <button class="btn text" data-act="logout" style="align-self:center">동의하지 않고 로그아웃</button>
  </div>`;

const codeField = '<label class="field"><span>확인 코드</span><input class="input" name="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="메일로 받은 숫자"></label>';
views.auth = () => {
  const f = ui.form;
  const m = ui.authMode;
  const up = m === 'up';
  const head = (sub) => `<img class="hero" src="img/room.png" alt="소파에 나란히 앉은 고양이와 곰">
    <div class="col"><h1 class="h1">우리의기록</h1><div class="sub">${sub}</div></div>`;
  const msgs = `${ui.info ? `<div class="note" role="status">${esc(ui.info)}</div>` : ''}${ui.err ? `<div class="err" role="alert">${esc(ui.err)}</div>` : ''}`;
  const emailField = `<label class="field"><span>이메일</span><input class="input" type="email" name="email" value="${esc(f.email || '')}" autocomplete="email" inputmode="email" placeholder="name@example.com"></label>`;
  if (m === 'reset') return `<div class="scroll">
    ${head('가입한 이메일을 적으면 확인 코드를 보내 드려요.')}
    <form data-form="reset" class="col" style="gap:12px" novalidate>${emailField}${msgs}<button class="btn" type="submit">확인 코드 받기</button></form>
    <button class="btn text" data-act="auth-go" data-arg="in" style="align-self:center">로그인으로 돌아가기</button>
  </div>`;
  if (m === 'reset2') return `<div class="scroll">
    ${head(`${esc(f.email || '')} 로 보낸 확인 코드와 새 비밀번호를 적어 주세요.`)}
    <form data-form="reset2" class="col" style="gap:12px" novalidate>
      ${codeField}
      <label class="field"><span>새 비밀번호</span><input class="input" type="password" name="pass" autocomplete="new-password" placeholder="8글자 이상"></label>
      ${msgs}<button class="btn" type="submit">비밀번호 바꾸기</button>
    </form>
    <button class="btn text" data-act="auth-go" data-arg="reset" style="align-self:center">코드 다시 받기</button>
  </div>`;
  return `<div class="scroll">
    ${head(up ? '처음이면 계정을 하나 만들어요. 두 사람이 각자 만들어요.' : '로그인하면 우리 기록이 열려요.')}
    ${privacyCard()}
    <form data-form="auth" class="col" style="gap:12px" novalidate>
      ${emailField}
      <label class="field"><span>비밀번호</span><input class="input" type="password" name="pass" autocomplete="${up ? 'new-password' : 'current-password'}" placeholder="${up ? '8글자 이상' : '비밀번호'}"></label>
      ${up ? `<div class="agree"><label><input type="checkbox" name="agree"${f.agree ? ' checked' : ''}><span>개인정보 안내를 읽었고 동의해요 (필수)</span></label><button type="button" class="pill" data-act="policy">안내 보기</button></div>` : ''}
      ${msgs}
      <button class="btn" type="submit">${up ? '가입하기' : '로그인'}</button>
    </form>
    <button class="btn text" data-act="auth-mode" style="align-self:center">${up ? '이미 계정이 있어요 · 로그인' : '처음이에요 · 가입하기'}</button>
    ${up ? '' : '<button class="btn text" data-act="auth-go" data-arg="reset" style="align-self:center">비밀번호를 잊었어요</button>'}
  </div>`;
};

views.lock = () => `<div class="scroll">
    <img class="hero" src="img/room.png" alt="소파에 나란히 앉은 고양이와 곰">
    <div class="col"><h1 class="h1">우리의기록</h1><div class="sub">잠겨 있어요. 이 폰의 Face ID나 지문으로 확인하면 열려요.</div></div>
    ${ui.err ? `<div class="err" role="alert">${esc(ui.err)}</div>` : ''}
    <button class="btn" data-act="bio-unlock">${I.svg(I.lock, 18)}Face ID · 지문으로 열기</button>
    <button class="btn text" data-act="bio-fallback" style="align-self:center">비밀번호로 다시 로그인</button>
  </div>`;

// 초대 코드 잠금이 풀리는 시각(잠겨 있지 않으면 0)
const joinLock = () => { const t = Number(sessionStorage.getItem('uri.joinLock') || 0); return t > Date.now() ? t : 0; };
// 실수로 공간을 따로 만든 사람이, 비어 있는 내 공간을 닫고 애인 공간으로 옮겨 간다.
views.join = () => {
  const f = ui.form;
  const lock = joinLock();
  if (!S().settings.alone) return `<div class="scroll">${backBar('초대 코드로 들어가기', 'home')}<div class="empty"><div class="body">이미 두 사람이 연결된 공간이에요.</div></div></div>`;
  return `<div class="scroll">
    ${backBar('초대 코드로 들어가기', 'home')}
    <div class="note">지금 혼자 쓰는 공간을 닫고 애인의 공간으로 들어가요. 이 공간에 기록이나 대화를 이미 남겼다면 옮길 수 없어요.</div>
    ${lock ? `<div class="err" role="alert">초대 코드를 5번 틀려서 잠시 잠겼어요. ${hm(lock)}에 풀려요.</div>` : `<form data-form="rejoin" class="col" style="gap:14px" novalidate>
      <label class="field"><span>초대 코드</span><input class="input" name="code" value="${esc(f.code || '')}" maxlength="10" autocomplete="off" autocapitalize="characters" placeholder="애인에게 받은 10글자"></label>
      <label class="field"><span>내 이름</span><input class="input" name="name" value="${esc(f.name || '')}" maxlength="10" autocomplete="off"></label>
      ${ui.err ? `<div class="err" role="alert">${esc(ui.err)}</div>` : ''}
      <button class="btn" type="submit">애인 공간으로 들어가기</button>
    </form>`}
  </div>`;
};
views.space = () => {
  const f = ui.form;
  const join = ui.spaceMode === 'join';
  const lock = joinLock();
  if (join && lock) return `<div class="scroll">
    <div class="col"><h1 class="h1 s">잠시 잠겼어요</h1><div class="sub">초대 코드를 5번 틀려서 들어가기를 잠갔어요. 다른 사람이 코드를 마구 넣어 보는 걸 막기 위해서예요.</div></div>
    <div class="note">이메일로 본인 확인을 하면 바로 풀려요. 그냥 두어도 ${hm(lock)}에 저절로 풀려요.</div>
    ${ui.unlockSent ? `<form data-form="unlock" class="col" style="gap:12px" novalidate>
      <div class="sub">${esc(store.user.email)} 로 확인 코드를 보냈어요.</div>
      ${codeField}
      ${ui.err ? `<div class="err" role="alert">${esc(ui.err)}</div>` : ''}
      <button class="btn" type="submit">확인하고 잠금 풀기</button>
    </form><button class="btn text" data-act="unlock-send" style="align-self:center">코드 다시 받기</button>`
    : `${ui.err ? `<div class="err" role="alert">${esc(ui.err)}</div>` : ''}<button class="btn" data-act="unlock-send">이메일로 확인 코드 받기</button>`}
    <button class="btn text" data-act="space-mode" data-arg="new" style="align-self:center">새 공간 만들기로 가기</button>
    <button class="btn text" data-act="logout" style="align-self:center">다른 계정으로 로그인</button>
  </div>`;
  return `<div class="scroll">
    <div class="col"><h1 class="h1 s">우리 공간 연결하기</h1><div class="sub">한 사람이 공간을 만들고, 다른 사람은 초대 코드로 들어와요.</div></div>
    ${join ? '' : '<div class="note">애인이 이미 공간을 만들었다면 새로 만들지 말고, 아래에서 "초대 코드로 들어가기"를 눌러 주세요. 둘이 따로 만들면 연결되지 않아요.</div>'}
    <div class="seg"><button class="${join ? '' : 'on'}" data-act="space-mode" data-arg="new" aria-pressed="${!join}">새로 만들기</button><button class="${join ? 'on' : ''}" data-act="space-mode" data-arg="join" aria-pressed="${join}">초대 코드로 들어가기</button></div>
    <form data-form="space" class="col" style="gap:14px" novalidate>
      ${join ? `<label class="field"><span>초대 코드</span><input class="input" name="code" value="${esc(f.code || '')}" maxlength="10" autocomplete="off" autocapitalize="characters" placeholder="애인에게 받은 10글자"></label>` : ''}
      <label class="field"><span>내 이름</span><input class="input" name="name" value="${esc(f.name || '')}" maxlength="10" autocomplete="off" placeholder="예: 시윤"></label>
      ${join ? '' : `<label class="field"><span>사귀기 시작한 날</span><input class="input" type="date" name="start" value="${esc(f.start || '')}" max="${ymd(today())}"></label>`}
      ${ui.err ? `<div class="err" role="alert">${esc(ui.err)}</div>` : ''}
      <button class="btn" type="submit">${join ? '들어가기' : '공간 만들기'}</button>
    </form>
    <button class="btn text" data-act="logout" style="align-self:center">다른 계정으로 로그인</button>
  </div>`;
};

/* ---------- 홈 ---------- */
function together() {
  const s = S().settings;
  const start = parseYmd(s.start);
  const t = today();
  const days = dayDiff(t, start) + 1;
  let n = t.getFullYear() - start.getFullYear();
  let next = new Date(start.getFullYear() + n, start.getMonth(), start.getDate());
  if (next < t) { n += 1; next = new Date(start.getFullYear() + n, start.getMonth(), start.getDate()); }
  if (n === 0) { n = 1; next = new Date(start.getFullYear() + 1, start.getMonth(), start.getDate()); }
  const left = dayDiff(next, t);
  return { days, n, left, next };
}
function reminder() {
  const old = bucketItems().filter((i) => dayDiff(today(), new Date(i.createdAt)) >= 14).sort((a, b) => a.createdAt - b.createdAt);
  if (!old.length) return null;
  return old[Math.floor(dayDiff(today(), new Date(2024, 0, 1)) % old.length)];
}
// 지난 추억 꺼내 보기: 몇 년 전 오늘 → 몇 년 전 이맘때 → 그것도 없으면 한 달 넘은 기록 중 하루에 하나
function lookback() {
  const t = today();
  const list = doneItems().filter((r) => dayDiff(t, parseYmd(r.record.date)) >= 30);
  if (!list.length) return null;
  const info = (r) => {
    const d = parseYmd(r.record.date);
    const y = Math.round(dayDiff(t, d) / 365.25);
    if (y < 1) return null;
    return { y, off: Math.abs(dayDiff(t, new Date(d.getFullYear() + y, d.getMonth(), d.getDate()))) };
  };
  const hit = list.map((r) => [r, info(r)]).filter(([, i]) => i && i.off <= 3).sort((x, y) => x[1].off - y[1].off || x[1].y - y[1].y)[0];
  if (hit) return { it: hit[0], label: `${hit[1].y}년 전 ${hit[1].off === 0 ? '오늘' : '이맘때'}` };
  const withPhoto = list.filter((r) => r.record.photos.length);
  const pool = withPhoto.length ? withPhoto : list;
  const it = pool[Math.floor(dayDiff(t, new Date(2024, 0, 1)) % pool.length)];
  return { it, label: `다시 보는 추억 · ${ago(parseYmd(it.record.date).getTime())}` };
}
views.home = () => {
  const s = S().settings;
  const t = together();
  const rm = reminder();
  const lb = lookback();
  const recs = doneItems().slice(0, 6);
  const wants = bucketItems().sort((x, y) => y.createdAt - x.createdAt).slice(0, 4);
  const today = ymd(new Date());
  const soon = events().filter((e) => e.date >= today).slice(0, 3);
  return `<div class="scroll home">
    <div class="between">
      <div class="couple">${esc(s.names[0])} &amp; ${esc(s.names[1])}</div>
      <div class="row" style="gap:10px"><a class="iconbtn" href="#/search" aria-label="찾기">${I.svg(I.search)}</a><a class="meav" href="#/settings" aria-label="설정 · 둘만 보는 공간"><img src="img/icon-192.png" alt=""></a></div>
    </div>
    <div class="rule" aria-hidden="true"></div>
    <div class="herorow">
      <h1 class="since"><span class="k">함께한 지</span><span class="serif"><span class="num" data-count="${t.days}">${comma(t.days)}</span>일</span><span class="d">${esc(s.start.replace(/-/g, '.'))}부터</span></h1>
      <img src="img/room-cut.png" alt="소파에 나란히 앉은 고양이와 곰">
    </div>
    <a class="line-row" href="#/cal">
      <span class="lead">${I.svg(I.cal, 24, 1.7)}</span><b>${t.n}주년</b><i aria-hidden="true"></i><span class="dd">${t.left === 0 ? '오늘' : 'D-' + t.left}</span><span class="grow"></span>${I.svg(I.next, 18)}
    </a>
    ${s.alone ? inviteCard() : ''}
    ${rm ? `<a class="remind" href="#/item/${rm.id}">
      <div class="bell">${I.svg(I.bell)}</div>
      <div class="col grow" style="gap:2px"><div class="k">예전에 여기 가고 싶어 했어요</div><div class="t">${esc(rm.title)}</div><div class="m">${ago(rm.createdAt)} ${esc(nameOf(rm.by))}님이 담았어요 · ${esc(placeLabel(rm))}</div></div>
      ${I.svg(I.next, 18)}
    </a>` : ''}
    ${lb ? `<a class="lookback${lb.it.record.photos.length ? '' : ' plain'}" href="#/item/${lb.it.id}">
      ${lb.it.record.photos.length ? `<span class="ph"><img data-photo="${coverOf(lb.it.record)}" alt=""></span>` : ''}
      <span class="cap"><span class="k">${esc(lb.label)}</span><span class="t one">${esc(lb.it.title)}</span><span class="m one">${fullDate(lb.it.record.date)}${lb.it.record.line ? ' · ' + esc(lb.it.record.line) : ''}</span></span>
    </a>` : ''}
    ${soon.length ? `<section class="sec"><div class="sechead"><h2>다가오는 일정</h2><a href="#/cal">전체 보기 ${I.svg(I.next, 16)}</a></div>
      ${soon.map((e) => `<a class="plain-row" href="#/event/${e.id}"><span class="dd sm">${dday(e.date)}</span><span class="col grow" style="gap:0;min-width:0"><span class="t one">${esc(e.title)}</span><span class="sub one">${dText(e.date)} · ${timeText(e.time)}</span></span></a>`).join('')}</section>` : ''}
    <section class="sec"><div class="sechead"><h2>우리의 추억</h2><a href="#/records">전체 보기 ${I.svg(I.next, 16)}</a></div>
      ${recs.length ? `<div class="memrow">${recs.map((r) => `<a class="mem" href="#/item/${r.id}"><span class="ph">${r.record.photos.length ? `<img data-photo="${coverOf(r.record)}" alt="">` : I.svg(I.camera, 24, 1.6)}</span><span class="t one">${esc(r.title)}</span><span class="sub one">${mdText(r.record.date)} · ${esc(placeLabel(r))}</span></a>`).join('')}</div>`
        : `<a class="hollow" href="#/write">${I.svg(I.camera, 22, 1.7)}<span>첫 데이트 기록을 남겨 보세요</span></a>`}
    </section>
    <section class="sec"><div class="sechead"><h2>함께 하고 싶은 것</h2><a href="#/bucket">전체 보기 ${I.svg(I.next, 16)}</a></div>
      ${wants.length ? wants.map((w) => `<a class="plain-row" href="#/item/${w.id}"><span class="ring" aria-hidden="true"></span><span class="col grow" style="gap:0;min-width:0"><span class="t one">${esc(w.title)}</span><span class="sub one">${esc(placeLabel(w))} · ${esc(w.kind)}</span></span></a>`).join('')
        : `<a class="hollow" href="#/add">${I.svg(I.plus, 22, 1.7)}<span>가고 싶은 곳을 담아 보세요</span></a>`}
    </section>
    <section class="sec">
      <a class="plain-row" href="#/cal"><span class="lead">${I.svg(I.cal, 22, 1.7)}</span><span class="t grow">캘린더</span>${I.svg(I.next, 18)}</a>
      <a class="plain-row" href="#/memos"><span class="lead">${I.svg(I.memo, 22, 1.7)}</span><span class="t grow">같이 쓰는 메모</span>${I.svg(I.next, 18)}</a>
      <a class="plain-row" href="#/keeps"><span class="lead">${I.svg(I.heart, 22, 1.7)}</span><span class="t grow">간직한 말</span>${I.svg(I.next, 18)}</a>
      <a class="plain-row" href="#/year"><span class="lead">${I.svg(I.list, 22, 1.7)}</span><span class="t grow">한 해 돌아보기</span>${I.svg(I.next, 18)}</a>
    </section>
  </div>${nav('home')}`;
};

/* ---------- 버킷리스트 ---------- */
const chip = (label, on, act, arg) => `<button class="chip${on ? ' on' : ''}" data-act="${act}" data-arg="${esc(arg ?? label)}" aria-pressed="${on}">${esc(label)}</button>`;
const filterRegion = (it) => (it.region === '해외' ? '해외' : it.region);
function itemRow(it) {
  const src = sourceOf(it.url);
  return `<a class="item" href="#/item/${it.id}">
    <div class="badge${src === '틱톡' || src === '직접' ? ' warm' : ''}">${esc(src)}</div>
    <div class="col grow"><div class="t">${esc(it.title)}</div><div class="sub">${esc(placeLabel(it))} · ${esc(it.kind)} · 댓글 ${it.comments.length}</div></div>
    <span style="color:var(--sub)">${I.svg(I.next, 18)}</span>
  </a>`;
}
views.bucket = () => {
  const all = bucketItems().sort((a, b) => b.createdAt - a.createdAt);
  const f = ui.bucket;
  const regions = ['전체', ...new Set([...all.map(filterRegion).filter((r) => r !== '해외'), '해외'])];
  if (!regions.includes(f.region)) f.region = '전체';
  // 종류가 많아져서, 실제로 담긴 종류만 거르기 칩으로 보여 준다.
  const kinds = ['전체', ...new Set([...KINDS, ...all.map((i) => i.kind)])];
  if (!kinds.includes(f.kind)) f.kind = '전체';
  const list = all.filter((i) => (f.region === '전체' || filterRegion(i) === f.region) && (f.kind === '전체' || i.kind === f.kind));
  const body = !all.length
    ? `<div class="empty"><img src="img/cafe.png" alt="카페에 앉은 곰과 고양이"><div class="h2">아직 담은 곳이 없어요</div><div class="body">인스타나 틱톡에서 본 곳의 링크를 담아 보세요.</div><a class="btn sm" href="#/add">${I.svg(I.plus, 18, 2.2)}첫 링크 담기</a></div>`
    : `<div class="col" style="gap:8px">
        <div class="row"><div class="filterlabel">지역</div><div class="chips scrollx">${regions.map((r) => chip(r, r === f.region, 'f-region')).join('')}</div></div>
        <div class="row" style="align-items:flex-start"><div class="filterlabel" style="padding-top:12px">종류</div><div class="chips">${kinds.map((k) => chip(k, k === f.kind, 'f-kind')).join('')}</div></div>
      </div>
      <div class="sub">가고 싶은 곳 <span class="strong">${list.length}</span>곳</div>
      <div class="col" style="gap:10px">${list.map(itemRow).join('') || '<div class="empty"><div class="body">여기에 맞는 곳이 아직 없어요.<br>링크 담기로 하나 넣어 보세요.</div></div>'}</div>`;
  return `<div class="scroll">
    <div class="between" style="align-items:flex-end">
      <div class="col" style="gap:2px"><div class="brand">우리의기록</div><h1 class="h1">버킷리스트</h1></div>
      <a class="btn sm" href="#/add">${I.svg(I.plus, 18, 2.2)}링크 담기</a>
    </div>
    ${body}
  </div>${nav('bucket')}`;
};

/* ---------- 지역 입력(담기·기록 공통) ---------- */
/* ---------- 세계 지도: 적어 둔 나라·도시 이름으로 나라 찾기 ---------- */
const NATION = Object.fromEntries(WORLD.map((u) => [u.n, u]));
const NATION_ALIAS = {
  미국: ['USA', 'US', '미합중국', '하와이', '뉴욕', 'LA', '로스앤젤레스', '샌프란시스코', '라스베이거스', '시애틀'], 일본: ['도쿄', '오사카', '후쿠오카', '교토', '삿포로', '오키나와', '홋카이도', '나고야', '유후인', 'JAPAN'],
  베트남: ['다낭', '하노이', '호치민', '나트랑', '푸꾸옥', '달랏', '호이안'], 태국: ['타이', '방콕', '치앙마이', '푸켓', '파타야', '끄라비'], 대만: ['타이완', '타이베이', '타이페이', '가오슝', '타이중'],
  중국: ['상하이', '베이징', '홍콩', '마카오', '칭다오', '장가계'], 필리핀: ['세부', '보라카이', '마닐라', '보홀'], 인도네시아: ['발리', '자카르타', '롬복'], 말레이시아: ['코타키나발루', '쿠알라룸푸르', '페낭'],
  프랑스: ['파리', '니스', '리옹'], 영국: ['UK', '런던', '잉글랜드', '스코틀랜드', '에든버러'], 이탈리아: ['로마', '피렌체', '베니스', '베네치아', '밀라노', '나폴리'], 스페인: ['바르셀로나', '마드리드', '세비야', '그라나다'],
  독일: ['베를린', '뮌헨', '프랑크푸르트'], 스위스: ['취리히', '인터라켄', '루체른', '제네바'], 호주: ['오스트레일리아', '시드니', '멜버른', '브리즈번', '골드코스트'], 뉴질랜드: ['오클랜드', '퀸스타운'],
  캐나다: ['밴쿠버', '토론토', '퀘벡', '몬트리올'], 튀르키예: ['터키', '이스탄불', '카파도키아'], 체코: ['프라하'], 오스트리아: ['빈', '비엔나', '잘츠부르크', '할슈타트'], 헝가리: ['부다페스트'],
  포르투갈: ['리스본', '포르투'], 네덜란드: ['암스테르담'], 그리스: ['아테네', '산토리니'], 아랍에미리트: ['UAE', '두바이', '아부다비'], 몽골: ['울란바토르'], 캄보디아: ['씨엠립', '앙코르와트'],
  라오스: ['비엔티안', '루앙프라방', '방비엥'], 대한민국: ['한국'], 크로아티아: ['두브로브니크', '자그레브'], 아이슬란드: ['레이캬비크'], 이집트: ['카이로'], 멕시코: ['칸쿤'], 인도: ['델리', '뭄바이'], 네팔: ['카트만두'],
};
const NATION_KEYS = [...WORLD.map((u) => [u.n.replace(/\s/g, '').toUpperCase(), u.n]), ...Object.entries(NATION_ALIAS).flatMap(([n, list]) => list.map((a) => [a.toUpperCase(), n]))].sort((a, b) => b[0].length - a[0].length);
function countryKey(it) {
  const find = (text) => {
    const t = (text || '').replace(/\s/g, '').toUpperCase();
    if (t.length < 2) return '';
    const hit = NATION_KEYS.find(([k]) => (k.length <= 2 ? t === k : t.includes(k)));
    return hit ? hit[1] : '';
  };
  return find(it.country) || find(it.area) || find(it.title);
}

/* ---------- 캘린더 · 메모 (기록과 같은 보관함에 종류만 달리해 넣는다) ---------- */
const events = () => S().items.filter((i) => i.type === 'event').sort((a, b) => (a.date + (a.time || '99') < b.date + (b.time || '99') ? -1 : 1));
const memos = () => S().items.filter((i) => i.type === 'memo').sort((a, b) => b.updatedAt - a.updatedAt);
const timeText = (t) => { if (!t) return '하루 종일'; const [h, m] = t.split(':').map(Number); return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${pad(m)}`; };
const dText = (s) => { const d = parseYmd(s); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${'일월화수목금토'[d.getDay()]}요일`; };
const dday = (s) => { const n = Math.round((parseYmd(s) - parseYmd(ymd(new Date()))) / 86400000); return n === 0 ? '오늘' : n === 1 ? '내일' : `D-${n}`; };
function upcomingCard() {
  const today = ymd(new Date());
  const list = events().filter((e) => e.date >= today).slice(0, 3);
  if (!list.length) return '';
  return `<div class="card col" style="gap:4px">
    <a class="between" href="#/cal"><div class="h2">다가오는 일정</div><span class="sub">전체 보기</span></a>
    ${list.map((e) => `<a class="evrow" href="#/event/${e.id}"><span class="dd">${dday(e.date)}</span><span class="col grow" style="gap:0;min-width:0"><span class="t one">${esc(e.title)}</span><span class="sub one">${dText(e.date)} · ${timeText(e.time)}</span></span></a>`).join('')}
  </div>`;
}
views.cal = () => {
  const today = ymd(new Date());
  if (!ui.calDay) ui.calDay = today;
  if (!ui.calMonth) ui.calMonth = ui.calDay.slice(0, 7);
  const [y, m] = ui.calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const days = new Date(y, m, 0).getDate();
  const evs = events();
  const recs = doneItems();
  const cells = [];
  for (let i = 0; i < first.getDay(); i++) cells.push('<span></span>');
  for (let d = 1; d <= days; d++) {
    const key = `${ui.calMonth}-${pad(d)}`;
    const ne = evs.filter((e) => e.date === key).length;
    const nr = recs.filter((r) => r.record.date === key).length;
    const dow = new Date(y, m - 1, d).getDay();
    const label = `${m}월 ${d}일${ne ? `, 일정 ${ne}개` : ''}${nr ? `, 기록 ${nr}개` : ''}`;
    cells.push(`<button class="cd${key === ui.calDay ? ' on' : ''}${key === today ? ' today' : ''}${dow === 0 ? ' sun' : ''}" data-act="cal-day" data-arg="${key}" aria-label="${label}" aria-pressed="${key === ui.calDay}"><span>${d}</span><i>${ne ? '<b class="e"></b>' : ''}${nr ? '<b class="r"></b>' : ''}</i></button>`);
  }
  const dayEvs = evs.filter((e) => e.date === ui.calDay);
  const dayRecs = recs.filter((r) => r.record.date === ui.calDay);
  return `<div class="scroll">
    ${backBar('캘린더', 'home', `<a class="pill" href="#/event/${ui.calDay}">${I.svg(I.plus, 16, 2.2)}일정 추가</a>`)}
    <div class="card col" style="gap:10px">
      <div class="between">
        <button class="iconbtn" data-act="cal-month" data-arg="-1" aria-label="이전 달">${I.svg(I.back)}</button>
        <button class="calttl" data-act="cal-today" aria-label="${y}년 ${m}월, 누르면 오늘로">${y}년 ${m}월</button>
        <button class="iconbtn" data-act="cal-month" data-arg="1" aria-label="다음 달">${I.svg(I.next)}</button>
      </div>
      <div class="calgrid head" aria-hidden="true">${[...'일월화수목금토'].map((w, i) => `<span${i === 0 ? ' class="sun"' : ''}>${w}</span>`).join('')}</div>
      <div class="calgrid">${cells.join('')}</div>
      <div class="row sub" style="gap:12px;font-size:12px"><span class="row" style="gap:4px"><b class="lg e"></b>일정</span><span class="row" style="gap:4px"><b class="lg r"></b>다녀온 기록</span></div>
    </div>
    <div class="h2">${dText(ui.calDay)}</div>
    ${dayEvs.map((e) => `<a class="item" href="#/event/${e.id}"><div class="badge">${I.svg(I.cal, 20)}</div><div class="col grow" style="gap:2px;min-width:0"><div class="t" style="font-weight:700;overflow-wrap:anywhere">${esc(e.title)}</div><div class="sub">${timeText(e.time)} · ${esc(nameOf(e.by))}</div>${e.note ? `<div class="sub" style="overflow-wrap:anywhere">${esc(e.note)}</div>` : ''}</div></a>`).join('')}
    ${dayRecs.map((r) => `<a class="item" href="#/item/${r.id}"><div class="badge warm">${I.svg(I.camera, 20)}</div><div class="col grow" style="gap:2px;min-width:0"><div class="t" style="font-weight:700;overflow-wrap:anywhere">${esc(r.title)}</div><div class="sub">다녀온 기록 · 사진 ${r.record.photos.length}장</div></div></a>`).join('')}
    ${!dayEvs.length && !dayRecs.length ? `<div class="empty"><div class="body">이 날은 일정이 없어요.</div><a class="btn sm" href="#/event/${ui.calDay}">${I.svg(I.plus, 18, 2.2)}일정 추가</a></div>` : ''}
  </div>`;
};
views.event = (arg) => {
  const it = arg.startsWith('cal-') ? findItem(arg) : null;
  if (arg.startsWith('cal-') && !it) return `<div class="scroll">${backBar('찾을 수 없어요', 'cal')}<div class="empty"><div class="body">지워졌거나 없는 일정이에요.</div></div></div>`;
  const f = ui.form;
  return `<div class="scroll">
    ${backBar(it ? '일정 고치기' : '일정 추가', 'cal')}
    ${draftBar()}
    <form data-form="event" data-id="${it ? it.id : ''}" class="col" style="gap:14px" novalidate>
      <label class="field"><span>무슨 일정</span><input class="input" name="title" value="${esc(f.title)}" maxlength="40" placeholder="예: 안동 여행, 300일" autocomplete="off"></label>
      <label class="field"><span>날짜</span><input class="input" type="date" name="date" value="${esc(f.date)}"></label>
      <label class="field"><span>시간 (선택)</span><input class="input" type="time" name="time" value="${esc(f.time)}"><small>비워 두면 하루 종일 일정이에요.</small></label>
      <label class="field"><span>메모 (선택)</span><textarea name="note" maxlength="200" placeholder="준비물, 예약 정보 등">${esc(f.note)}</textarea></label>
      ${ui.err ? `<div class="err" role="alert">${esc(ui.err)}</div>` : ''}
      <button class="btn" type="submit">${it ? '고친 내용 저장' : '일정 저장'}</button>
    </form>
    ${it ? `<button class="btn text danger" data-act="del-plain" data-arg="${it.id}" style="align-self:center">이 일정 지우기</button>` : ''}
  </div>`;
};
views.memos = () => {
  const list = memos();
  return `<div class="scroll">
    ${backBar('같이 쓰는 메모', 'home', `<a class="pill" href="#/memo/new">${I.svg(I.plus, 16, 2.2)}새 메모</a>`)}
    ${list.length ? list.map((n) => `<a class="item" href="#/memo/${n.id}"><div class="badge warm">${I.svg(I.memo, 20)}</div><div class="col grow" style="gap:2px;min-width:0"><div class="t one" style="font-weight:700">${esc(n.title)}</div>${n.text ? `<div class="sub two">${esc(n.text)}</div>` : ''}<div class="sub" style="font-size:12px">${esc(nameOf(n.updatedBy))} · ${ago(n.updatedAt)}</div></div></a>`).join('')
      : `<div class="empty"><img src="img/cafe.png" alt=""><div class="h2">아직 메모가 없어요</div><div class="body">장보기 목록, 여행 준비물, 가고 싶은 곳을 둘이 같이 적어 보세요.</div><a class="btn sm" href="#/memo/new">${I.svg(I.plus, 18, 2.2)}첫 메모 쓰기</a></div>`}
  </div>`;
};
views.memo = (arg) => {
  const it = findItem(arg);
  if (arg !== 'new' && !it) return `<div class="scroll">${backBar('찾을 수 없어요', 'memos')}<div class="empty"><div class="body">지워졌거나 없는 메모예요.</div></div></div>`;
  const f = ui.form;
  return `<div class="scroll">
    ${backBar(it ? '메모' : '새 메모', 'memos')}
    ${draftBar()}
    <form data-form="memo" data-id="${it ? it.id : ''}" class="col" style="gap:14px" novalidate>
      <label class="field"><span>제목</span><input class="input" name="title" value="${esc(f.title)}" maxlength="40" placeholder="예: 제주 여행 준비물" autocomplete="off"></label>
      <label class="field"><span>내용</span><textarea name="text" maxlength="5000" style="min-height:260px" placeholder="둘 다 고칠 수 있어요">${esc(f.text)}</textarea>
      ${it ? `<small>마지막으로 고친 사람: ${esc(nameOf(it.updatedBy))} · ${ago(it.updatedAt)}</small>` : ''}</label>
      ${ui.err ? `<div class="err" role="alert">${esc(ui.err)}</div>` : ''}
      <button class="btn" type="submit">저장</button>
    </form>
    ${it ? `<button class="btn text danger" data-act="del-plain" data-arg="${it.id}" style="align-self:center">이 메모 지우기</button>` : ''}
  </div>`;
};

/* ---------- 둘만의 대화 ---------- */
const seenAt = () => Number(localStorage.getItem('uri.chatSeen') || 0);
const unread = () => { const t = seenAt(); return S().msgs.filter((m) => m.by !== me() && m.at > t).length; };
function markSeen() {
  const last = S().msgs[S().msgs.length - 1];
  if (last && last.at > seenAt()) localStorage.setItem('uri.chatSeen', String(last.at));
}
const hm = (t) => { const d = new Date(t); const h = d.getHours(); return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`; };
const dayText = (t) => { const d = new Date(t); return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${'일월화수목금토'[d.getDay()]}요일`; };
// 말풍선 하나하나를 조각으로 돌려준다. 바뀐 조각만 갈아 끼워 화면이 들썩이지 않게 한다.
function chatParts() {
  const list = S().msgs;
  if (!list.length) return ['<div class="empty"><img src="img/cafe.png" alt=""><div class="h2">아직 대화가 없어요</div><div class="body">둘만 보는 방이에요. 첫 메시지를 보내 보세요.</div></div>'];
  let day = '';
  const kept = new Set(keeps().map((k) => k.id));
  return list.flatMap((m, i) => {
    const mine = m.by === me();
    const d = dayText(m.at);
    const head = d !== day ? [`<div class="day">${d}</div>`] : [];
    day = d;
    const next = list[i + 1];
    const lastOfMinute = !next || next.by !== m.by || hm(next.at) !== hm(m.at) || dayText(next.at) !== d;
    const urls = m.text.match(/https?:\/\/[^\s]+/g) || [];
    const body = esc(m.text).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
    return [...head, `<div class="msg${mine ? ' me' : ''}${m.pending ? ' pending' : ''}">
      ${mine && lastOfMinute ? `<time>${hm(m.at)}</time>` : ''}
      <div class="mb"><span class="sr">${esc(nameOf(m.by))}: </span><div class="b"${!m.pending ? ` data-mid="${esc(m.id)}" tabindex="0" role="button" aria-label="${esc(m.text.slice(0, 40))}. 꾹 누르면 ${mine ? '복사·간직하기·고치기·지우기' : '복사·간직하기'}"` : ''}>${body}</div>${m.edited ? '<span class="edited">수정됨</span>' : ''}${kept.has(keepId(m.id)) ? '<span class="edited keptmark">간직함</span>' : ''}${urls.length ? `<button class="pill" data-act="chat-save" data-arg="${esc(urls[0])}">${I.svg(I.plus, 14, 2.2)}버킷에 담기</button>` : ''}</div>
      ${!mine && lastOfMinute ? `<time>${hm(m.at)}</time>` : ''}
    </div>`];
  });
}
// 내 메시지를 누르면 뜨는 창: 고치기 · 지우기
function msgSheet(ref) {
  const m = typeof ref === 'string' ? S().msgs.find((x) => x.id === ref) : ref;
  if (!m) return;
  const id = m.id;
  const mine = m.by === me() && route().name === 'chat' && S().msgs.includes(m); // 고치기·지우기는 대화 화면에서만
  buzz(10);
  const el = document.createElement('div');
  el.className = 'sheetwrap';
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="메시지">
    <div class="grab" aria-hidden="true"></div>
    <div class="body msgpeek">${esc(m.text)}</div>
    <button class="btn light" data-do="copy">복사</button>
    <button class="btn light" data-do="keep">${isKept(id) ? '간직한 말에서 빼기' : '간직하기'}</button>
    ${mine ? '<button class="btn light" data-do="edit">고치기</button><button class="btn dangerbtn" data-do="del">지우기</button>' : ''}
    <button class="btn light" data-do="no">닫기</button>
  </div>`;
  const close = () => {
    document.removeEventListener('keydown', onKey);
    el.classList.remove('show');
    setTimeout(() => el.remove(), calm() ? 0 : 220);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'Tab') {
      const f = [...el.querySelectorAll('button')];
      const i = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
    }
  };
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-do]');
    if (e.target !== el && !b) return;
    close();
    if (!b) return;
    if (b.dataset.do === 'copy') {
      try { await navigator.clipboard.writeText(m.text); toast('복사했어요'); }
      catch { toast('복사하지 못했어요'); }
    }
    if (b.dataset.do === 'keep') {
      try { await toggleKeep(m); const n = route().name; if (n === 'chat') drawChat(); else if (n === 'search') drawSearch(); else render(); }
      catch (err) { toast(friendly(err)); }
    }
    if (b.dataset.do === 'edit') chatEdit(id);
    if (b.dataset.do === 'del') {
      if (!(await ask({ title: '이 메시지를 지울까요?', body: '상대 화면에서도 사라지고, 되돌릴 수 없어요.', ok: '지우기', danger: true }))) return;
      try { await store.delMsg(id); chatEdit(null); drawChat(); toast('메시지를 지웠어요'); }
      catch (err) { toast(friendly(err)); }
    }
  });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  el.querySelector('[data-do=copy]').focus();
}
// 입력 칸을 '고치는 중' 상태로 바꾸거나(아이디), 되돌린다(null).
function chatEdit(id) {
  const form = $app.querySelector('form[data-form=chat]');
  if (!form) return;
  const input = form.querySelector('input[name=text]');
  const m = id && S().msgs.find((x) => x.id === id);
  form.querySelector('.editnote')?.remove();
  if (!m) { if (form.dataset.edit) { input.value = ''; ui.form.text = ''; } delete form.dataset.edit; input.placeholder = '메시지 보내기'; return; }
  form.dataset.edit = id;
  input.value = m.text; ui.form.text = m.text;
  input.placeholder = '고칠 내용';
  form.insertAdjacentHTML('afterbegin', '<div class="editnote"><span>메시지 고치는 중</span><button type="button" data-edit-cancel>취소</button></div>');
  input.focus();
}
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-edit-cancel]')) { chatEdit(null); return; }
  if (holdFired && e.target.closest('.b[data-mid]')) { e.preventDefault(); holdFired = false; } // 꾹 누른 뒤 손을 뗄 때 링크가 열리지 않게
});
// 말풍선을 꾹 누르면(0.45초) 창이 뜬다.
let holdTimer = 0, holdFired = false, holdX = 0, holdY = 0;
const holdStop = () => { clearTimeout(holdTimer); holdTimer = 0; };
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest && e.target.closest('.b[data-mid]');
  holdStop(); holdFired = false;
  if (!b || document.querySelector('.sheetwrap')) return;
  holdX = e.clientX; holdY = e.clientY;
  holdTimer = setTimeout(() => { holdTimer = 0; holdFired = true; msgSheet(b.dataset.mid); }, 450);
});
document.addEventListener('pointermove', (e) => { if (holdTimer && Math.hypot(e.clientX - holdX, e.clientY - holdY) > 10) holdStop(); });
['pointerup', 'pointercancel', 'scroll'].forEach((t) => document.addEventListener(t, holdStop, true));
document.addEventListener('contextmenu', (e) => {
  const b = e.target.closest && e.target.closest('.b[data-mid]');
  if (!b) return;
  e.preventDefault(); // 폰 기본 메뉴 대신 우리 창
  if (!holdFired && !document.querySelector('.sheetwrap')) { holdStop(); holdFired = true; msgSheet(b.dataset.mid); }
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const b = e.target.closest && e.target.closest('.b[data-mid]');
  if (b && e.target === b) { e.preventDefault(); msgSheet(b.dataset.mid); }
});
// 글자를 치는 중에도 대화만 새로 그린다.
function drawChat(forceBottom) {
  const box = document.getElementById('chatlist');
  const sc = $app.querySelector('.scroll');
  if (!box || !sc) return;
  if (forceBottom) chatStick = true;
  const parts = chatParts();
  const old = box.parts || [];
  parts.forEach((html, i) => {
    if (html === old[i]) return;
    const t = document.createElement('template');
    t.innerHTML = html;
    const el = t.content.firstElementChild;
    if (i < old.length) { box.children[i].replaceWith(el); return; }
    if (old.length && !el.classList.contains('me')) el.classList.add('new'); // 상대가 새로 보낸 것만 살짝 떠오른다
    box.appendChild(el);
  });
  while (box.children.length > parts.length) box.lastElementChild.remove();
  box.parts = parts;
  if (chatStick) sc.scrollTop = sc.scrollHeight;
  markSeen();
}
// 맨 아래를 보고 있었다면, 자판이 뜨거나 칸 크기가 바뀌어도 마지막 말풍선이 계속 보이게 한다.
let chatStick = true, chatWatch = null;
function bindChat(sc) {
  if (chatWatch) chatWatch.disconnect();
  chatWatch = null;
  if (!sc) return;
  let h = sc.clientHeight;
  sc.addEventListener('scroll', () => {
    if (sc.clientHeight === h) chatStick = sc.scrollHeight - sc.scrollTop - h < 80;
  }, { passive: true });
  chatWatch = new ResizeObserver(() => {
    h = sc.clientHeight;
    if (chatStick) sc.scrollTop = sc.scrollHeight;
  });
  chatWatch.observe(sc);
  chatWatch.observe(sc.querySelector('#chatlist'));
}
// 자판이 뜨면 대화 화면을 '자판 위에 남은 만큼'으로 줄인다. (폰은 화면을 줄이지 않고 통째로 밀어 올리기 때문)
const vv = window.visualViewport;
function fitKeyboard() {
  const root = document.documentElement;
  const el = document.activeElement;
  const on = !!vv && !!el && !!el.closest('.chatbar') && vv.scale < 1.05 && root.clientHeight - vv.height > 120;
  if (on) {
    if (window.scrollY) window.scrollTo(0, 0);
    root.style.setProperty('--vvh', vv.height + 'px');
    root.style.setProperty('--vvt', vv.offsetTop + 'px');
  } else if (root.classList.contains('kb') && window.scrollY) window.scrollTo(0, 0);
  root.classList.toggle('kb', on);
  const sc = $app.querySelector('.scroll.chat');
  if (sc && chatStick) sc.scrollTop = sc.scrollHeight; // 크기가 바뀐 바로 그 순간에 맨 아래로
}
if (vv) ['resize', 'scroll'].forEach((t) => vv.addEventListener(t, fitKeyboard));
['focusin', 'focusout'].forEach((t) => document.addEventListener(t, () => setTimeout(fitKeyboard, 0)));
// 보내기 버튼을 눌러도 자판이 내려갔다 올라오지 않게 한다.
document.addEventListener('mousedown', (e) => { if (e.target.closest('.chatbar .send')) e.preventDefault(); });
function paintDot() {
  const a = $app.querySelector('.nav a[href="#/chat"]');
  if (!a || a.classList.contains('on')) return;
  const has = a.querySelector('.dot');
  if (unread() && !has) a.insertAdjacentHTML('beforeend', '<span class="dot" aria-label="새 메시지"></span>');
  if (!unread() && has) has.remove();
}
views.chat = () => `<div class="scroll chat">
    <div class="between" style="align-items:flex-end">
      <div class="col" style="gap:2px"><div class="brand">우리의기록</div><h1 class="h1">대화</h1></div>
      <div class="row" style="gap:6px;flex-wrap:wrap;justify-content:flex-end"><a class="pill" href="#/keeps">${I.svg(I.heart, 16)}간직한 말</a><span class="pill">${I.svg(I.lock, 16)}둘만 보는 방</span></div>
    </div>
    ${push.on ? '' : `<div class="pushask">${push.denied ? '<span>폰 설정에서 이 앱의 알림이 막혀 있어요. 풀어야 새 메시지 알림이 와요.</span>' : push.can ? '<span>알림이 꺼져 있어요. 켜야 새 메시지를 알려 드려요.</span><button class="pill" data-act="push-on">알림 켜기</button>' : '<span>이 화면에서는 알림을 켤 수 없어요. 아이폰은 사파리 공유 버튼 → 홈 화면에 추가로 설치한 앱에서 켜 주세요.</span>'}</div>`}
    <div id="chatlist" role="log" aria-label="대화 내용">${chatParts().join('')}</div>
  </div>
  <form data-form="chat" class="chatbar" novalidate>
    <input class="input grow" name="text" maxlength="1000" placeholder="메시지 보내기" autocomplete="off" enterkeyhint="send" aria-label="메시지">
    <button class="iconbtn send" type="submit" aria-label="보내기">${I.svg(I.send, 20, 2.2)}</button>
  </form>${nav('chat')}`;
let chatBusy = false;
setInterval(async () => {
  if (chatBusy || document.hidden || !store.user || !S().settings || ui.boot || bio.locked()) return;
  const onChat = route().name === 'chat';
  if (!onChat && Date.now() - lastChatPull < 30000) return;
  chatBusy = true;
  lastChatPull = Date.now();
  try {
    const before = unread();
    if (await store.pullMsgs()) {
      if (onChat) drawChat();
      else { paintDot(); if (unread() > before) { const m = S().msgs[S().msgs.length - 1]; toast(`${nameOf(m.by)}: ${m.text.slice(0, 30)}`); } }
    }
  } catch { /* 다음 차례에 다시 받는다 */ }
  chatBusy = false;
}, 3000);
let lastChatPull = 0;

/* ---------- 본문·댓글에서 가게 이름과 지역 찾기 ---------- */
const KIND_WORDS = [
  ['캠핑장', /캠핑|글램핑|차박|카라반/], ['카페', /카페|커피|디저트|베이커리|빵집|브런치/], ['숙소', /숙소|호텔|펜션|스테이|리조트|에어비앤비|한옥스테이/],
  ['전시·공연', /전시|공연|팝업|미술관|박물관|뮤지컬|콘서트/], ['체험', /체험|원데이|클래스|공방|만들기/], ['산책', /산책|공원|둘레길|수목원|숲길/],
  ['맛집', /맛집|식당|고기|국밥|파스타|오마카세|횟집|술집|이자카야|포차|레스토랑/],
];
const looksLikeAddress = (t) => /(특별시|광역시|[가-힣]+도\s|[가-힣]+(시|군|구)\s)/.test(t + ' ') && /([가-힣0-9]+(로|길)\s?\d|[가-힣]+(동|읍|면|리)\s?\d)/.test(t);
const tidy = (t) => t.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, ' ').replace(/https?:\S+/g, ' ').replace(/[#@]\S+/g, ' ').replace(/^[\s:：\-·|~]+|[\s:：\-·|~,.!]+$/g, '').replace(/\s+/g, ' ').trim();
function readInfo(text) {
  const out = { title: '', area: '', region: '', sgg: '', kind: '' };
  const lines = (text || '').split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return out;
  const addr = [];
  const marked = [];
  for (const l of lines) {
    const a = l.match(/(?:주소|위치|오시는\s?길)\s*[:：\-]?\s*(.+)/);
    if (a) addr.push(tidy(a[1]));
    const m = l.match(/(?:📍|📌|🏠|🏡|상호명?|가게명?|매장명?|업체명?|장소|이름)\s*[:：\-]?\s*(.+)/u);
    if (m) { const v = tidy(m[1]); if (v) (looksLikeAddress(v) ? addr : marked).push(v); }
  }
  let name = marked.find((v) => v.length >= 2) || '';
  if (!name) {
    const b = text.match(/[「『<\[【《]([^」』>\]】》\n]{2,25})[」』>\]】》]/);
    if (b) name = tidy(b[1]);
  }
  out.title = name.split(/\s{2,}|\s[|/]\s/)[0].slice(0, 40);
  // 지역은 믿을 만한 곳부터 본다: 주소 줄 → 표시된 줄 → 해시태그 → 글 전체
  const tags = (text.match(/#[^\s#]+/g) || []).join(' ');
  for (const src of [addr.join(' '), marked.join(' '), tags, text]) {
    if (!src) continue;
    const k = guessAnywhere(src);
    if (k) { const u = UNIT[k]; out.sgg = k; out.region = u.s; out.area = u.n; break; }
    const c = CITY_KEYS.find(([n]) => src.replace(/\s/g, '').includes(n));
    if (c) { out.region = c[1]; out.area = c[0]; out.sgg = guessUnit(c[1], c[0]); break; }
  }
  const kw = KIND_WORDS.find(([, re]) => re.test(text));
  if (kw) out.kind = kw[0];
  return out;
}
// 찾은 내용을 폼에 채운다. 사람이 이미 적은 이름과 한마디는 건드리지 않는다.
function fillFromInfo(text) {
  const f = ui.form;
  const r = readInfo(text);
  const got = [];
  if (r.title && !f.title.trim()) { f.title = r.title; got.push('이름'); }
  if (r.region) { f.region = r.region; f.area = r.area; f.sgg = r.sgg; got.push('지역'); }
  if (r.kind) { f.kind = r.kind; got.push('종류'); }
  if (!f.note.trim()) f.note = tidy(text.split(/\n/).find((l) => tidy(l).length > 3) || '').slice(0, 200);
  return got;
}
// 틱톡은 영상 설명을 공개로 내주는 창구가 있다. 인스타는 없어서 붙여넣기로 받는다.
let lookedUp = '';
async function lookupLink() {
  const f = ui.form;
  const url = cleanUrl(f.url || '');
  if (!url || url === lookedUp || route().name !== 'add') return;
  lookedUp = url;
  const src = sourceOf(url);
  if (src !== '틱톡') {
    ui.linkNote = src === '인스타' ? '인스타는 본문을 자동으로 못 가져와요. 본문이나 댓글을 복사해서 아래 칸에 붙여넣어 주세요.' : '';
    render();
    return;
  }
  ui.linkNote = '틱톡에서 영상 설명을 가져오는 중이에요';
  render();
  let text = '';
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 7000);
    const res = await fetch('https://www.tiktok.com/oembed?url=' + encodeURIComponent(url), { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    clearTimeout(timer);
    if (res.ok) text = String((await res.json()).title || '').slice(0, 2000);
  } catch { /* 막혀 있거나 느리면 붙여넣기로 안내한다 */ }
  if (ui.form !== f || route().name !== 'add') return;
  if (!text) ui.linkNote = '영상 설명을 가져오지 못했어요. 본문이나 댓글을 복사해서 아래 칸에 붙여넣어 주세요.';
  else {
    if (!f.info.trim()) f.info = text;
    const got = fillFromInfo(text);
    ui.linkNote = got.length ? `영상 설명에서 ${got.join('·')} 칸을 채웠어요. 맞는지 확인해 주세요.` : '영상 설명을 가져왔지만 가게 정보는 못 찾았어요. 댓글에 있다면 아래 칸에 붙여넣어 주세요.';
  }
  render();
}

function regionFields(f) {
  const abroad = f.region === '해외';
  const seg = `<div class="seg" role="group" aria-label="국내 또는 해외">${['국내', '해외'].map((l) => `<button type="button" class="${(l === '해외') === abroad ? 'on' : ''}" data-act="place-scope" data-arg="${l}" aria-pressed="${(l === '해외') === abroad}">${l}</button>`).join('')}</div>`;
  if (abroad) {
    return `${seg}
      <label class="field"><span>나라</span><input class="input" name="country" value="${esc(f.country)}" maxlength="20" placeholder="예: 일본" autocomplete="off"><small>세계 지도에서 이 나라에 색이 칠해져요.</small></label>
      <label class="field"><span>도시 (선택)</span><input class="input" name="area" value="${esc(f.area)}" maxlength="20" placeholder="예: 후쿠오카" autocomplete="off"></label>
      <label class="field"><span>대륙</span><select name="continent">${CONTINENTS.map((o) => `<option${o === f.continent ? ' selected' : ''}>${o}</option>`).join('')}</select></label>`;
  }
  const opts = SIDO.slice().sort((a, b) => a.localeCompare(b, 'ko'));
  const sel = `<select name="region" data-rerender>${opts.map((o) => `<option${o === f.region ? ' selected' : ''}>${o}</option>`).join('')}</select>`;
  if (f.region !== '해외') {
    return `${seg}<label class="field"><span>어디 (도시나 동네)</span><input class="input" name="area" value="${esc(f.area)}" maxlength="20" placeholder="예: 안동, 전포동" autocomplete="off"><small data-city-hint>${esc(unitHint(f))}</small></label>
    <label class="field"><span>시·도</span>${sel}</label>
    <label class="field" data-sgg-field${METRO.includes(f.region) ? ' hidden' : ''}><span>시·군 (지도에 채워질 곳)</span><select name="sgg" data-sgg>${sggOptions(f)}</select></label>`;
  }
  return `<label class="field"><span>지역</span>${sel}</label>
  ${f.region === '해외'
    ? `<label class="field"><span>대륙</span><select name="continent">${CONTINENTS.map((o) => `<option${o === f.continent ? ' selected' : ''}>${o}</option>`).join('')}</select></label>
       <label class="field"><span>나라</span><input class="input" name="country" value="${esc(f.country)}" maxlength="20" placeholder="예: 일본"></label>
       <label class="field"><span>도시 (선택)</span><input class="input" name="area" value="${esc(f.area)}" maxlength="20" placeholder="예: 후쿠오카"></label>`
    : `<label class="field"><span>동네 (선택)</span><input class="input" name="area" value="${esc(f.area)}" maxlength="20" placeholder="예: 전포동"></label>`}`;
}
function readPlace(f, needUnit) {
  const abroad = f.region === '해외';
  if (abroad && !f.country.trim()) return { error: '나라 이름을 적어 주세요.' };
  const sgg = abroad ? '' : METRO.includes(f.region) ? f.region : (UNIT[f.sgg] && UNIT[f.sgg].s === f.region ? f.sgg : '');
  if (needUnit && !abroad && !sgg) return { error: '지도에 채울 시·군을 골라 주세요.' };
  return { region: f.region, area: f.area.trim(), sgg, continent: abroad ? f.continent : '', country: abroad ? f.country.trim() : '' };
}

/* ---------- 링크 담기 ---------- */
views.add = (id) => {
  const editing = id ? findItem(id) : null;
  const f = ui.form;
  const src = f.url.trim() ? sourceOf(cleanUrl(f.url) || '') : '';
  return `<div class="scroll">
    ${backBar(editing ? '가고 싶은 곳 고치기' : '링크 담기', editing ? 'item/' + editing.id : 'bucket')}
    ${draftBar()}
    <form data-form="add" data-id="${editing ? editing.id : ''}" class="col" style="gap:14px" novalidate>
      <label class="field"><span>링크 (선택)</span>
        <div class="row"><input class="input grow" name="url" inputmode="url" value="${esc(f.url)}" placeholder="인스타·틱톡 링크 붙여넣기" autocomplete="off">
        <button type="button" class="btn sm light" data-act="paste">붙여넣기</button></div>
        <small>${src ? `${esc(src)} 링크로 담겨요.` : '인스타·틱톡에서 공유 → 링크 복사 후 붙여넣기를 눌러요. 링크 없이 이름만 적어도 돼요.'}</small>
        ${ui.linkNote ? `<small class="linknote" role="status">${esc(ui.linkNote)}</small>` : ''}
      </label>
      <div class="field infobox"><label for="info"><span>본문·댓글 붙여넣기 (선택)</span></label>
        <textarea id="info" name="info" maxlength="2000" placeholder="가게 정보가 적힌 본문이나 댓글을 복사해서 붙여넣으면 이름·지역·종류를 찾아 채워요">${esc(f.info || '')}</textarea>
        <div class="row" style="gap:8px"><button type="button" class="btn sm light" data-act="paste-info">붙여넣기</button><button type="button" class="btn sm" data-act="fill-info">정보 찾아 채우기</button></div>
        <small>붙여넣은 글 전체는 저장되지 않아요. 찾은 내용과 첫 줄(한마디)만 아래 칸에 채워져요.</small>
      </div>
      <label class="field"><span>이름</span><input class="input" name="title" value="${esc(f.title)}" maxlength="40" placeholder="예: 전포동 소금빵 카페" autocomplete="off"></label>
      ${regionFields(f)}
      <div class="field"><span>종류</span><div class="chips">${KINDS.map((k) => chip(k, k === f.kind, 'set-kind')).join('')}</div></div>
      <label class="field"><span>한마디 (선택)</span><textarea name="note" maxlength="200" placeholder="왜 가고 싶은지 적어 두면 좋아요">${esc(f.note)}</textarea></label>
      ${ui.err ? `<div class="err" role="alert">${esc(ui.err)}</div>` : ''}
      <button class="btn" type="submit">${editing ? '고친 내용 저장' : '버킷리스트에 담기'}</button>
    </form>
  </div>`;
};

/* ---------- 항목 상세 · 댓글 ---------- */
views.item = (id) => {
  const it = findItem(id);
  if (!it) return `<div class="scroll">${backBar('찾을 수 없어요', 'bucket')}<div class="empty"><div class="body">지워졌거나 없는 항목이에요.</div></div></div>`;
  const done = it.status === 'done';
  const src = sourceOf(it.url);
  let host = '';
  try { host = it.url ? new URL(it.url).hostname.replace(/^www\./, '') : ''; } catch { /* 주소 아님 */ }
  return `<div class="scroll">
    ${backBar(done ? '데이트 기록' : '가고 싶은 곳', done ? 'records' : 'bucket', `<a class="pill" href="#/${done ? 'write' : 'add'}/${it.id}">${I.svg(I.pencil, 16)}고치기</a>`)}
    ${done && it.record.photos.length ? `<button class="photobtn" data-act="view-photo" data-arg="0" aria-label="대표 사진 크게 보기"><img class="cover" data-photo="${coverOf(it.record)}" alt="${esc(it.title)} 대표 사진"></button>` : ''}
    <div class="col" style="gap:8px">
      <h1 class="h1 s" style="overflow-wrap:anywhere">${esc(it.title)}</h1>
      <div class="chips"><span class="tag">${esc(placeLabel(it))}</span><span class="tag">${esc(it.kind)}</span>${done && tripText(it.record) ? `<span class="tag warm">${tripText(it.record)}</span>` : ''}${done ? `<span class="tag warm">${tripDates(it.record)} 다녀옴</span>` : ''}</div>
      <div class="sub">${ago(it.createdAt)} ${esc(nameOf(it.by))}님이 담았어요</div>
    </div>
    ${done ? `<div class="card"><div class="body" style="font-size:16px;line-height:24px;color:var(--ink);overflow-wrap:anywhere">${esc(it.record.line) || '한 줄은 남기지 않았어요.'}</div></div>` : ''}
    ${done && it.record.photos.length > 1 ? `<div class="photos">${it.record.photos.filter((p) => p !== coverOf(it.record)).map((p, i) => `<button class="thumb photobtn" data-act="view-photo" data-arg="${i + 1}" aria-label="사진 ${i + 2} 크게 보기"><img data-photo="${p}" alt=""></button>`).join('')}</div>` : ''}
    ${it.url ? `<a class="linkcard${src === '틱톡' ? ' warm' : ''}" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">
      <div class="col grow" style="gap:2px"><div class="h2">${esc(src)}에서 원본 보기</div><div class="u">${esc(host)}</div></div>${I.svg(I.out, 20)}</a>` : ''}
    ${it.note ? `<div class="note">${esc(it.note)}</div>` : ''}
    <div class="col" style="gap:10px">
      <div class="label">댓글 ${it.comments.length}</div>
      ${it.comments.map((c) => `<div class="comment"><div class="avatar${isWarm(c.by) ? ' b' : ''}">${esc(nameOf(c.by).slice(0, 2))}</div><div class="col" style="gap:2px"><div class="bubble">${esc(c.text)}</div><div class="sub" style="font-size:12px">${esc(nameOf(c.by))} · ${ago(c.at)}</div></div></div>`).join('') || '<div class="sub">아직 댓글이 없어요. 한마디 남겨 보세요.</div>'}
      <form data-form="comment" class="commentform">
        <input class="input grow" name="comment" value="${esc(ui.form.comment || '')}" maxlength="200" placeholder="${esc(josa(nameOf(me()), '으로', '로'))} 댓글 쓰기" aria-label="댓글" autocomplete="off">
        <button class="btn sm" type="submit">올리기</button>
      </form>
    </div>
    ${done ? '' : `<a class="btn yellow" href="#/write/${it.id}">${I.svg(I.check, 20, 2.4)}다녀왔어요 · 기록 남기기</a>`}
    ${done ? `<a class="btn light" href="#/write/${it.id}">기록 고치기</a>` : ''}
    <button class="btn text danger" data-act="delete" data-arg="${it.id}" style="align-self:center">이 ${done ? '기록' : '항목'} 지우기</button>
  </div>`;
};

/* ---------- 기록 남기기 ---------- */
views.write = (id) => {
  const it = id ? findItem(id) : null;
  const f = ui.form;
  const editing = !!(it && it.status === 'done');
  const cover = f.photos.includes(f.cover) ? f.cover : f.photos[0];
  return `<div class="scroll">
    ${backBar(editing ? '기록 고치기' : '다녀온 기록 남기기', it ? 'item/' + it.id : 'home')}
    ${draftBar()}
    <form data-form="write" data-id="${it ? it.id : ''}" class="col" style="gap:14px" novalidate>
      <div class="seg" role="group" aria-label="기록 종류">${[['', '여행·나들이'], ['1', '소소한 데이트']].map(([v, l]) => `<button type="button" class="${!!v === !!f.casual ? 'on' : ''}" data-act="rec-mode" data-arg="${v}" aria-pressed="${!!v === !!f.casual}">${l}</button>`).join('')}</div>
      ${f.casual ? `<small class="sub" style="margin-top:-6px">밥 먹고 카페 간 날처럼 가볍게 남겨요. 지도에는 표시하지 않아요.</small>
      <label class="field"><span>지역</span><input class="input" name="area" value="${esc(f.area)}" maxlength="20" placeholder="예: 서면, 전포동" autocomplete="off"></label>
      <label class="field"><span>장소</span><input class="input" name="title" value="${esc(f.title)}" maxlength="40" placeholder="예: 유진찜닭" autocomplete="off"></label>
      <label class="field"><span>날짜</span><input class="input" type="date" name="date" value="${esc(f.date)}" max="${ymd(today())}"></label>` : `
      <label class="field"><span>어디 다녀왔나요?</span><input class="input" name="title" value="${esc(f.title)}" maxlength="40" placeholder="예: 안동 하회마을" autocomplete="off"></label>
      ${regionFields(f)}
      <div class="field"><span>종류</span><div class="chips">${KINDS.map((k) => chip(k, k === f.kind, 'set-kind')).join('')}</div></div>
      <label class="field"><span>다녀온 날 (첫날)</span><input class="input" type="date" name="date" value="${esc(f.date)}" max="${ymd(today())}"></label>`}
      <label class="field"${f.casual ? ' hidden' : ''}><span>몇 박 며칠</span><select name="nights">${Array.from({ length: 15 }, (_, n) => `<option value="${n}"${String(n) === String(f.nights) ? ' selected' : ''}>${n ? `${n}박 ${n + 1}일` : '당일'}</option>`).join('')}</select></label>
      <div class="field"><span>사진 (${f.photos.length}/${MAX_PHOTOS}장)</span>
        <div class="photos">
          ${f.photos.map((p, i) => `<div class="thumb${p === cover ? ' cover' : ''}"><button type="button" class="pick" data-act="set-cover" data-arg="${p}" aria-pressed="${p === cover}" aria-label="사진 ${i + 1}${p === cover ? ' (대표 사진)' : '을 대표 사진으로 정하기'}"><img data-photo="${p}" alt=""></button>${p === cover ? '<span class="covertag">대표</span>' : ''}<button type="button" class="x" data-act="rm-photo" data-arg="${p}" aria-label="사진 ${i + 1} 빼기">${I.svg(I.x, 16, 2.4)}</button></div>`).join('')}
          ${f.photos.length < MAX_PHOTOS ? `<label class="addphoto" style="position:relative">${I.svg(I.plus, 22)}${ui.busy ? `올리는 중 ${esc(ui.busy)}` : '사진 고르기'}<input type="file" accept="image/*" multiple data-photo-input></label>` : ''}
        </div>
        <small>${f.casual ? '사진을 누르면 대표 사진으로 정해져요.' : '사진을 누르면 대표 사진으로 정해져요. 함께 찍은 사진으로 골라 보세요. 대표 사진이 우리 지도를 채워요.'}</small>
      </div>
      <label class="field"><span>한 줄</span><textarea name="line" maxlength="200" placeholder="그날 어땠는지 한 줄로 남겨요">${esc(f.line)}</textarea></label>
      <div class="note">저장하면 ${it && !editing ? '버킷리스트에서 데이트 기록으로 옮겨지고, ' : ''}${f.casual ? '데이트 기록에만 남고 지도에는 표시하지 않아요.' : '우리 지도에도 채워져요.'} 사진과 글은 두 사람만 볼 수 있어요.</div>
      ${ui.err ? `<div class="err" role="alert">${esc(ui.err)}</div>` : ''}
      <button class="btn" type="submit">${editing ? '고친 내용 저장' : '기록으로 저장'}</button>
    </form>
  </div>`;
};

/* ---------- 데이트 기록 ---------- */
/* ---------- 간직한 말 (대화에서 골라 따로 남긴 말) ---------- */
const keeps = () => S().items.filter((i) => i.type === 'keep').sort((a, b) => b.at - a.at);
const keepId = (mid) => 'keep-' + String(mid).replace(/^msg-/, '');
const isKept = (mid) => !!findItem(keepId(mid));
async function toggleKeep(m) {
  const id = keepId(m.id);
  if (findItem(id)) { await store.removeItem(id); toast('간직한 말에서 뺐어요'); return; }
  await store.saveItem({ id, type: 'keep', text: m.text, by: m.by, at: m.at, keptBy: me(), keptAt: Date.now() });
  toast('간직했어요');
}
views.keeps = () => {
  const list = keeps();
  return `<div class="scroll">
    ${backBar('간직한 말', 'home')}
    ${list.length ? `<div class="sub">대화에서 골라 둔 말 <span class="strong">${list.length}</span>개. 대화에서 지워져도 여기에는 남아요.</div>
      ${list.map((k) => `<div class="keep${isWarm(k.by) ? ' b' : ''}"><div class="q serif">${esc(k.text)}</div><div class="between"><span class="sub">${esc(nameOf(k.by))} · ${fullDate(ymd(new Date(k.at)))}</span><button class="pill" data-act="keep-drop" data-arg="${esc(k.id)}">빼기</button></div></div>`).join('')}`
      : `<div class="empty"><img src="img/cafe.png" alt=""><div class="h2">아직 간직한 말이 없어요</div><div class="body">대화에서 마음에 남는 말풍선을 꾹 누르고 "간직하기"를 눌러 보세요.</div><a class="btn sm" href="#/chat">대화로 가기</a></div>`}
  </div>`;
};

/* ---------- 찾기 (기록·가고 싶은 곳·일정·메모·간직한 말·대화) ---------- */
const searchHits = { q: '', list: [], fail: '', timer: 0 };
// 로그아웃·탈퇴 때 부른다. 같은 폰에서 다른 계정으로 들어와도 앞사람이 찾은 대화가 남지 않게 한다.
function clearSearch() { clearTimeout(searchHits.timer); searchHits.q = ''; searchHits.list = []; searchHits.fail = ''; ui.searchQ = ''; }
// 찾은 낱말 둘레만 잘라서, 낱말은 색을 칠해 보여 준다.
function snip(text, q) {
  const s = String(text || '').replace(/\s+/g, ' ');
  const i = s.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return esc(s.slice(0, 70));
  const a = Math.max(0, i - 18);
  const z = i + q.length;
  return (a ? '…' : '') + esc(s.slice(a, i)) + '<mark>' + esc(s.slice(i, z)) + '</mark>' + esc(s.slice(z, z + 50)) + (s.length > z + 50 ? '…' : '');
}
function searchLocal(q) {
  const low = q.toLowerCase();
  const has = (...xs) => xs.find((x) => x && String(x).toLowerCase().includes(low));
  const out = { recs: [], wants: [], evs: [], notes: [], kept: [] };
  for (const it of S().items) {
    if (it.status) {
      const hit = has(it.title, it.record && it.record.line, it.note, it.area, it.country, it.region, it.kind, ...(it.comments || []).map((c) => c.text));
      if (hit) (it.status === 'done' ? out.recs : out.wants).push([it, hit]);
    } else if (it.type === 'event') { const hit = has(it.title, it.note); if (hit) out.evs.push([it, hit]); }
    else if (it.type === 'memo') { const hit = has(it.title, it.text); if (hit) out.notes.push([it, hit]); }
    else if (it.type === 'keep') { const hit = has(it.text); if (hit) out.kept.push([it, hit]); }
  }
  out.recs.sort((x, y) => (x[0].record.date < y[0].record.date ? 1 : -1));
  out.wants.sort((x, y) => y[0].createdAt - x[0].createdAt);
  out.evs.sort((x, y) => (x[0].date < y[0].date ? 1 : -1));
  out.notes.sort((x, y) => y[0].updatedAt - x[0].updatedAt);
  out.kept.sort((x, y) => y[0].at - x[0].at);
  return out;
}
function searchBody() {
  const q = (ui.form.q || '').trim();
  if (!q) return '<div class="empty"><div class="body">기록, 가고 싶은 곳, 일정, 메모, 대화에서 한 번에 찾아요.<br>가게 이름이나 동네, 기억나는 낱말을 적어 보세요.</div></div>';
  const r = searchLocal(q);
  const row = (href, ic, warm, title, sub, hit) => `<a class="item" href="#/${href}"><div class="badge${warm ? ' warm' : ''}">${I.svg(ic, 20)}</div><div class="col grow" style="gap:2px;min-width:0"><div class="t one" style="font-weight:700">${snip(title, q)}</div><div class="sub one">${esc(sub)}</div>${hit !== title ? `<div class="sub two">${snip(hit, q)}</div>` : ''}</div></a>`;
  const sec = (name, rows) => (rows.length ? `<div class="label">${name} ${rows.length}</div>${rows.join('')}` : '');
  const parts = [
    sec('데이트 기록', r.recs.map(([it, h]) => row('item/' + it.id, I.camera, true, it.title, `${fullDate(it.record.date)} · ${placeLabel(it)}`, h))),
    sec('가고 싶은 곳', r.wants.map(([it, h]) => row('item/' + it.id, I.bucket, false, it.title, `${placeLabel(it)} · ${it.kind}`, h))),
    sec('일정', r.evs.map(([it, h]) => row('event/' + it.id, I.cal, false, it.title, dText(it.date), h))),
    sec('메모', r.notes.map(([it, h]) => row('memo/' + it.id, I.memo, true, it.title, `${nameOf(it.updatedBy)} · ${ago(it.updatedAt)}`, h))),
    sec('간직한 말', r.kept.map(([it, h]) => row('keeps', I.heart, isWarm(it.by), it.text, `${nameOf(it.by)} · ${fullDate(ymd(new Date(it.at)))}`, it.text))),
  ];
  const local = r.recs.length + r.wants.length + r.evs.length + r.notes.length + r.kept.length;
  let chat;
  if (q.length < 2) chat = '<div class="sub">대화는 두 글자부터 찾아요.</div>';
  else if (searchHits.fail === q) chat = '<div class="label">대화</div><div class="sub">대화는 지금 찾지 못했어요. 인터넷 연결을 확인해 주세요.</div>';
  else if (searchHits.q !== q) chat = '<div class="label">대화</div><div class="sub" role="status">대화에서 찾는 중이에요…</div>';
  else chat = sec('대화', searchHits.list.map((m) => `<button class="item hit" data-act="hit-msg" data-arg="${esc(m.id)}"><div class="badge${isWarm(m.by) ? ' warm' : ''}">${I.svg(I.chat, 20)}</div><div class="col grow" style="gap:2px;min-width:0"><div class="sub one">${esc(nameOf(m.by))} · ${fullDate(ymd(new Date(m.at)))} ${hm(m.at)}</div><div class="t two">${snip(m.text, q)}</div></div></button>`))
    + (searchHits.list.length >= 60 ? '<div class="sub">대화는 최근 60개까지만 보여 줘요. 낱말을 더 길게 적으면 좁혀져요.</div>' : '');
  const done = q.length < 2 || searchHits.q === q || searchHits.fail === q;
  if (!local && done && !(searchHits.q === q && searchHits.list.length)) return `<div class="empty"><div class="body">"${esc(q)}" 찾은 게 없어요.<br>다른 낱말로 찾아 보세요.</div></div>${q.length < 2 ? chat : ''}`;
  return parts.join('') + chat;
}
function drawSearch() {
  const box = document.getElementById('sres');
  if (box) box.innerHTML = searchBody();
}
function searchChat() {
  const q = (ui.form.q || '').trim();
  clearTimeout(searchHits.timer);
  if (q.length < 2 || q === searchHits.q) return;
  searchHits.timer = setTimeout(async () => {
    let list = null;
    try { list = await store.searchMsgs(q); } catch { /* 아래에서 알린다 */ }
    if ((ui.form.q || '').trim() !== q || route().name !== 'search') return;
    if (list) { searchHits.q = q; searchHits.list = list; searchHits.fail = ''; }
    else { searchHits.q = ''; searchHits.fail = q; }
    drawSearch();
  }, 350);
}
views.search = () => `<div class="scroll">
    ${backBar('찾기', 'home')}
    <label class="field"><span class="sr">찾을 말</span><input class="input" type="search" name="q" value="${esc(ui.form.q || '')}" maxlength="40" placeholder="예: 소금빵, 안동, 생일" autocomplete="off" enterkeyhint="search"></label>
    <div id="sres" class="col" style="gap:10px">${searchBody()}</div>
  </div>`;

/* ---------- 한 해 돌아보기 ---------- */
views.year = (arg) => {
  const all = doneItems();
  const years = [...new Set(all.map((r) => r.record.date.slice(0, 4)))].sort().reverse();
  if (!years.length) return `<div class="scroll">${backBar('한 해 돌아보기', 'home')}<div class="empty"><img src="img/camp.png" alt=""><div class="h2">아직 돌아볼 기록이 없어요</div><div class="body">다녀온 곳을 기록하면 한 해를 정리해서 보여 드려요.</div><a class="btn sm" href="#/write">${I.svg(I.plus, 18, 2.2)}기록하기</a></div></div>`;
  const y = years.includes(arg) ? arg : years[0];
  const list = all.filter((r) => r.record.date.startsWith(y));
  const rank = (keyOf) => { const m = new Map(); list.forEach((r) => { const k = keyOf(r); if (k) m.set(k, (m.get(k) || 0) + 1); }); return [...m.entries()].sort((p, q) => q[1] - p[1]).slice(0, 3); };
  const places = rank((r) => (r.region === '해외' ? r.country || '해외' : r.casual ? r.area || r.region : (UNIT[unitKey(r)] || {}).n || r.region));
  const kinds = rank((r) => (r.casual ? '소소한 데이트' : r.kind));
  const months = Array.from({ length: 12 }, (_, i) => list.filter((r) => Number(r.record.date.slice(5, 7)) === i + 1).length);
  const top = Math.max(...months);
  const nights = list.reduce((n, r) => n + (r.record.nights || 0), 0);
  const shots = list.reduce((n, r) => n + r.record.photos.length, 0);
  const abroad = new Set(list.filter((r) => r.region === '해외').map((r) => countryKey(r) || r.country)).size;
  const kept = keeps().filter((k) => String(new Date(k.at).getFullYear()) === y).length;
  const covers = list.filter((r) => r.record.photos.length).slice(0, 6);
  const first = list[list.length - 1];
  const last = list[0];
  const stat = (n, unit, label) => `<div class="stat"><b>${comma(n)}<small>${unit}</small></b><span>${label}</span></div>`;
  const ranks = (rows, unit) => rows.map(([k, n], i) => `<div class="rank"><span class="no">${i + 1}</span><span class="t one">${esc(k)}</span><span class="c">${n}${unit}</span></div>`).join('');
  return `<div class="scroll">
    ${backBar('한 해 돌아보기', 'home')}
    ${years.length > 1 ? `<div class="chips scrollx" style="flex:none">${years.map((v) => `<a class="chip${v === y ? ' on' : ''}" href="#/year/${v}"${v === y ? ' aria-current="page"' : ''}>${v}년</a>`).join('')}</div>` : ''}
    <div class="yhero"><div class="y">${y}년의 우리</div><div class="big serif">함께 ${comma(list.length)}곳을<br>다녀왔어요</div></div>
    <div class="stats">
      ${stat(shots, '장', '남긴 사진')}
      ${stat(nights, '밤', '여행에서 보낸 밤')}
      ${stat(months.filter((n) => n).length, '달', '기록을 남긴 달')}
      ${abroad ? stat(abroad, '나라', '다녀온 해외') : stat(kept, '개', '간직한 말')}
    </div>
    <div class="card col" style="gap:12px">
      <div class="h2">달마다 다녀온 곳</div>
      <div class="bars" role="img" aria-label="${months.map((n, i) => `${i + 1}월 ${n}곳`).join(', ')}">${months.map((n, i) => `<div class="${n && n === top ? 'top' : ''}"><i style="height:${top ? Math.round((n / top) * 100) : 0}%"></i><span>${i + 1}</span></div>`).join('')}</div>
      <div class="sub">${top ? `${months.indexOf(top) + 1}월에 가장 많이 다녔어요. (${top}곳)` : ''}</div>
    </div>
    <div class="card col" style="gap:4px"><div class="h2" style="margin-bottom:6px">자주 간 곳</div>${ranks(places, '번')}</div>
    <div class="card col" style="gap:4px"><div class="h2" style="margin-bottom:6px">자주 한 것</div>${ranks(kinds, '번')}</div>
    ${covers.length ? `<div class="col" style="gap:10px"><div class="h2">${y}년의 사진</div><div class="ygrid">${covers.map((r) => `<a href="#/item/${r.id}" aria-label="${esc(r.title)}"><img data-photo="${coverOf(r.record)}" alt=""></a>`).join('')}</div></div>` : ''}
    <div class="card col" style="gap:8px">
      <a class="between" href="#/item/${first.id}"><span class="col" style="gap:0;min-width:0"><span class="sub">첫 기록 · ${mdText(first.record.date)}</span><b class="one">${esc(first.title)}</b></span>${I.svg(I.next, 18)}</a>
      ${last !== first ? `<a class="between" href="#/item/${last.id}"><span class="col" style="gap:0;min-width:0"><span class="sub">가장 최근 기록 · ${mdText(last.record.date)}</span><b class="one">${esc(last.title)}</b></span>${I.svg(I.next, 18)}</a>` : ''}
    </div>
  </div>`;
};

const recMode = { get: () => (localStorage.getItem('uri.recMode') === 'album' ? 'album' : 'list'), set: (v) => localStorage.setItem('uri.recMode', v) };
// 사진이 있는 기록의 사진을 날짜 순으로 한 줄로 편다. (앨범에서 넘겨 보기)
function albumShots() {
  return doneItems().filter((it) => it.record.photos.length).map((it) => { const c = coverOf(it.record); return { it, ids: [c, ...it.record.photos.filter((p) => p !== c)] }; });
}
function albumBody() {
  const shots = albumShots();
  if (!shots.length) return '<div class="empty"><div class="body">사진이 들어간 기록이 아직 없어요.<br>기록에 사진을 넣으면 여기에서 크게 넘겨 볼 수 있어요.</div></div>';
  let cur = '';
  return `<div class="album">${shots.map(({ it, ids }) => {
    const yr = it.record.date.slice(0, 4);
    const head = yr !== cur ? `<div class="month yr">${yr}년</div>` : '';
    const big = yr !== cur;
    cur = yr;
    return `${head}<button class="shot photobtn${big ? ' big' : ''}" data-act="album-open" data-arg="${it.id}" aria-label="${esc(it.title)} 사진 크게 보기"><img data-photo="${ids[0]}" alt=""><span class="cap"><b class="one">${esc(it.title)}</b><span>${mdText(it.record.date)} · ${esc(placeLabel(it))}</span></span>${ids.length > 1 ? `<span class="n">${ids.length}</span>` : ''}</button>`;
  }).join('')}</div>`;
}
views.records = () => {
  const list = doneItems();
  const mode = recMode.get();
  let cur = '';
  const body = list.map((it) => {
    const d = parseYmd(it.record.date);
    const m = `${d.getFullYear()}년 ${d.getMonth() + 1}월`;
    const head = m !== cur ? `<div class="month">${m}</div>` : '';
    cur = m;
    return `${head}<a class="rec slim" href="#/item/${it.id}">
      ${it.record.photos.length ? `<span class="mini"><img data-photo="${coverOf(it.record)}" alt=""></span>` : `<span class="mini none" aria-hidden="true">${I.svg(I.camera, 20)}</span>`}
      <span class="col grow" style="gap:2px;min-width:0">
        <span class="t">${esc(it.title)}</span>
        <span class="sub one">${mdText(it.record.date)}${tripText(it.record) ? ' · ' + tripText(it.record) : ''} · ${esc(placeLabel(it))}</span>
        ${it.record.line ? `<span class="sub one">${esc(it.record.line)}</span>` : ''}
      </span>
      <span class="sub" style="flex:none">${it.record.photos.length ? `사진 ${it.record.photos.length}` : ''}</span>
    </a>`;
  }).join('');
  return `<div class="scroll">
    <div class="between" style="align-items:flex-end">
      <div class="col" style="gap:2px"><div class="brand">우리의기록</div><h1 class="h1">데이트 기록</h1></div>
      <a class="btn sm" href="#/write">${I.svg(I.plus, 18, 2.2)}기록하기</a>
    </div>
    ${list.length ? `<div class="between"><div class="sub">함께 다녀온 곳 <span class="strong">${list.length}</span>곳</div><a class="pill" href="#/year">한 해 돌아보기</a></div>
      <div class="seg sm" role="group" aria-label="보는 방식">${[['list', '목록'], ['album', '앨범']].map(([v, l]) => `<button type="button" class="${v === mode ? 'on' : ''}" data-act="rec-view" data-arg="${v}" aria-pressed="${v === mode}">${l}</button>`).join('')}</div>
      ${mode === 'album' ? albumBody() : body}`
      : `<div class="empty"><img src="img/camp.png" alt="캠핑하는 곰과 고양이"><div class="h2">아직 기록이 없어요</div><div class="body">다녀온 곳에 사진과 한 줄을 남겨 보세요.</div><a class="btn sm" href="#/write">${I.svg(I.plus, 18, 2.2)}첫 기록 남기기</a></div>`}
  </div>${nav('records')}`;
};

/* ---------- 우리 지도 ---------- */
views.map = () => {
  const done = doneItems().filter((i) => !i.casual); // 소소한 데이트는 지도에 넣지 않는다
  const scope = ui.mapScope;
  let body;
  if (scope === '국내') {
    const by = {};
    const lost = [];
    done.filter((i) => i.region !== '해외').forEach((i) => { const k = unitKey(i); if (k) (by[k] = by[k] || []).push(i); else lost.push(i); });
    const visited = Object.keys(by);
    if (!UNIT[ui.mapSel]) ui.mapSel = visited[0] || '';
    const sel = ui.mapSel;
    const z = ui.mapZoom;
    const covers = visited.map((k) => { const r = by[k].find((x) => x.record.photos.length); return r ? [k, coverOf(r.record)] : null; }).filter(Boolean);
    const hasCover = new Set(covers.map(([k]) => k));
    const svg = `<svg viewBox="0 0 ${MAP_VIEW[0]} ${MAP_VIEW[1]}" style="width:${z * 100}%" role="img" aria-label="전국 지도. 다녀온 시·군 ${visited.length}곳">
      <defs>${covers.map(([k], i) => `<clipPath id="mc${i}"><path d="${UNIT[k].d}" clip-rule="evenodd"/></clipPath>`).join('')}</defs>
      ${MAP_UNITS.map((u) => `<path class="mu${by[u.k] ? ' v' : ''}" d="${u.d}" fill-rule="evenodd" data-act="map-sel" data-arg="${esc(u.k)}"><title>${esc(u.n)}</title></path>`).join('')}
      ${covers.map(([k, p], i) => { const [x, y, w, h] = UNIT[k].b; return `<image data-photo="${p}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" clip-path="url(#mc${i})" pointer-events="none"/>`; }).join('')}
      ${z >= 2 ? MAP_UNITS.filter((u) => !hasCover.has(u.k)).map((u) => `<text class="ml" x="${u.c[0]}" y="${u.c[1]}">${esc(u.n)}</text>`).join('') : ''}
      ${UNIT[sel] ? `<path class="mo" d="${UNIT[sel].d}"/>` : ''}
    </svg>`;
    const recs = by[sel] || [];
    const want = sel ? bucketItems().filter((i) => unitKey(i) === sel).length : 0;
    const u = UNIT[sel];
    body = `<div class="between">
        <div class="sub">전국 ${MAP_UNITS.length}곳 중 <span class="strong">${visited.length}곳</span>을 채웠어요</div>
        <div class="zoom"><button class="iconbtn" data-act="map-zoom" data-arg="-1" aria-label="지도 작게"${z <= 1 ? ' disabled' : ''}>${I.svg('<path d="M5 12h14"/>', 20)}</button><button class="iconbtn" data-act="map-zoom" data-arg="1" aria-label="지도 크게"${z >= 4 ? ' disabled' : ''}>${I.svg(I.plus, 20)}</button></div>
      </div>
      <div class="mapwrap${z > 1 ? ' zoomed' : ''}">${svg}</div>
      <div class="sub">지도의 지역을 누르면 기록이 보여요. 크게 보면 이름이 나와요.</div>
      ${visited.length ? `<div class="chips">${visited.map((k) => chip(UNIT[k].n, k === sel, 'map-sel', k)).join('')}</div>` : ''}
      ${u ? `<div class="card col" style="gap:6px">
        <div class="h2">${esc(u.s === u.n ? u.n : `${u.s} ${u.n}`)}</div>
        ${recs.length ? recs.map((r) => `<a class="listlink" href="#/item/${r.id}"><div class="col grow" style="gap:0"><div style="font-weight:600;overflow-wrap:anywhere">${esc(r.title)}</div><div class="sub">${tripDates(r.record)}</div></div>${I.svg(I.next, 18)}</a>`).join('')
          : '<div class="body">아직 기록이 없어요. 다녀오면 이 모양이 대표 사진으로 채워져요.</div>'}
        ${want ? `<div class="sub">가고 싶은 곳 ${want}곳이 버킷리스트에 담겨 있어요</div>` : ''}
      </div>` : '<div class="card"><div class="body">아직 채운 곳이 없어요. 기록을 남기면 그 지역 모양이 대표 사진으로 채워져요.</div></div>'}
      ${lost.length ? `<div class="note">시·군을 몰라서 지도에 못 넣은 기록이 ${lost.length}개 있어요. 눌러서 "기록 고치기"로 시·군을 골라 주세요.${lost.map((r) => `<a class="listlink" href="#/item/${r.id}"><span class="grow" style="font-weight:600">${esc(r.title)}</span>${I.svg(I.next, 18)}</a>`).join('')}</div>` : ''}`;
  } else {
    const abroad = S().items.filter((i) => i.region === '해외');
    const by = {};
    const lost = [];
    abroad.forEach((i) => {
      const k = countryKey(i);
      if (!k) { lost.push(i); return; }
      const g = (by[k] = by[k] || { done: [], want: [] });
      (i.status === 'done' ? g.done : g.want).push(i);
    });
    const keys = Object.keys(by).sort((x, y) => by[y].done.length - by[x].done.length || x.localeCompare(y, 'ko'));
    const visited = keys.filter((k) => by[k].done.length);
    if (!NATION[ui.worldSel]) ui.worldSel = keys[0] || '';
    const sel = ui.worldSel;
    const z = ui.worldZoom;
    const covers = visited.map((k) => { const r = by[k].done.find((x) => x.record.photos.length); return r ? [k, coverOf(r.record)] : null; }).filter(Boolean);
    const svg = `<svg viewBox="0 0 ${WORLD_VIEW[0]} ${WORLD_VIEW[1]}" style="width:${z * 100}%" role="img" aria-label="세계 지도. 다녀온 나라 ${visited.length}곳, 가고 싶은 나라 ${keys.length - visited.length}곳">
      <defs>${covers.map(([k], i) => `<clipPath id="wc${i}"><path d="${NATION[k].d}"/></clipPath>`).join('')}</defs>
      ${WORLD.map((u) => `<path class="wu${by[u.n] ? (by[u.n].done.length ? ' v' : ' w') : ''}" d="${u.d}" data-act="world-sel" data-arg="${esc(u.n)}"><title>${esc(u.n)}</title></path>`).join('')}
      ${covers.map(([k, p], i) => { const [x, y, w, h] = NATION[k].b; return `<image data-photo="${p}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" clip-path="url(#wc${i})" pointer-events="none"/>`; }).join('')}
      ${NATION[sel] ? `<path class="mo" d="${NATION[sel].d}"/>` : ''}
    </svg>`;
    const g = by[sel];
    body = `<div class="between">
        <div class="sub">다녀온 나라 <span class="strong">${visited.length}곳</span> · 가고 싶은 나라 <span class="strong">${keys.length - visited.length}곳</span></div>
        <div class="zoom"><button class="iconbtn" data-act="world-zoom" data-arg="-1" aria-label="지도 작게"${z <= 1 ? ' disabled' : ''}>${I.svg('<path d="M5 12h14"/>', 20)}</button><button class="iconbtn" data-act="world-zoom" data-arg="1" aria-label="지도 크게"${z >= 8 ? ' disabled' : ''}>${I.svg(I.plus, 20)}</button></div>
      </div>
      <div class="mapwrap world${z > 1 ? ' zoomed' : ''}">${svg}</div>
      <div class="row sub" style="gap:14px;font-size:12px"><span class="row" style="gap:5px"><b class="sw v"></b>다녀온 나라</span><span class="row" style="gap:5px"><b class="sw w"></b>가고 싶은 나라</span><span>나라를 누르면 이름이 보여요</span></div>
      ${keys.length ? `<div class="chips">${keys.map((k) => chip(k, k === sel, 'world-pick', k)).join('')}</div>` : ''}
      ${NATION[sel] ? `<div class="card col" style="gap:6px">
        <div class="h2">${esc(sel)}</div>
        ${g ? [...g.done, ...g.want].map((r) => `<a class="listlink" href="#/item/${r.id}"><div class="col grow" style="gap:0"><div style="font-weight:600;overflow-wrap:anywhere">${esc(r.title)}</div><div class="sub">${r.status === 'done' ? tripDates(r.record) + ' 다녀옴' : '버킷리스트에 담겨 있어요'}</div></div>${I.svg(I.next, 18)}</a>`).join('')
          : '<div class="body">아직 기록이 없어요. 다녀오면 이 나라 모양이 대표 사진으로 채워져요.</div>'}
      </div>` : '<div class="card"><div class="body">해외로 담거나 기록한 곳이 생기면 그 나라에 색이 칠해지고, 다녀온 나라는 대표 사진으로 채워져요.</div></div>'}
      ${lost.length ? `<div class="note">나라를 못 찾아서 지도에 못 넣은 항목이 ${lost.length}개 있어요. 눌러서 "고치기"로 나라 이름을 다시 적어 주세요. (싱가포르·몰디브처럼 아주 작은 나라는 이 지도에 없어요.)${lost.map((r) => `<a class="listlink" href="#/item/${r.id}"><span class="grow" style="font-weight:600">${esc(r.title)} · ${esc(r.country || '나라 없음')}</span>${I.svg(I.next, 18)}</a>`).join('')}</div>` : ''}`;
  }
  return `<div class="scroll">
    <div class="col"><h1 class="h1">우리 지도</h1><div class="sub">다녀온 곳은 그날의 대표 사진으로 채워져요</div></div>
    <div class="seg">${['국내', '세계'].map((l) => `<button class="${l === scope ? 'on' : ''}" data-act="map-scope" data-arg="${l}" aria-pressed="${l === scope}">${l}</button>`).join('')}</div>
    ${body}
  </div>${nav('map')}`;
};

/* ---------- 여행 추천 ---------- */

/* ---------- 설정 ---------- */
views.settings = () => {
  const f = ui.form;
  const s = S().settings;
  return `<div class="scroll">
    ${backBar('둘만 보는 공간', 'home')}
    ${privacyCard()}
    ${s.alone ? inviteCard() : `<div class="note">${esc(s.names[0])}님과 ${esc(s.names[1])}님, 두 계정이 연결되어 있어요.</div>`}
    <div class="card col" style="gap:8px">
      <div class="h2">Face ID · 지문 잠금</div>
      <div class="body">${bio.id ? '켜져 있어요. 앱을 열 때마다 이 폰에서 본인 확인을 해요.' : '켜 두면 앱을 열 때마다 이 폰의 Face ID나 지문으로 확인해요. 폰마다 따로 켜요.'}</div>
      ${bio.id ? '<button class="btn sm light" data-act="bio-off" style="align-self:flex-start">잠금 끄기</button>'
        : bio.can ? '<button class="btn sm" data-act="bio-on" style="align-self:flex-start">잠금 켜기</button>'
        : '<div class="sub">이 기기나 브라우저에서는 쓸 수 없어요. 폰에 Face ID·지문이 등록되어 있는지 확인해 주세요.</div>'}
    </div>
    <div class="card col" style="gap:8px">
      <div class="h2">알림</div>
      <div class="body">${push.on ? '켜져 있어요. 애인이 메시지를 보내거나 일정·기록을 남기면 이 폰에 알림이 와요. 알림에는 글 내용이 보이지 않아요.' : '켜 두면 앱을 닫아도 새 메시지와 일정·기록 소식이 알림으로 와요. 폰마다 따로 켜요.'}</div>
      ${push.on ? '<button class="btn sm light" data-act="push-off" style="align-self:flex-start">알림 끄기</button>'
        : push.denied ? '<div class="sub">이 폰에서 알림이 막혀 있어요. 폰 설정에서 이 앱(또는 브라우저)의 알림을 허용한 뒤 다시 눌러 주세요.</div>'
        : push.can ? '<button class="btn sm" data-act="push-on" style="align-self:flex-start">알림 켜기</button>'
        : '<div class="sub">이 화면에서는 알림을 켤 수 없어요. 아이폰은 공유 → "홈 화면에 추가"로 설치한 앱에서 켜 주세요.</div>'}
    </div>
    <form data-form="settings" class="col" style="gap:14px" novalidate>
      <label class="field"><span>내 이름</span><input class="input" name="name" value="${esc(f.name)}" maxlength="10" autocomplete="off"></label>
      <label class="field"><span>사귀기 시작한 날</span><input class="input" type="date" name="start" value="${esc(f.start)}" max="${ymd(today())}"></label>
      ${ui.err ? `<div class="err" role="alert">${esc(ui.err)}</div>` : ''}
      <button class="btn" type="submit">저장</button>
    </form>
    <button class="btn light" data-act="policy">개인정보 안내 보기</button>
    <button class="btn light" data-act="logout">${I.svg(I.lock, 18)}로그아웃</button>
    <button class="btn light" data-act="export">자료 내려받기</button>
    <button class="btn text danger" data-act="wipe" style="align-self:center">모든 기록 지우기</button>
    <button class="btn text danger" data-act="quit" style="align-self:center">계정 탈퇴</button>
  </div>`;
};

/* ---------- 동작 ---------- */
function friendly(e) {
  const m = (e && e.message) || '';
  if (/Invalid login credentials/i.test(m)) return '이메일이나 비밀번호가 달라요.';
  if (/already registered/i.test(m)) return '이미 가입된 이메일이에요. 로그인해 주세요.';
  if (/Email not confirmed/i.test(m)) return '메일함에서 확인 링크를 먼저 눌러 주세요.';
  if (/expired|invalid.*(token|otp)|otp.*invalid/i.test(m)) return '확인 코드가 틀렸거나 시간이 지났어요. 다시 받아 주세요.';
  if (/security purposes|rate limit|too many/i.test(m)) return '요청이 너무 잦아요. 잠시 뒤에 다시 해 주세요.';
  if (/password/i.test(m)) return '비밀번호가 너무 짧거나 쉬워요. 다른 걸로 정해 주세요.';
  if (/valid email|invalid.*email/i.test(m)) return '이메일 주소를 다시 확인해 주세요.';
  if (/URI_BAD_CODE/.test(m)) return '초대 코드가 맞지 않아요. 다시 확인해 주세요.';
  if (/URI_FULL/.test(m)) return '이 공간에는 이미 두 사람이 들어와 있어요.';
  if (/URI_ALREADY/.test(m)) return '지금 공간에 기록이나 대화가 있거나 이미 두 사람이 연결되어 있어서 옮길 수 없어요.';
  if (/URI_OWN_CODE/.test(m)) return '내 공간의 코드예요. 애인에게 받은 코드를 넣어 주세요.';
  if (/could not find|does not exist|schema cache/i.test(m)) return '보관소 설정이 아직 안 끝났어요. (setup.sql 실행 필요)';
  console.error(e);
  return '잘 안 됐어요. 인터넷 연결을 확인하고 다시 해 주세요.';
}
const newItem = (f, place, extra = {}) => ({ id: store.id(), title: f.title.trim(), url: '', ...place, kind: f.kind, note: '', by: me(), createdAt: Date.now(), status: 'bucket', comments: [], record: null, ...extra });

const submit = {
  async auth(f) {
    const email = (f.email || '').trim();
    ui.info = '';
    if (!/^\S+@\S+\.\S+$/.test(email)) return '이메일 주소를 적어 주세요.';
    if (!f.pass) return '비밀번호를 적어 주세요.';
    if (ui.authMode === 'up') {
      if (f.pass.length < 8) return '비밀번호는 8글자 이상으로 정해 주세요.';
      if (!f.agree) return '"안내 보기"로 개인정보 안내를 읽고, 동의에 체크해 주세요.';
      const signedIn = await store.signUp(email, f.pass, POLICY);
      if (!signedIn) {
        ui.authMode = 'in';
        ui.info = '확인 메일을 보냈어요. 메일 속 링크를 누른 뒤 여기서 로그인해 주세요.';
        render();
        return;
      }
    } else {
      await store.signIn(email, f.pass);
    }
    bio.open = true;
    ui.info = '';
    ui.form = {};
    lastKey = '';
    go(sessionStorage.getItem('uri.share') && S().settings ? 'add' : 'home');
  },
  async reset(f) {
    const email = (f.email || '').trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) return '이메일 주소를 적어 주세요.';
    await store.sendCode(email, 'reset');
    ui.form = { email }; ui.err = ''; ui.authMode = 'reset2';
    ui.info = '가입된 이메일이면 확인 코드가 갔어요. 안 보이면 스팸함도 봐 주세요.';
    render();
  },
  async reset2(f) {
    const code = (f.otp || '').replace(/\D/g, '');
    if (code.length < 6) return '메일로 받은 확인 코드를 적어 주세요.';
    if (!f.pass || f.pass.length < 8) return '새 비밀번호는 8글자 이상으로 정해 주세요.';
    await store.checkCode(ui.form.email, code, 'reset');
    try { await store.newPassword(f.pass); }
    catch (e) {
      // 확인 코드는 한 번 쓰면 끝이라, 반쯤 로그인된 채로 두지 않고 처음부터 다시 하게 한다.
      const why = friendly(e);
      await store.signOut();
      ui.authMode = 'reset';
      return `${why} 확인 코드를 다시 받아서 해 주세요.`;
    }
    bio.open = true;
    ui.info = ''; ui.form = {}; ui.authMode = 'in'; lastKey = '';
    toast('비밀번호를 바꿨어요');
    go('home');
  },
  async unlock(f) {
    const code = (f.otp || '').replace(/\D/g, '');
    if (code.length < 6) return '메일로 받은 확인 코드를 적어 주세요.';
    await store.checkCode(store.user.email, code, 'login');
    if (!(await store.unlockJoin())) return '아직 풀지 못했어요. 코드를 다시 받아 주세요.';
    sessionStorage.removeItem('uri.joinLock');
    ui.unlockSent = false; ui.err = '';
    toast('잠금을 풀었어요');
    render();
  },
  async space(f) {
    const name = (f.name || '').trim();
    if (ui.spaceMode === 'join') {
      if (!(f.code || '').trim()) return '초대 코드를 적어 주세요.';
      if (!name) return '내 이름을 적어 주세요.';
      const r = await store.joinSpace(f.code.trim(), name);
      if (r.status === 'locked') { sessionStorage.setItem('uri.joinLock', String(new Date(r.until).getTime())); ui.unlockSent = false; ui.err = ''; render(); return; }
      if (r.status === 'bad') return `초대 코드가 맞지 않아요. ${r.left}번 더 틀리면 잠겨요.`;
    } else {
      if (!name) return '내 이름을 적어 주세요.';
      if (!f.start) return '사귀기 시작한 날을 골라 주세요.';
      if (f.start > ymd(today())) return '사귀기 시작한 날이 오늘보다 뒤예요.';
      await store.createSpace(name, f.start);
    }
    ui.form = {};
    lastKey = '';
    go('home');
  },
  async rejoin(f) {
    const name = (f.name || '').trim();
    if (!(f.code || '').trim()) return '초대 코드를 적어 주세요.';
    if (!name) return '내 이름을 적어 주세요.';
    const r = await store.joinSpace(f.code.trim(), name);
    if (r.status === 'locked') { sessionStorage.setItem('uri.joinLock', String(new Date(r.until).getTime())); ui.err = ''; render(); return; }
    if (r.status === 'bad') return `초대 코드가 맞지 않아요. ${r.left}번 더 틀리면 잠겨요.`;
    ui.form = {};
    lastKey = '';
    toast('애인의 공간으로 들어왔어요');
    go('home');
  },
  async add(_, form) {
    const f = ui.form;
    const url = cleanUrl(f.url);
    if (url === null) return '링크 주소가 올바르지 않아요. 다시 붙여넣어 주세요.';
    if (!f.title.trim()) return '이름을 적어 주세요.';
    const place = readPlace(f);
    if (place.error) return place.error;
    const old = form.dataset.id ? findItem(form.dataset.id) : null;
    if (old) {
      const before = { ...old };
      Object.assign(old, { title: f.title.trim(), url, ...place, kind: f.kind, note: f.note.trim() });
      try { await store.saveItem(old); } catch (e) { Object.assign(old, before); throw e; }
      toast('고쳤어요');
      go('item/' + old.id);
      return;
    }
    await store.saveItem(newItem(f, place, { url, note: f.note.trim() }));
    lastRegion.set(f.region);
    ui.bucket = { region: '전체', kind: '전체' };
    ping('bucket');
    toast('버킷리스트에 담았어요');
    go('bucket');
  },
  async event(_, form) {
    const f = ui.form;
    if (!f.title.trim()) return '무슨 일정인지 적어 주세요.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date || '')) return '날짜를 골라 주세요.';
    const old = form.dataset.id ? findItem(form.dataset.id) : null;
    const patch = { title: f.title.trim(), date: f.date, time: /^\d{2}:\d{2}$/.test(f.time || '') ? f.time : '', note: (f.note || '').trim() };
    if (old) {
      const before = { ...old };
      Object.assign(old, patch);
      try { await store.saveItem(old); } catch (e) { Object.assign(old, before); throw e; }
    } else {
      await store.saveItem({ id: 'cal-' + store.id(), type: 'event', ...patch, by: me(), createdAt: Date.now() });
      ping('event');
    }
    ui.calDay = f.date;
    ui.calMonth = f.date.slice(0, 7);
    toast('일정을 저장했어요');
    go('cal');
  },
  async memo(_, form) {
    const f = ui.form;
    const text = (f.text || '').trim();
    const title = f.title.trim() || text.split('\n')[0].slice(0, 20);
    if (!title) return '제목이나 내용을 적어 주세요.';
    const old = form.dataset.id ? findItem(form.dataset.id) : null;
    const patch = { title, text, updatedAt: Date.now(), updatedBy: me() };
    if (old) {
      const before = { ...old };
      Object.assign(old, patch);
      try { await store.saveItem(old); } catch (e) { Object.assign(old, before); throw e; }
    } else {
      await store.saveItem({ id: 'memo-' + store.id(), type: 'memo', ...patch, by: me() });
      ping('memo');
    }
    toast('메모를 저장했어요');
    go('memos');
  },
  async chat(data, form) {
    const text = (data.text || '').trim();
    if (!text) return;
    const input = form.querySelector('input[name=text]');
    if (form.dataset.edit) {
      const id = form.dataset.edit;
      await store.editMsg(id, text.slice(0, 1000));
      chatEdit(null);
      drawChat();
      toast('메시지를 고쳤어요');
      return;
    }
    input.value = '';
    ui.form.text = '';
    const p = store.sendMsg(text.slice(0, 1000));
    drawChat(true);
    input.focus();
    try { await p; } catch (e) {
      // 못 보낸 글은 입력 칸에 돌려놓는다. 그 사이 새로 쓰던 글이 있으면 앞에 붙인다.
      const now = $app.querySelector('.chatbar input[name=text]');
      if (now && !now.form.dataset.edit) { now.value = [text, now.value].filter(Boolean).join(' '); ui.form.text = now.value; }
      drawChat();
      throw e;
    }
    ping('chat');
    drawChat();
  },
  async comment() {
    const id = route().arg;
    const text = (ui.form.comment || '').trim();
    if (!text) return;
    await store.refreshItem(id);
    const it = findItem(id);
    if (!it) { toast('지워진 항목이에요'); go('bucket'); return; }
    it.comments.push({ by: me(), text, at: Date.now() });
    try { await store.saveItem(it); } catch (e) { it.comments.pop(); throw e; }
    ui.form.comment = '';
    render();
    const inp = $app.querySelector('input[name=comment]');
    if (inp) inp.focus();
  },
  async write(_, form) {
    const f = ui.form;
    if (ui.busy) return '사진을 올리는 중이에요. 잠시만 기다려 주세요.';
    if (!f.title.trim()) return f.casual ? '장소를 적어 주세요.' : '어디 다녀왔는지 적어 주세요.';
    const place = f.casual ? { region: '', area: f.area.trim(), sgg: '', continent: '', country: '' } : readPlace(f, true);
    if (place.error) return place.error;
    if (!f.date) return '다녀온 날을 골라 주세요.';
    if (f.date > ymd(today())) return '다녀온 날이 오늘보다 뒤예요.';
    if (!f.photos.length && !f.line.trim()) return '사진이나 한 줄 중 하나는 남겨 주세요.';
    let it = form.dataset.id ? findItem(form.dataset.id) : null;
    if (!it) it = newItem(f, place);
    const before = { title: it.title, region: it.region, area: it.area, sgg: it.sgg, continent: it.continent, country: it.country, kind: it.kind, status: it.status, record: it.record, casual: it.casual };
    Object.assign(it, { title: f.title.trim(), ...place, kind: f.casual ? '데이트' : (f.kind === '데이트' ? '기타' : f.kind), status: 'done', casual: !!f.casual });
    it.record = {
      date: f.date, nights: f.casual ? 0 : Math.max(0, Math.min(14, parseInt(f.nights, 10) || 0)), line: f.line.trim(),
      photos: f.photos.slice(), cover: f.photos.includes(f.cover) ? f.cover : f.photos[0] || '',
      by: (before.record && before.record.by) || me(),
    };
    try { await store.saveItem(it); } catch (e) { Object.assign(it, before); throw e; }
    if (!f.casual) lastRegion.set(f.region);
    const gone = (f.orig || []).filter((p) => !f.photos.includes(p));
    if (gone.length) photos.remove(gone).catch(() => {});
    if (!it.casual && it.region !== '해외') { ui.mapSel = unitKey(it); ui.mapScope = '국내'; }
    ping('record');
    ui.form = {};
    toast('기록으로 저장했어요');
    go('records');
  },
  async settings() {
    const f = ui.form;
    const name = (f.name || '').trim();
    const s = S().settings;
    if (!name) return '내 이름을 적어 주세요.';
    if (!s.alone && s.names.some((n, i) => n === name && s.ids[i] !== s.me)) return '애인과 같은 이름이에요. 구분되게 적어 주세요.';
    if (!f.start || f.start > ymd(today())) return '사귀기 시작한 날을 확인해 주세요.';
    if (name !== s.myName) await store.saveMyName(name);
    if (f.start !== s.start) await store.saveSpace({ start: f.start });
    toast('저장했어요');
    go('home');
  },
};

const act = {
  'f-region': (v) => { ui.bucket.region = v; render(); },
  'rec-mode': (v) => {
    const f = ui.form;
    if (!!v === !!f.casual) return;
    f.casual = !!v;
    if (!v && (!f.region || f.region === '')) { const last = lastRegion.get(); f.region = last === '해외' ? '부산' : last; f.sgg = guessUnit(f.region, f.area || ''); }
    ui.err = '';
    render();
  },
  'place-scope': (v) => {
    const f = ui.form;
    if ((v === '해외') === (f.region === '해외')) return;
    if (v === '해외') { f.region = '해외'; f.sgg = ''; }
    else { const last = lastRegion.get(); f.region = last === '해외' ? '부산' : last; f.sgg = guessUnit(f.region, f.area || ''); }
    render();
  },
  'f-kind': (v) => { ui.bucket.kind = v; render(); },
  'set-kind': (v) => { ui.form.kind = v; render(); },
  'draft-drop': () => {
    const f = ui.form;
    const extra = (f.photos || []).filter((p) => !(f.orig || []).includes(p));
    if (extra.length) photos.remove(extra).catch(() => {});
    draftClear();
    ui.err = '';
    initForm(route());
    render();
    toast('새로 쓸 수 있게 비웠어요');
  },
  'map-scope': (v) => { ui.mapScope = v; render(); },
  'map-sel': (v) => { ui.mapSel = v; render(); },
  'cal-day': (d) => { ui.calDay = d; render(); },
  'cal-month': (n) => {
    const [y, m] = ui.calMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + Number(n), 1);
    ui.calMonth = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    render();
  },
  'cal-today': () => { ui.calDay = ymd(new Date()); ui.calMonth = ui.calDay.slice(0, 7); render(); },
  'del-plain': async (id) => {
    const it = findItem(id);
    if (!it) return;
    const what = it.type === 'event' ? '일정' : '메모';
    if (!(await ask({ title: `"${it.title}" ${what}${what === '메모' ? '를' : '을'} 지울까요?`, body: '애인 폰에서도 사라지고 되돌릴 수 없어요.', ok: '지우기', danger: true }))) return;
    await store.removeItem(id);
    toast('지웠어요');
    go(it.type === 'event' ? 'cal' : 'memos');
  },
  quick: () => quickSheet(),
  policy: () => policySheet(),
  agree: async () => { await store.agree(POLICY); ui.err = ''; lastKey = ''; onRoute(); },
  'rec-view': (v) => { recMode.set(v); render(); },
  'album-open': (id) => {
    const shots = albumShots();
    const ids = shots.flatMap((s) => s.ids);
    const caps = shots.flatMap((s) => s.ids.map(() => ({ id: s.it.id, t: s.it.title, s: fullDate(s.it.record.date) })));
    const at = shots.findIndex((s) => s.it.id === id);
    if (at < 0) return;
    viewPhotos(ids, shots.slice(0, at).reduce((n, s) => n + s.ids.length, 0), caps);
  },
  'keep-drop': async (id) => { await store.removeItem(id); toast('간직한 말에서 뺐어요'); render(); },
  'hit-msg': (id) => { const m = searchHits.list.find((x) => x.id === id); if (m) msgSheet(m); },
  'chat-save': (url) => { sessionStorage.setItem('uri.share', url); go('add'); },
  'view-photo': (i) => {
    const it = findItem(route().arg);
    if (!it || !it.record) return;
    const c = coverOf(it.record);
    viewPhotos([c, ...it.record.photos.filter((p) => p !== c)], Number(i) || 0);
  },
  'world-sel': (v) => { ui.worldSel = v; render(); },
  'world-pick': (v) => { ui.worldSel = v; if (ui.worldZoom < 4) ui.worldZoom = 4; ui.mapFocus = true; render(); },
  'world-zoom': (v) => { ui.worldZoom = Math.max(1, Math.min(8, Number(v) > 0 ? ui.worldZoom * 2 : ui.worldZoom / 2)); ui.mapFocus = true; render(); },
  'map-zoom': (v) => { ui.mapZoom = Math.max(1, Math.min(4, ui.mapZoom + Number(v))); ui.mapFocus = true; render(); },
  'travel-scope': (v) => { ui.travelScope = v; render(); },
  'auth-go': (v) => { ui.authMode = v; ui.err = ''; ui.info = ''; render(); },
  'unlock-send': async () => {
    await store.sendCode(store.user.email, 'login');
    ui.unlockSent = true; ui.err = '';
    toast('확인 코드를 보냈어요');
    render();
  },
  quit: async () => {
    const alone = S().settings.alone;
    if (!(await ask({ title: '정말 탈퇴할까요?', body: alone ? '계정과 우리 공간의 기록·사진이 모두 지워지고 되돌릴 수 없어요.' : '내 계정이 지워지고 되돌릴 수 없어요. 함께 쓴 기록과 사진은 애인 계정에 그대로 남아요. 모두 없애려면 먼저 "모든 기록 지우기"를 해 주세요.', ok: '탈퇴하기', danger: true }))) return;
    if (push.on) await push.disable().catch(() => {});
    await store.deleteAccount();
    bio.disable();
    ui.form = {}; ui.err = ''; ui.info = '계정을 지웠어요. 그동안 고마웠어요.'; ui.authMode = 'in'; lastKey = ''; draftClear(); clearSearch();
    go('home');
  },
  'auth-mode': () => { ui.authMode = ui.authMode === 'up' ? 'in' : 'up'; ui.err = ''; ui.info = ''; render(); },
  'space-mode': (v) => { ui.spaceMode = v; ui.err = ''; render(); },
  'bio-on': async () => {
    try { await bio.enable(); toast('잠금을 켰어요'); }
    catch { toast('켜지 못했어요. 다시 시도해 주세요'); }
    render();
  },
  'push-on': async () => {
    try { await push.enable(); toast('알림을 켰어요'); }
    catch (e) {
      toast(e && e.message === 'URI_PUSH_DENIED' ? '알림 허용을 눌러야 켤 수 있어요' : '알림을 켜지 못했어요 (' + String((e && (e.name + ': ' + e.message)) || e).slice(0, 80) + ')');
    }
    render();
  },
  'push-off': async () => { try { await push.disable(); toast('알림을 껐어요'); } catch { toast('끄지 못했어요. 다시 시도해 주세요'); } render(); },
  'bio-off': () => { bio.disable(); toast('잠금을 껐어요'); render(); },
  'bio-unlock': async () => {
    try { await bio.unlock(); ui.err = ''; onRoute(); }
    catch { ui.err = '확인하지 못했어요. 다시 눌러 주세요.'; render(); }
  },
  'bio-fallback': async () => {
    if (push.on) await push.disable().catch(() => {}); // 로그아웃한 폰에는 알림이 가지 않게
    await store.signOut();
    bio.disable();
    ui.form = {}; ui.err = ''; ui.authMode = 'in'; lastKey = ''; draftClear(); clearSearch();
    ui.info = '비밀번호로 로그인한 뒤 설정에서 잠금을 다시 켤 수 있어요.';
    go('home');
  },
  'copy-code': async () => {
    try { await navigator.clipboard.writeText(S().settings.code); toast('초대 코드를 복사했어요'); }
    catch { toast('복사하지 못했어요. 코드를 직접 적어 보내 주세요'); }
    render();
  },
  taste: async (v) => {
    const t = S().tastes;
    const i = t.indexOf(v);
    if (i >= 0) t.splice(i, 1); else t.push(v);
    render();
    await store.saveSpace();
  },
  'pick-place': async (name) => {
    const p = PLACES.find((x) => x.name === name);
    if (!p) return;
    const place = { region: p.scope === '해외' ? '해외' : p.region, area: p.area || '', continent: p.continent || '', country: p.country || '' };
    await store.saveItem(newItem({ title: p.name, kind: p.kind }, place, { note: p.desc }));
    toast('버킷리스트에 담았어요');
    render();
  },
  'paste-info': async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) { toast('복사해 둔 글이 없어요'); return; }
      ui.form.info = text.slice(0, 2000);
      act['fill-info']();
    } catch { toast('붙여넣기 권한이 없어요. 칸을 길게 눌러 직접 붙여넣어 주세요'); }
  },
  'fill-info': () => {
    const text = (ui.form.info || '').trim();
    if (!text) { toast('먼저 본문이나 댓글을 붙여넣어 주세요'); return; }
    const got = fillFromInfo(text);
    toast(got.length ? `${got.join('·')} 칸을 채웠어요. 맞는지 확인해 주세요` : '가게 정보를 찾지 못했어요. 직접 적어 주세요');
    render();
  },
  paste: async () => {
    try {
      const text = await navigator.clipboard.readText();
      const url = cleanUrl(text);
      if (!url) { ui.err = '복사해 둔 링크를 찾지 못했어요. 링크를 복사한 뒤 다시 눌러 주세요.'; }
      else { ui.form.url = url; ui.err = ''; setTimeout(lookupLink, 0); }
    } catch {
      ui.err = '붙여넣기 권한이 없어요. 링크 칸을 길게 눌러 직접 붙여넣어 주세요.';
    }
    render();
  },
  'set-cover': (id) => { ui.form.cover = id; render(); },
  'rm-photo': async (id) => {
    ui.form.photos = ui.form.photos.filter((p) => p !== id);
    render();
    // 이미 저장된 기록의 사진은 "고친 내용 저장"을 눌러야 진짜로 지운다.
    if (!(ui.form.orig || []).includes(id)) await photos.remove([id]);
  },
  delete: async (id) => {
    const it = findItem(id);
    if (!it) return;
    if (!(await ask({ title: `"${it.title}" 항목을 지울까요?`, body: '사진과 댓글도 함께 지워지고 되돌릴 수 없어요.', ok: '지우기', danger: true }))) return;
    if (it.record) await photos.remove(it.record.photos);
    const back = it.status === 'done' ? 'records' : 'bucket';
    await store.removeItem(id);
    toast('지웠어요');
    go(back);
  },
  logout: async () => {
    if (S().settings && !(await ask({ title: '로그아웃할까요?', body: '기록은 그대로 남아 있고, 다시 로그인하면 볼 수 있어요.', ok: '로그아웃' }))) return;
    if (push.on) await push.disable().catch(() => {}); // 로그아웃한 폰에는 알림이 가지 않게
    await store.signOut();
    bio.disable();
    ui.form = {}; ui.err = ''; ui.info = ''; ui.authMode = 'in'; lastKey = ''; draftClear(); clearSearch();
    go('home');
  },
  wipe: async () => {
    if (!(await ask({ title: '모든 기록을 지울까요?', body: '버킷리스트, 기록, 사진, 일정, 메모, 간직한 말이 애인 폰에서도 사라지고 되돌릴 수 없어요. 대화는 남아요.', ok: '모두 지우기', danger: true }))) return;
    await store.wipe();
    toast('모두 지웠어요');
    go('home');
  },
  export: async () => {
    const out = JSON.parse(JSON.stringify(S()));
    out.msgs = await store.allMsgs().catch(() => out.msgs); // 대화는 폰에 받아 둔 최근 것 말고 전체를 담는다
    out.photos = {};
    for (const it of out.items) {
      for (const id of (it.record ? it.record.photos : [])) {
        const blob = await photos.getBlob(id);
        if (blob) out.photos[id] = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' }));
    a.download = `우리의기록_${ymd(today())}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('자료를 내려받았어요');
    render();
  },
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  e.preventDefault();
  const fn = act[b.dataset.act];
  if (fn) Promise.resolve().then(() => fn(b.dataset.arg)).catch((err) => { toast(friendly(err)); render(); });
});
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.name && el.type !== 'file' && el.type !== 'password') { ui.form[el.name] = el.type === 'checkbox' ? (el.checked ? 'on' : '') : el.value; draftSave(); }
  if (el.name === 'q' && route().name === 'search') { ui.searchQ = el.value; drawSearch(); searchChat(); return; }
  if (el.name === 'area' && ui.form.region !== '해외' && !ui.form.casual && el.form) {
    const g = guessSido(el.value);
    const sel = el.form.querySelector('select[name=region]');
    if (g && sel) { ui.form.region = g; sel.value = g; }
    const k = guessUnit(ui.form.region, el.value);
    if (k || g) ui.form.sgg = k;
    // 글자를 치는 중이라 화면을 다시 그리지 않고 필요한 칸만 고친다.
    const box = el.form.querySelector('[data-sgg-field]');
    if (box) { box.hidden = METRO.includes(ui.form.region); box.querySelector('select').innerHTML = sggOptions(ui.form); }
    const hint = el.form.querySelector('[data-city-hint]');
    if (hint) hint.textContent = unitHint(ui.form);
  }
});
document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.hasAttribute('data-rerender')) {
    ui.form[el.name] = el.value;
    if (el.name === 'region') ui.form.sgg = guessUnit(el.value, ui.form.area || '');
    render();
    return;
  }
  if (el.hasAttribute('data-sgg')) { ui.form.sgg = el.value; render(); return; }
  if (el.name === 'url' && route().name === 'add') { lookupLink(); return; }
  if (el.hasAttribute('data-photo-input')) {
    const form = ui.form;
    const files = [...el.files].filter((f) => f.type.startsWith('image/')).slice(0, Math.max(0, MAX_PHOTOS - form.photos.length));
    const over = el.files.length > files.length;
    if (!files.length) { if (over) { ui.err = `사진은 한 기록에 ${MAX_PHOTOS}장까지 담을 수 있어요.`; render(); } return; }
    ui.err = '';
    let n = 0;
    for (const f of files) {
      n += 1;
      ui.busy = `${n}/${files.length}`; render();
      try { form.photos.push(await photos.add(f)); }
      catch { ui.err = '올리지 못한 사진이 있어요. 연결을 확인하고 다시 골라 주세요.'; }
    }
    if (over && !ui.err) ui.err = `사진은 한 기록에 ${MAX_PHOTOS}장까지 담을 수 있어요. 제일 마음에 드는 사진으로 골라 주세요.`;
    ui.busy = false; render();
  }
});
let sending = false;
document.addEventListener('submit', async (e) => {
  const form = e.target.closest('[data-form]');
  if (!form) return;
  e.preventDefault();
  // 대화는 앞 메시지가 가는 중이어도 바로 이어서 보낼 수 있다.
  if (form.dataset.form === 'chat' && !form.dataset.edit) {
    submit.chat(Object.fromEntries(new FormData(form)), form).catch((ex) => toast(friendly(ex)));
    return;
  }
  if (sending) return;
  sending = true;
  const btn = form.querySelector('button[type=submit]');
  if (btn) { btn.classList.add('busy'); btn.setAttribute('aria-busy', 'true'); }
  const data = Object.fromEntries(new FormData(form));
  Object.keys(data).forEach((k) => { if (typeof data[k] === 'string' && k !== 'pass') ui.form[k] = data[k]; });
  let err;
  try { err = await submit[form.dataset.form](data, form); }
  catch (ex) { err = friendly(ex); }
  sending = false;
  if (btn && btn.isConnected) { btn.classList.remove('busy'); btn.removeAttribute('aria-busy'); }
  if (typeof err !== 'string' && DRAFT_ON.includes(form.dataset.form)) draftClear();
  if (typeof err === 'string') {
    ui.err = err;
    render();
    const box = $app.querySelector('.err');
    if (box) box.scrollIntoView({ block: 'center' });
  }
});
window.addEventListener('hashchange', onRoute);

// 애인이 올린 것을 받아 오기: 화면을 옮기거나 앱으로 돌아올 때 새로 읽는다.
let lastSync = Date.now();
async function sync() {
  if (!store.user || !S().settings || Date.now() - lastSync < 10000) return;
  lastSync = Date.now();
  const before = S().msgs.map((m) => m.id + m.text).join('|');
  let changed;
  try { changed = await store.load(); } catch { return; }
  if (before !== S().msgs.map((m) => m.id + m.text).join('|')) paintDot();
  const el = document.activeElement;
  const typing = el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
  if (route().name === 'chat') { drawChat(); return; }
  if (!changed) return; // 달라진 게 없으면 화면을 다시 그리지 않는다
  if (!typing && !['add', 'write', 'settings', 'event', 'memo'].includes(route().name)) render();
}
window.addEventListener('hashchange', sync);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { bio.hiddenAt = Date.now(); return; }
  // 3분 넘게 다른 앱에 있다 돌아오면 다시 잠근다.
  if (bio.id && bio.open && bio.hiddenAt && Date.now() - bio.hiddenAt > 180000) { bio.open = false; render(); return; }
  sync();
});

// 다른 앱에서 "공유"로 넘어온 링크 받기 (홈 화면에 추가한 뒤부터 쓰인다)
(() => {
  const q = new URLSearchParams(location.search);
  const shared = cleanUrl(q.get('url') || '') || cleanUrl(q.get('text') || '');
  if (shared) {
    sessionStorage.setItem('uri.share', shared);
    // 같이 넘어온 글(영상 설명 등)도 받아 둔다. 링크만 들어 있으면 버린다.
    const words = [q.get('title') || '', q.get('text') || ''].join('\n').replace(/https?:\/\/\S+/g, '').trim().slice(0, 2000);
    if (words.length > 3) sessionStorage.setItem('uri.shareText', words); else sessionStorage.removeItem('uri.shareText');
    history.replaceState(null, '', location.pathname + '#/add');
  }
})();

// 글씨체는 첫 화면을 붙잡지 않게 나중에 받는다. 그동안은 폰 글씨체로 보인다.
requestAnimationFrame(() => setTimeout(() => {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;600;700&family=Noto+Serif+KR:wght@700;900&display=swap';
  document.head.appendChild(l);
}, 0));
// 앱 파일을 폰에 보관해 두고, 다음부터 바로 연다.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

render();
Promise.all([store.init(), bio.check()])
  .then(() => '', (e) => friendly(e))
  .then((msg) => {
    ui.boot = false; lastKey = ''; onRoute();
    if (msg) { ui.err = msg; render(); }
    if (store.hydrated) { lastSync = 0; sync(); } // 지난 내용으로 먼저 보여 줬으니 곧바로 새 내용을 받아 온다
    push.check().then(() => { if (route().name === 'settings') render(); }); // 알림 확인은 화면을 기다리게 하지 않는다
  });

// 새 버전이 올라왔으면 스스로 새로 받는다. (폰은 예전 파일을 10분쯤 기억하기 때문)
const VER = 46;
let verAt = 0;
async function checkVersion() {
  if (Date.now() - verAt < 60000) return;
  verAt = Date.now();
  try {
    const html = await (await fetch('index.html?t=' + Date.now(), { cache: 'no-store' })).text();
    const n = Number((html.match(/app\.js\?v=(\d+)/) || [])[1]);
    if (!n || n <= VER || sessionStorage.getItem('uri.upd') === String(n)) return;
    const el = document.activeElement;
    if (el && /^(INPUT|TEXTAREA)$/.test(el.tagName) && el.value) { verAt = 0; return; } // 글 쓰는 중이면 나중에
    sessionStorage.setItem('uri.upd', String(n));
    location.replace(location.pathname + '?u=' + n + location.hash);
  } catch { /* 인터넷이 없으면 다음에 */ }
}
checkVersion();
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });
setInterval(() => { if (!document.hidden) checkVersion(); }, 120000);
