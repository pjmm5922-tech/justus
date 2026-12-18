// 자료 보관 담당. 인터넷 보관소(Supabase)에 저장하고, 로그인한 두 사람만 열 수 있다.
// 잠금 규칙은 supabase/setup.sql 에 있다.

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
const ok = ({ data, error }) => { if (error) throw error; return data; };

let user = null;
let space = null;
let members = [];
const items = [];
const msgs = []; // 둘만의 대화. 같은 표에 'msg-'로 시작하는 번호로 넣어 같은 잠금 규칙을 쓴다.

// 지난번에 받은 내용을 폰에 적어 두었다가, 다음에 열 때 바로 보여 준다. (로그아웃하면 지운다)
const SNAP = 'uri.snap';
let snapTimer;
function saveSnap() {
  clearTimeout(snapTimer);
  snapTimer = setTimeout(() => {
    if (!user || !space) return;
    try { localStorage.setItem(SNAP, JSON.stringify({ uid: user.id, space, members, items, msgs: msgs.filter((m) => !m.pending).slice(-100) })); }
    catch { localStorage.removeItem(SNAP); } // 저장 공간이 모자라면 그냥 건너뛴다
  }, 300);
}
function readSnap() {
  try {
    const s = JSON.parse(localStorage.getItem(SNAP) || 'null');
    if (!s || s.uid !== user.id || !s.space || !Array.isArray(s.members) || !s.members.length) return false;
    space = s.space; members = s.members;
    items.splice(0, items.length, ...(s.items || []));
    msgs.splice(0, msgs.length, ...(s.msgs || []));
    return true;
  } catch { return false; }
}

export const store = {
  hydrated: false, // 지난 내용으로 먼저 그렸으면 true. 이때는 앱이 곧바로 새 내용을 다시 받는다.
  get user() { return user; },
  get state() {
    const settings = space ? {
      ids: members.map((m) => m.user_id),
      names: [members[0].name, members[1] ? members[1].name : '애인'],
      me: user.id,
      myName: (members.find((m) => m.user_id === user.id) || {}).name || '',
      start: space.data.start,
      code: space.code,
      alone: members.length < 2,
    } : null;
    return { settings, items, msgs, tastes: space ? space.data.tastes : [] };
  },
  id() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); },

  async init() {
    const { data } = await sb.auth.getSession();
    user = data.session ? data.session.user : null;
    if (!user) return;
    this.hydrated = readSnap();
    if (!this.hydrated) await this.load();
  },
  async load() {
    members = ok(await sb.from('members').select('space_id,user_id,name,joined_at').order('joined_at'));
    if (!members.length) { space = null; items.length = 0; msgs.length = 0; return; }
    // 세 가지를 한꺼번에 받는다.
    const [sp, rows] = await Promise.all([
      sb.from('spaces').select('id,code,data').single().then(ok),
      sb.from('items').select('data').not('id', 'like', 'msg-%').then(ok),
      space ? this.pullMsgs() : null,
    ]);
    const first = !space;
    space = sp;
    if (!Array.isArray(space.data.tastes)) space.data.tastes = [];
    items.splice(0, items.length, ...rows.map((r) => r.data));
    if (first) await this.pullMsgs();
    saveSnap();
  },
  // 최근 대화 300개를 다시 받아 온다. 달라진 게 있으면 true.
  async pullMsgs() {
    if (!space) return false;
    const rows = ok(await sb.from('items').select('data').like('id', 'msg-%').order('updated_at', { ascending: false }).limit(300));
    const next = rows.map((r) => r.data).sort((a, b) => a.at - b.at);
    const pending = msgs.filter((m) => m.pending && !next.some((n) => n.id === m.id));
    const changed = next.length + pending.length !== msgs.length || next.some((n, i) => !msgs[i] || msgs[i].id !== n.id || msgs[i].text !== n.text);
    msgs.splice(0, msgs.length, ...next, ...pending);
    if (changed) saveSnap();
    return changed;
  },
  async sendMsg(text) {
    const m = { id: 'msg-' + this.id(), by: user.id, text, at: Date.now(), pending: true };
    msgs.push(m);
    try {
      const { pending, ...data } = m;
      ok(await sb.from('items').insert({ id: m.id, space_id: space.id, data, updated_at: new Date().toISOString() }));
      delete m.pending;
    } catch (e) {
      const i = msgs.indexOf(m);
      if (i >= 0) msgs.splice(i, 1);
      throw e;
    }
  },
  // 내가 보낸 메시지를 고친다. 실패하면 원래 글로 되돌린다.
  async editMsg(id, text) {
    const m = msgs.find((x) => x.id === id);
    if (!m || m.by !== user.id) return;
    const old = { text: m.text, edited: m.edited };
    m.text = text; m.edited = Date.now();
    try {
      const { pending, ...data } = m;
      ok(await sb.from('items').update({ data }).eq('id', id));
      saveSnap();
    } catch (e) { m.text = old.text; m.edited = old.edited; throw e; }
  },
  async delMsg(id) {
    const m = msgs.find((x) => x.id === id);
    if (!m || m.by !== user.id) return;
    ok(await sb.from('items').delete().eq('id', id));
    const i = msgs.indexOf(m);
    if (i >= 0) msgs.splice(i, 1);
    saveSnap();
  },
  async refreshItem(id) {
    const row = ok(await sb.from('items').select('data').eq('id', id).maybeSingle());
    const i = items.findIndex((x) => x.id === id);
    if (row && i >= 0) items[i] = row.data;
    else if (row) items.push(row.data);
    else if (i >= 0) items.splice(i, 1);
  },

  async signUp(email, password) {
    const data = ok(await sb.auth.signUp({ email, password }));
    if (!data.session) return false; // 확인 메일을 눌러야 하는 설정
    user = data.session.user;
    await this.load();
    return true;
  },
  async signIn(email, password) {
    const data = ok(await sb.auth.signInWithPassword({ email, password }));
    user = data.user;
    await this.load();
  },
  async signOut() {
    await sb.auth.signOut();
    clearTimeout(snapTimer);
    localStorage.removeItem(SNAP);
    this.hydrated = false;
    user = null; space = null; members = []; items.length = 0; msgs.length = 0;
    photos.forget();
  },

  async createSpace(name, start) {
    ok(await sb.rpc('create_space', { p_name: name, p_start: start }));
    await this.load();
  },
  async joinSpace(code, name) {
    ok(await sb.rpc('join_space', { p_code: code, p_name: name }));
    await this.load();
  },

  async saveItem(it) {
    ok(await sb.from('items').upsert({ id: it.id, space_id: space.id, data: it, updated_at: new Date().toISOString() }));
    if (!items.includes(it)) {
      const i = items.findIndex((x) => x.id === it.id);
      if (i >= 0) items[i] = it; else items.push(it);
    }
    saveSnap();
  },
  async removeItem(id) {
    ok(await sb.from('items').delete().eq('id', id));
    const i = items.findIndex((x) => x.id === id);
    if (i >= 0) items.splice(i, 1);
    saveSnap();
  },
  async saveSpace(patch = {}) {
    const next = { ...space.data, ...patch };
    ok(await sb.from('spaces').update({ data: next }).eq('id', space.id));
    space.data = next;
    saveSnap();
  },
  async saveMyName(name) {
    ok(await sb.from('members').update({ name }).eq('user_id', user.id));
    const m = members.find((x) => x.user_id === user.id);
    if (m) m.name = name;
  },
  // 보관소의 알림 기능(notify)을 부른다. 기능이 아직 안 올라가 있으면 오류가 난다.
  async fn(action, payload = {}) {
    const { data, error } = await sb.functions.invoke('notify', { body: { action, ...payload } });
    if (error) throw error;
    return data;
  },
  async wipe() {
    const ids = items.flatMap((i) => (i.record ? i.record.photos : []));
    if (ids.length) await photos.remove(ids);
    ok(await sb.from('items').delete().eq('space_id', space.id).not('id', 'like', 'msg-%'));
    items.length = 0;
    await this.saveSpace({ tastes: [] });
  },
};

