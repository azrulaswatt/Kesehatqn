// Sinkron ke repo GitHub privat lewat GitHub REST API (Contents API).
// Struktur repo data:
//   keys.json            kunci data yang dibungkus PIN & kode pemulihan (tanpa PIN tidak berguna)
//   data/YYYY-MM.json    catatan per bulan, terenkripsi
//   data/meta.json       profil, pengaturan, daftar obat, terenkripsi
//   photos/<id>.json     foto, terenkripsi
//   inbox/*.json         kiriman Pintasan iPhone (belum terenkripsi), diambil lalu dihapus
import { S, kvGet, kvSet, encrypt, decrypt, putRec, monthOf, utf8b64, idbAll, idbPut, getBlob, putBlob, idbGet } from './store.js';

const API = 'https://api.github.com';
let running = null;

export async function ghConfig() { const env = await kvGet('gh'); if (!env || !S.key) return null; try { return await decrypt(S.key, env); } catch (e) { return null; } }
export async function setGhConfig(cfg) { await kvSet('gh', await encrypt(S.key, cfg)); }

async function gh(cfg, path, opt = {}) {
  const res = await fetch(`${API}/repos/${cfg.repo}/contents/${path}`, {
    ...opt,
    cache: 'no-store',
    headers: { Authorization: 'Bearer ' + cfg.token, Accept: opt.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opt.body ? { 'Content-Type': 'application/json' } : {}) },
  });
  return res;
}
export async function testConnection(repo, token) {
  const r = await fetch(`${API}/repos/${repo}`, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' } });
  if (r.status === 404) throw new Error('Repo tidak ditemukan atau token tidak punya akses ke repo ini.');
  if (r.status === 401) throw new Error('Token salah atau sudah kedaluwarsa.');
  if (!r.ok) throw new Error('GitHub menjawab ' + r.status);
  const j = await r.json();
  if (!j.private) throw new Error('Repo ini PUBLIK. Untuk data kesehatan, pakai repo PRIVAT.');
  if (j.permissions && !j.permissions.push) throw new Error('Token hanya bisa membaca. Beri izin Contents: Read and write.');
  return j;
}
async function getText(cfg, path) {
  const r = await gh(cfg, path, { raw: true });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Gagal membaca ${path} (${r.status})`);
  return r.text();
}
async function listDir(cfg, dir) {
  const r = await gh(cfg, dir);
  if (r.status === 404) return [];
  if (!r.ok) throw new Error(`Gagal membaca folder ${dir} (${r.status})`);
  const j = await r.json();
  return Array.isArray(j) ? j : [];
}
async function putText(cfg, path, text, sha, message) {
  const r = await gh(cfg, path, { method: 'PUT', body: JSON.stringify({ message, content: utf8b64(text), ...(sha ? { sha } : {}) }) });
  if (r.status === 409 || r.status === 422) { const e = new Error('conflict'); e.conflict = true; throw e; }
  if (!r.ok) throw new Error(`Gagal menyimpan ${path} (${r.status})`);
  return (await r.json()).content.sha;
}
async function delFile(cfg, path, sha) {
  await gh(cfg, path, { method: 'DELETE', body: JSON.stringify({ message: 'Ambil kiriman ' + path, sha }) });
}
async function fileSha(cfg, path) { const r = await gh(cfg, path); if (r.status === 404) return null; if (!r.ok) throw new Error('GitHub ' + r.status); return (await r.json()).sha; }

// Ambil keyring dari repo (untuk perangkat baru)
export async function fetchRemoteKeyring(repo, token) {
  const t = await getText({ repo, token }, 'keys.json');
  return t ? JSON.parse(t) : null;
}

const deviceName = () => { const ua = navigator.userAgent; const os = /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Perangkat'; return os + (matchMedia('(display-mode: standalone)').matches ? ' · aplikasi' : ' · browser'); };

async function mergeRecords(list) {
  let n = 0;
  for (const r of list) {
    const l = S.recs.get(r.id);
    if (!l || (r.updatedAt || 0) > (l.updatedAt || 0)) { await putRec(r, { fromRemote: true }); n++; }
  }
  return n;
}

function monthRecs(month) { return [...S.recs.values()].filter((r) => monthOf(r) === month); }

async function pushMonth(cfg, month, shas) {
  const path = `data/${month}.json`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const recs = monthRecs(month);
    const env = await encrypt(S.key, recs);
    const body = JSON.stringify({ v: 1, month, count: recs.length, ...env });
    try {
      shas[path] = await putText(cfg, path, body, shas[path], `Catatan ${month}`);
      return;
    } catch (e) {
      if (!e.conflict) throw e;
      // ada perubahan dari perangkat lain: ambil, gabung, coba lagi
      const t = await getText(cfg, path);
      shas[path] = await fileSha(cfg, path);
      if (t) { const j = JSON.parse(t); await mergeRecords(await decrypt(S.key, j)); }
    }
  }
  throw new Error('Konflik terus-menerus saat menyimpan ' + path);
}

export async function syncNow({ onStatus = () => {}, importInbox } = {}) {
  if (running) return running;
  running = (async () => {
    const cfg = await ghConfig();
    if (!cfg) { onStatus('lokal'); return { ok: false, reason: 'nocfg' }; }
    if (!navigator.onLine) { onStatus('offline'); return { ok: false, reason: 'offline' }; }
    onStatus('sinkron');
    const shas = (await kvGet('shas')) || {};
    // 1. keyring
    if (!shas['keys.json']) {
      const remote = await fileSha(cfg, 'keys.json');
      shas['keys.json'] = remote || (await putText(cfg, 'keys.json', JSON.stringify(S.keyring, null, 1), null, 'Kunci terenkripsi'));
    }
    if (await kvGet('keyringDirty')) {
      shas['keys.json'] = await putText(cfg, 'keys.json', JSON.stringify(S.keyring, null, 1), await fileSha(cfg, 'keys.json'), 'Perbarui kunci (ganti PIN)');
      await kvSet('keyringDirty', false);
    }
    // 2. tarik bulan yang berubah
    let pulled = 0;
    const remote = await listDir(cfg, 'data');
    for (const f of remote) {
      if (!f.name.endsWith('.json')) continue;
      const path = 'data/' + f.name;
      if (shas[path] === f.sha) continue;
      const t = await getText(cfg, path);
      if (!t) continue;
      const j = JSON.parse(t);
      pulled += await mergeRecords(await decrypt(S.key, j));
      shas[path] = f.sha;
      // kalau lokal punya yang lebih baru, bulan ini perlu dikirim
      const remoteIds = new Map((await decrypt(S.key, j)).map((r) => [r.id, r.updatedAt]));
      if (monthRecs(j.month || f.name.replace('.json', '')).some((r) => !remoteIds.has(r.id) || r.updatedAt > remoteIds.get(r.id))) {
        const d = (await kvGet('dirty')) || []; const m = f.name.replace('.json', ''); if (!d.includes(m)) { d.push(m); await kvSet('dirty', d); }
      }
    }
    // 3. catat perangkat ini
    const sid = 'settings';
    const st = S.recs.get(sid);
    const devId = await kvGet('deviceId');
    if (st && devId) {
      const devs = { ...(st.data.devices || {}) };
      const prev = devs[devId];
      if (!prev || Date.now() - prev.lastSeen > 6 * 3600e3) { devs[devId] = { name: deviceName(), lastSeen: Date.now() }; await putRec({ ...st, data: { ...st.data, devices: devs } }); }
    }
    // 4. kirim bulan yang berubah
    const dirty = (await kvGet('dirty')) || [];
    let pushed = 0;
    for (const m of dirty) { await pushMonth(cfg, m, shas); pushed++; await kvSet('dirty', ((await kvGet('dirty')) || []).filter((x) => x !== m)); await kvSet('shas', shas); }
    // 5. foto
    const blobs = await idbAll('blob');
    for (const b of blobs.filter((x) => !x.synced)) {
      const path = `photos/${b.id}.json`;
      try { await putText(cfg, path, JSON.stringify({ iv: b.iv, ct: b.ct }), await fileSha(cfg, path), 'Foto'); await idbPut('blob', { ...b, synced: true }); } catch (e) { console.warn(e); }
    }
    // 6. kiriman Pintasan iPhone
    if (importInbox) {
      const inbox = await listDir(cfg, 'inbox');
      for (const f of inbox.filter((x) => x.name.endsWith('.json'))) {
        try { const t = await getText(cfg, 'inbox/' + f.name); await importInbox(JSON.parse(t)); await delFile(cfg, 'inbox/' + f.name, f.sha); } catch (e) { console.warn('inbox', f.name, e); }
      }
      // kirim lagi jika kiriman membuat catatan baru
      for (const m of (await kvGet('dirty')) || []) { await pushMonth(cfg, m, shas); await kvSet('dirty', ((await kvGet('dirty')) || []).filter((x) => x !== m)); }
    }
    await kvSet('shas', shas);
    await kvSet('lastSync', Date.now());
    onStatus('ok');
    return { ok: true, pulled, pushed };
  })();
  try { return await running; } catch (e) { onStatus('error', e.message); throw e; } finally { running = null; }
}

export async function fetchPhoto(id) {
  const local = await getBlob(id);
  if (local) return local;
  const cfg = await ghConfig();
  if (!cfg || !navigator.onLine) return null;
  const t = await getText(cfg, `photos/${id}.json`);
  if (!t) return null;
  const env = JSON.parse(t);
  await idbPut('blob', { id, synced: true, ...env });
  return getBlob(id);
}

export async function pendingCount() { const d = (await kvGet('dirty')) || []; const b = (await idbAll('blob')).filter((x) => !x.synced).length; return d.length + b; }
export { putBlob, idbGet };
