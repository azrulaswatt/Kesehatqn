// Penyimpanan lokal (IndexedDB) + enkripsi (WebCrypto). Semua data tubuh dienkripsi AES-GCM 256-bit.
const DB_NAME = 'catatan-tubuhku';
let db;

export function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('kv');
      d.createObjectStore('rec', { keyPath: 'id' });
      d.createObjectStore('blob', { keyPath: 'id' });
    };
    r.onsuccess = () => { db = r.result; res(db); };
    r.onerror = () => rej(r.error);
  });
}
function req(store, mode, fn) {
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const q = fn(t.objectStore(store));
    t.oncomplete = () => res(q ? q.result : undefined);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
}
export const kvGet = (k) => req('kv', 'readonly', (s) => s.get(k));
export const kvSet = (k, v) => req('kv', 'readwrite', (s) => s.put(v, k));
export const kvDel = (k) => req('kv', 'readwrite', (s) => s.delete(k));
export const idbGet = (st, k) => req(st, 'readonly', (s) => s.get(k));
export const idbPut = (st, v) => req(st, 'readwrite', (s) => s.put(v));
export const idbAll = (st) => req(st, 'readonly', (s) => s.getAll());
export const idbDel = (st, k) => req(st, 'readwrite', (s) => s.delete(k));
export async function wipeAll() {
  if (db) db.close();
  await new Promise((res) => { const r = indexedDB.deleteDatabase(DB_NAME); r.onsuccess = r.onerror = r.onblocked = () => res(); });
  try { localStorage.clear(); } catch (e) { /* ignore */ }
}

// ---------- base64 ----------
export const b64 = (buf) => { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const utf8b64 = (str) => b64(new TextEncoder().encode(str));
export const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
export const uid = () => Date.now().toString(36) + '-' + b64(rand(6)).replace(/[+/=]/g, '').slice(0, 8);

// ---------- kunci ----------
const ITER_PIN = 600000; // PBKDF2-SHA256, rekomendasi OWASP 2023
const ITER_REC = 210000;
async function kek(secret, salt, iter) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey']);
}
async function wrap(dataKey, secret, iter) {
  const salt = rand(16), iv = rand(12);
  const k = await kek(secret, salt, iter);
  const w = await crypto.subtle.wrapKey('raw', dataKey, k, { name: 'AES-GCM', iv });
  return { salt: b64(salt), iv: b64(iv), key: b64(w), iter };
}
async function unwrap(slot, secret) {
  const k = await kek(secret, unb64(slot.salt), slot.iter);
  return crypto.subtle.unwrapKey('raw', unb64(slot.key), k, { name: 'AES-GCM', iv: unb64(slot.iv) }, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}
export function makeRecoveryCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const r = rand(20);
  let s = '';
  for (let i = 0; i < 20; i++) { s += A[r[i] % 32]; if (i % 4 === 3 && i < 19) s += '-'; }
  return s;
}
const normRec = (c) => c.toUpperCase().replace(/[^A-Z0-9]/g, '');

export async function createKeyring(pin) {
  const dataKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const recovery = makeRecoveryCode();
  const keyring = { v: 1, created: new Date().toISOString(), pin: await wrap(dataKey, pin, ITER_PIN), rec: await wrap(dataKey, normRec(recovery), ITER_REC) };
  return { keyring, dataKey, recovery };
}
export const unlockWithPin = (keyring, pin) => unwrap(keyring.pin, pin);
export const unlockWithRecovery = (keyring, code) => unwrap(keyring.rec, normRec(code));
export async function rewrapPin(keyring, dataKey, newPin) { return { ...keyring, pin: await wrap(dataKey, newPin, ITER_PIN), changed: new Date().toISOString() }; }
export async function rewrapRecovery(keyring, dataKey) { const recovery = makeRecoveryCode(); return { keyring: { ...keyring, rec: await wrap(dataKey, normRec(recovery), ITER_REC) }, recovery }; }

export async function encrypt(key, obj) {
  const iv = rand(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(obj)));
  return { iv: b64(iv), ct: b64(ct) };
}
export async function decrypt(key, env) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, key, unb64(env.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}

// ---------- status catatan (di memori setelah dibuka) ----------
export const S = { key: null, recs: new Map(), keyring: null };

export const monthOf = (rec) => (rec.date && /^\d{4}-\d{2}/.test(rec.date) ? rec.date.slice(0, 7) : 'meta');

export async function loadAll() {
  S.recs.clear();
  const rows = await idbAll('rec');
  for (const row of rows) {
    try { const r = await decrypt(S.key, row); S.recs.set(r.id, r); } catch (e) { console.warn('gagal dekripsi', row.id); }
  }
}
async function persist(rec) {
  const env = await encrypt(S.key, rec);
  await idbPut('rec', { id: rec.id, month: monthOf(rec), updatedAt: rec.updatedAt, ...env });
}
export async function markDirty(month) {
  const d = (await kvGet('dirty')) || [];
  if (!d.includes(month)) { d.push(month); await kvSet('dirty', d); }
}
export async function putRec(rec, { fromRemote = false } = {}) {
  if (!fromRemote) rec.updatedAt = Date.now();
  S.recs.set(rec.id, rec);
  await persist(rec);
  if (!fromRemote) { await markDirty(monthOf(rec)); window.dispatchEvent(new CustomEvent('data-changed', { detail: rec })); }
}
export async function delRec(id) {
  const r = S.recs.get(id);
  if (!r) return;
  await putRec({ ...r, deleted: true, data: {} });
}
export const getRec = (id) => { const r = S.recs.get(id); return r && !r.deleted ? r : null; };
export const listRecs = (type) => [...S.recs.values()].filter((r) => r.type === type && !r.deleted).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

// Blob foto (dienkripsi juga)
export async function putBlob(id, dataUrl, synced = false) { const env = await encrypt(S.key, { dataUrl }); await idbPut('blob', { id, synced, ...env }); }
export async function getBlob(id) { const row = await idbGet('blob', id); if (!row) return null; try { return (await decrypt(S.key, row)).dataUrl; } catch (e) { return null; } }