// 사진은 비공개 보관함의 "우리 공간 번호" 폴더에 둔다.
const urls = new Map();
const PHOTO_BOX = 'uri-photos-v1';
const path = (id) => `${space.id}/${id}.jpg`;

export const photos = {
  async add(file) {
    const blob = await shrink(file);
    const id = store.id();
    ok(await sb.storage.from('photos').upload(path(id), blob, { contentType: 'image/jpeg' }));
    urls.set(id, URL.createObjectURL(blob));
    try { (await caches.open(PHOTO_BOX)).put('/_photo/' + id, new Response(blob, { headers: { 'Content-Type': 'image/jpeg' } })); } catch { /* 없어도 된다 */ }
    return id;
  },
  // 한 번 받은 사진은 폰에 넣어 두고 다시 받지 않는다. (로그아웃하면 비운다)
  async getBlob(id) {
    const key = '/_photo/' + id;
    let box = null;
    try { box = await caches.open(PHOTO_BOX); const hit = await box.match(key); if (hit) return await hit.blob(); } catch { /* 보관함을 못 쓰는 환경이면 그냥 받는다 */ }
    const { data, error } = await sb.storage.from('photos').download(path(id));
    if (error) return null;
    if (box) box.put(key, new Response(data, { headers: { 'Content-Type': 'image/jpeg' } })).catch(() => {});
    return data;
  },
  async url(id) {
    if (urls.has(id)) return urls.get(id);
    const blob = await this.getBlob(id);
    if (!blob) return '';
    const u = URL.createObjectURL(blob);
    urls.set(id, u);
    return u;
  },
  async remove(ids) {
    if (!ids.length) return;
    ok(await sb.storage.from('photos').remove(ids.map(path)));
    try { const box = await caches.open(PHOTO_BOX); ids.forEach((id) => box.delete('/_photo/' + id)); } catch { /* 없어도 된다 */ }
    ids.forEach((id) => { if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); } });
  },
  cached(id) { return urls.get(id) || ''; },
  forget() { urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear(); try { caches.delete(PHOTO_BOX); } catch { /* 없어도 된다 */ } },
};

// 폰 사진은 너무 크므로 긴 변 1280px로 줄여서 보관한다.
async function shrink(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
  const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  if (typeof OffscreenCanvas !== 'undefined') {
    const oc = new OffscreenCanvas(w, h);
    oc.getContext('2d').drawImage(bmp, 0, 0, w, h);
    return oc.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('사진 변환 실패'))), 'image/jpeg', 0.82));
}
