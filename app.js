// Catatan Tubuhku — aplikasi utama
import * as store from './store.js';
import { S, putRec, getRec, listRecs, delRec, uid, kvGet, kvSet } from './store.js';
import * as SC from './schema.js';
import * as ST from './standards.js';
import { syncNow, ghConfig, setGhConfig, testConnection, fetchRemoteKeyring, pendingCount, fetchPhoto } from './sync.js';
import * as DV from './devices.js';
import { lineChart, lrBars, sparkline } from './charts.js';
import { SECTIONS, printReport } from './report.js';

// ---------- util ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => ST.isoDate(new Date());
const dl = (d) => (d ? new Date(d.slice(0, 10) + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '–');
const fmt = ST.fmt;
const view = () => $('#view');
function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, ms); }
function confirmBox(msg) { return Promise.resolve(window.confirm(msg)); }
const settings = () => ({ ...SC.DEFAULT_SETTINGS, ...((getRec('settings') || {}).data || {}) });
async function saveSettings(patch) { const cur = getRec('settings') || { id: 'settings', type: 'settings', date: 'meta', data: {} }; await putRec({ ...cur, data: { ...settings(), ...patch } }); }
const badge = (l) => `<span class="badge ${l}">${ST.LBL[l]}</span>`;
const ICON = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1Z"/>',
  plus: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>',
  pulse: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 14 4-4 3 3 5-6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  sync: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M3 21v-5h5"/>',
  down: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
};
const icon = (n, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;

// ================= PIN pad =================
function pinPad(host, { title, sub, onDone, extra = '' }) {
  host.innerHTML = `<div class="gate-inner"><div class="ruler" aria-hidden="true"></div><div class="gate-logo">${icon('lock', 30)}</div>
    <h1>${esc(title)}</h1><p class="gate-sub">${esc(sub)}</p>
    <div class="dots" role="status" aria-live="polite">${'<span></span>'.repeat(6)}</div><p class="gate-err" aria-live="assertive"></p>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-k="${n}">${n}</button>`).join('')}<span></span><button type="button" data-k="0">0</button><button type="button" data-k="del" class="ghost" aria-label="Hapus satu angka">Hapus</button></div>
    <div class="gate-extra">${extra}</div></div>`;
  let pin = ''; let busy = false;
  const dots = $$('.dots span', host);
  const paint = () => dots.forEach((d, i) => d.classList.toggle('on', i < pin.length));
  const press = async (k) => {
    if (busy) return;
    if (k === 'del') pin = pin.slice(0, -1); else if (pin.length < 6) pin += k;
    paint();
    if (pin.length === 6) { busy = true; const p = pin; try { await onDone(p, ctl); } finally { busy = false; } }
  };
  const ctl = { reset(err = '') { pin = ''; paint(); $('.gate-err', host).textContent = err; }, sub(t) { $('.gate-sub', host).textContent = t; } };
  host.onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); };
  document.onkeydown = (e) => { if (!$('#gate').hidden && /^[0-9]$/.test(e.key)) press(e.key); else if (!$('#gate').hidden && e.key === 'Backspace') press('del'); };
  return ctl;
}
const gate = () => { $('#gate').hidden = false; $('#app').hidden = true; return $('#gate'); };

// ================= Mulai =================
async function boot() {
  await store.openDB();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const q = new URLSearchParams(location.search);
  if (q.get('code') && q.get('state')) { sessionStorage.setItem('oauthReturn', JSON.stringify({ code: q.get('code'), state: q.get('state') })); history.replaceState(null, '', location.pathname + location.hash); }
  if (q.get('sambung')) { sessionStorage.setItem('joinCode', q.get('sambung')); history.replaceState(null, '', location.pathname); }
  S.keyring = await kvGet('keyring');
  if (!S.keyring) return welcome();
  lockScreen();
}

function welcome() {
  const g = gate();
  g.innerHTML = `<div class="gate-inner"><div class="ruler" aria-hidden="true"></div><div class="gate-logo">${icon('pulse', 30)}</div><h1>Catatan Tubuhku</h1>
    <p class="gate-sub">Catatan tubuh dan kesehatan pribadi. Data dienkripsi di perangkat dan disimpan di repo GitHub privat milik Anda.</p>
    <div class="gate-actions"><button class="btn primary" id="w-new">Mulai baru</button><button class="btn light" id="w-join">Sambungkan ke data yang sudah ada</button></div>
    <p class="gate-note">Sudah memakai di HP/laptop lain? Pilih "Sambungkan", lalu pindai kode QR atau tempel kode sambung dari perangkat itu.</p></div>`;
  $('#w-new').onclick = setupNewPin;
  $('#w-join').onclick = joinExisting;
  if (sessionStorage.getItem('joinCode')) joinExisting();
}

function setupNewPin() {
  let first = null;
  pinPad(gate(), { title: 'Buat PIN 6 angka', sub: 'PIN ini dipakai setiap kali membuka aplikasi.', onDone: async (p, ctl) => {
    if (!first) { if (/^(\d)\1{5}$/.test(p) || '0123456789'.includes(p) || '9876543210'.includes(p)) return ctl.reset('PIN terlalu mudah ditebak'); first = p; ctl.reset(); ctl.sub('Ulangi PIN untuk memastikan.'); return; }
    if (p !== first) { first = null; ctl.sub('Buat PIN 6 angka'); return ctl.reset('PIN tidak sama, ulangi dari awal'); }
    ctl.sub('Menyiapkan kunci enkripsi…');
    const { keyring, dataKey, recovery } = await store.createKeyring(p);
    await kvSet('keyring', keyring); await kvSet('deviceId', uid());
    S.keyring = keyring; S.key = dataKey;
    showRecovery(recovery, () => setupGithub(true));
  } });
}

function showRecovery(code, next) {
  const g = gate();
  g.innerHTML = `<div class="gate-inner"><h1>Simpan kode pemulihan</h1><p class="gate-sub">Kode ini satu-satunya cara membuka data kalau lupa PIN. Tulis di kertas atau simpan di pengelola kata sandi. Kode tidak akan ditampilkan lagi.</p>
    <div class="rec-code mono" id="rc">${esc(code)}</div>
    <div class="gate-actions"><button class="btn light" id="rc-copy">Salin kode</button>
    <label class="check-line"><input type="checkbox" id="rc-ok"> Saya sudah menyimpan kode ini</label>
    <button class="btn primary" id="rc-next" disabled>Lanjut</button></div></div>`;
  $('#rc-copy').onclick = () => navigator.clipboard.writeText(code).then(() => toast('Kode disalin'));
  $('#rc-ok').onchange = (e) => { $('#rc-next').disabled = !e.target.checked; };
  $('#rc-next').onclick = next;
}

function githubFormHTML() {
  return `<div class="field"><label for="g-repo">Repo data privat (pemilik/nama)</label><input id="g-repo" placeholder="namaanda/catatan-tubuhku-data" autocomplete="off" autocapitalize="off"></div>
    <div class="field"><label for="g-token">Token GitHub (fine-grained, hanya untuk repo itu)</label><input id="g-token" type="password" placeholder="github_pat_…" autocomplete="off"></div>
    <p class="hint">Cara membuat repo dan token ada di README. Izin token: Contents → Read and write, hanya untuk repo data.</p>`;
}

function setupGithub(isNew) {
  const g = gate();
  g.innerHTML = `<div class="gate-inner left"><h1>Sambungkan ke GitHub</h1><p class="gate-sub">Supaya data bisa dibuka dari perangkat lain dan tercadang. Bisa juga dilewati dan disambungkan nanti di menu Saya.</p>
    ${githubFormHTML()}<p class="gate-err" id="g-err"></p>
    <div class="gate-actions"><button class="btn primary" id="g-ok">Sambungkan</button><button class="btn light" id="g-skip">Lewati, simpan di perangkat ini dulu</button></div></div>`;
  $('#g-skip').onclick = () => enterApp(true);
  $('#g-ok').onclick = async () => {
    const repo = $('#g-repo').value.trim().replace(/^https:\/\/github.com\//, '').replace(/\.git$/, ''), token = $('#g-token').value.trim();
    $('#g-err').textContent = 'Memeriksa…';
    try {
      await testConnection(repo, token);
      const remote = await fetchRemoteKeyring(repo, token);
      if (remote && isNew) { $('#g-err').textContent = 'Repo ini sudah berisi data Catatan Tubuhku. Pakai "Sambungkan ke data yang sudah ada", atau pilih repo kosong.'; return; }
      await setGhConfig({ repo, token });
      enterApp(true);
    } catch (e) { $('#g-err').textContent = e.message; }
  };
}

function joinExisting() {
  const g = gate();
  const pre = sessionStorage.getItem('joinCode') || '';
  g.innerHTML = `<div class="gate-inner left"><h1>Sambungkan perangkat ini</h1>
    <p class="gate-sub">Di perangkat lama buka Saya → Perangkat & sinkron → Tambah perangkat baru. Pindai kodenya atau tempel kode sambung di sini.</p>
    <div class="field"><label for="j-code">Kode sambung</label><textarea id="j-code" rows="3" placeholder="CT1.…">${esc(pre)}</textarea></div>
    <button class="btn light" id="j-scan" ${'BarcodeDetector' in window ? '' : 'hidden'}>Pindai kode QR dengan kamera</button>
    <video id="j-video" playsinline hidden></video>
    <details><summary>Atau isi repo dan token sendiri</summary>${githubFormHTML()}</details>
    <p class="gate-err" id="j-err"></p>
    <div class="gate-actions"><button class="btn primary" id="j-ok">Lanjut</button><button class="btn light" id="j-back">Kembali</button></div></div>`;
  sessionStorage.removeItem('joinCode');
  $('#j-back').onclick = welcome;
  $('#j-scan').onclick = async () => {
    const v = $('#j-video'); v.hidden = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      v.srcObject = stream; await v.play();
      const det = new window.BarcodeDetector({ formats: ['qr_code'] });
      const tick = async () => { const r = await det.detect(v).catch(() => []); if (r[0]) { $('#j-code').value = r[0].rawValue.replace(/^.*[?&]sambung=/, ''); stream.getTracks().forEach((t) => t.stop()); v.hidden = true; } else if (!v.hidden) requestAnimationFrame(tick); };
      tick();
    } catch (e) { $('#j-err').textContent = 'Kamera tidak bisa dibuka: ' + e.message; }
  };
  $('#j-ok').onclick = async () => {
    let repo = $('#g-repo').value.trim(), token = $('#g-token').value.trim();
    const code = $('#j-code').value.trim().replace(/^.*[?&]sambung=/, '');
    if (code) { try { const j = JSON.parse(atob(decodeURIComponent(code).replace(/^CT1\./, ''))); repo = j.r; token = j.t; } catch (e) { $('#j-err').textContent = 'Kode sambung tidak valid'; return; } }
    if (!repo || !token) { $('#j-err').textContent = 'Isi kode sambung atau repo dan token'; return; }
    $('#j-err').textContent = 'Memeriksa…';
    try {
      await testConnection(repo, token);
      const kr = await fetchRemoteKeyring(repo, token);
      if (!kr) { $('#j-err').textContent = 'Repo ini belum berisi data. Pilih "Mulai baru" di perangkat lama dulu.'; return; }
      const ctl = pinPad(gate(), { title: 'Masukkan PIN', sub: 'PIN yang sama dengan perangkat lama.', extra: '<button class="link" id="j-rec">Lupa PIN? Pakai kode pemulihan</button>', onDone: async (p, c) => {
        c.sub('Membuka…');
        try { S.key = await store.unlockWithPin(kr, p); } catch (e) { c.sub('PIN yang sama dengan perangkat lama.'); return c.reset('PIN salah'); }
        await finishJoin(kr, repo, token);
      } });
      $('#j-rec').onclick = () => recoveryForm(kr, async () => finishJoin(kr, repo, token));
    } catch (e) { $('#j-err').textContent = e.message; }
  };
}
async function finishJoin(kr, repo, token) {
  S.keyring = kr; await kvSet('keyring', kr); await kvSet('deviceId', uid());
  await setGhConfig({ repo, token }); await kvSet('shas', { 'keys.json': 'remote' });
  enterApp(true);
}

function recoveryForm(kr, after) {
  const g = gate();
  g.innerHTML = `<div class="gate-inner left"><h1>Kode pemulihan</h1><p class="gate-sub">Masukkan kode 20 huruf yang disimpan saat pertama memasang.</p>
    <div class="field"><label for="r-code">Kode pemulihan</label><input id="r-code" class="mono" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" autocapitalize="characters"></div><p class="gate-err" id="r-err"></p>
    <div class="gate-actions"><button class="btn primary" id="r-ok">Buka</button><button class="btn light" id="r-back">Kembali</button></div></div>`;
  $('#r-back').onclick = () => (S.keyring ? lockScreen() : welcome());
  $('#r-ok').onclick = async () => {
    $('#r-err').textContent = 'Membuka…';
    try { S.key = await store.unlockWithRecovery(kr, $('#r-code').value); } catch (e) { $('#r-err').textContent = 'Kode salah'; return; }
    // wajib buat PIN baru
    let first = null;
    pinPad(gate(), { title: 'Buat PIN baru', sub: 'Kode benar. Buat PIN baru 6 angka.', onDone: async (p, c) => {
      if (!first) { first = p; c.reset(); c.sub('Ulangi PIN baru.'); return; }
      if (p !== first) { first = null; c.sub('Buat PIN baru 6 angka.'); return c.reset('Tidak sama'); }
      const nk = await store.rewrapPin(kr, S.key, p); await kvSet('keyring', nk); await kvSet('keyringDirty', true); S.keyring = nk;
      localStorage.removeItem('fails'); localStorage.removeItem('lockUntil');
      await after();
    } });
  };
}

function lockScreen() {
  S.key = null; S.recs.clear();
  const ctl = pinPad(gate(), { title: 'Catatan Tubuhku', sub: 'Masukkan PIN', extra: '<button class="link" id="l-rec">Lupa PIN? Pakai kode pemulihan</button><p class="gate-note">Terkunci otomatis bila tidak dipakai.</p>', onDone: async (p, c) => {
    const until = +localStorage.getItem('lockUntil') || 0;
    if (Date.now() < until) return c.reset(`Terlalu banyak salah. Coba lagi dalam ${Math.ceil((until - Date.now()) / 1000)} detik.`);
    c.sub('Membuka…');
    try { S.key = await store.unlockWithPin(S.keyring, p); }
    catch (e) {
      const fails = (+localStorage.getItem('fails') || 0) + 1; localStorage.setItem('fails', fails);
      c.sub('Masukkan PIN');
      if (fails >= 5) { const wait = 30 * Math.pow(2, fails - 5); localStorage.setItem('lockUntil', Date.now() + wait * 1000); return c.reset(`PIN salah ${fails} kali. Tunggu ${wait} detik.`); }
      return c.reset(`PIN salah. Sisa ${5 - fails} kali sebelum jeda.`);
    }
    localStorage.removeItem('fails'); localStorage.removeItem('lockUntil');
    enterApp(false);
  } });
  $('#l-rec').onclick = () => recoveryForm(S.keyring, () => enterApp(false));
}

// ================= Aplikasi =================
let autolockTimer = null, hiddenAt = 0, syncTimer = null, booted = false;
async function enterApp(fresh) {
  await store.loadAll();
  if (!getRec('settings')) await putRec({ id: 'settings', type: 'settings', date: 'meta', data: { ...SC.DEFAULT_SETTINGS } });
  if (!getRec('profile')) await putRec({ id: 'profile', type: 'profile', date: 'meta', data: {} });
  $('#gate').hidden = true; $('#app').hidden = false; document.onkeydown = null;
  if (!booted) { booted = true; wireApp(); }
  resetAutolock();
  route();
  doSync(fresh);
  const oa = sessionStorage.getItem('oauthReturn');
  if (oa) { sessionStorage.removeItem('oauthReturn'); const { code, state } = JSON.parse(oa); try { const st = settings(); const { provider, token } = await DV.finishOAuth(st.workerUrl, code, state); await saveSettings({ oauth: { ...st.oauth, [provider]: token } }); toast(DV.PROVIDERS[provider].name + ' tersambung'); location.hash = '#/saya/perangkat'; pullAll(); } catch (e) { toast('Gagal menyambung: ' + e.message, 5000); } }
}
function lockNow() { clearTimeout(autolockTimer); $('#view').innerHTML = ''; lockScreen(); }
function resetAutolock() {
  clearTimeout(autolockTimer);
  if (!S.key) return;
  const m = settings().autolock || 5;
  autolockTimer = setTimeout(lockNow, m * 60000);
}
function wireApp() {
  ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((ev) => document.addEventListener(ev, () => { if (S.key) resetAutolock(); }, { passive: true }));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (S.key) { if (hiddenAt && Date.now() - hiddenAt > (settings().autolock || 5) * 60000) lockNow(); else doSync(); }
  });
  window.addEventListener('hashchange', () => S.key && route());
  window.addEventListener('online', () => { paintSync(); doSync(); });
  window.addEventListener('offline', () => paintSync());
  window.addEventListener('data-changed', () => { paintSync(); clearTimeout(syncTimer); syncTimer = setTimeout(() => doSync(), 4000); });
  setInterval(() => S.key && doSync(), 5 * 60000);
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'sync' && S.key) doSync(); });
  $('#sync-btn').onclick = () => doSync(true);
  $('#lock-btn').onclick = lockNow;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window._installEvt = e; });
}

// ---------- sinkron ----------
let syncState = { s: 'lokal', msg: '' };
async function paintSync() {
  const bar = $('#syncbar'); if (!bar) return;
  const n = S.key ? await pendingCount() : 0;
  const cfg = S.key ? await ghConfig() : null;
  let cls = 'idle', text = '';
  if (!cfg) { cls = 'idle'; text = 'Tersimpan di perangkat ini · belum tersambung GitHub'; }
  else if (!navigator.onLine) { cls = 'off'; text = 'Offline' + (n ? ` · ${n} catatan menunggu dikirim` : ' · semua tersimpan di perangkat'); }
  else if (syncState.s === 'sinkron') { cls = 'busy'; text = 'Menyinkronkan…'; }
  else if (syncState.s === 'error') { cls = 'err'; text = 'Gagal sinkron: ' + syncState.msg; }
  else if (n) { cls = 'off'; text = `${n} catatan menunggu dikirim`; }
  else { const t = await kvGet('lastSync'); cls = 'ok'; text = 'Tersinkron' + (t ? ' · ' + new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : ''); }
  bar.className = 'syncbar ' + cls; $('#sync-text').textContent = text;
}
async function doSync(manual) {
  if (!S.key) return;
  try {
    const r = await syncNow({ onStatus: (s, m) => { syncState = { s, msg: m || '' }; paintSync(); }, importInbox: DV.importInbox });
    if (r && r.pulled) { route(); }
    if (manual && r && r.ok) toast('Sinkron selesai');
    if (manual && r && r.reason === 'nocfg') toast('Sambungkan GitHub dulu di Saya → Perangkat & sinkron');
  } catch (e) { syncState = { s: 'error', msg: e.message }; paintSync(); if (manual) toast(e.message, 5000); }
  paintSync();
}
async function pullAll() {
  const st = settings();
  for (const [p, tok] of Object.entries(st.oauth || {})) {
    try { await DV.pullProvider(st.workerUrl, p, tok, async (t) => saveSettings({ oauth: { ...settings().oauth, [p]: t } })); } catch (e) { toast(DV.PROVIDERS[p].name + ': ' + e.message, 5000); }
  }
}

// ---------- router ----------
const NAV = [['home', 'Beranda', 'home'], ['catat', 'Catat', 'plus'], ['status', 'Status', 'pulse'], ['grafik', 'Grafik', 'chart'], ['saya', 'Saya', 'user']];
function route() {
  const [, page = 'home', sub = ''] = (location.hash || '#/home').split('/');
  $('#nav').innerHTML = NAV.map(([k, l, i]) => `<a href="#/${k}" ${k === page ? 'aria-current="page"' : ''}>${icon(i)}<span>${l}</span></a>`).join('');
  window.scrollTo(0, 0);
  ({ home: renderHome, catat: renderCatat, status: renderStatus, grafik: renderGrafik, saya: renderSaya }[page] || renderHome)(sub);
  paintSync();
}

// ================= Beranda =================
function renderHome() {
  const comb = ST.combinedStatus(); const sys = ST.systems();
  const cnt = { baik: 0, perhatian: 0, dokter: 0, kosong: 0 }; sys.forEach((s) => cnt[s.label === 'info' ? 'kosong' : s.label]++);
  const alerts = sys.flatMap((s) => s.rows.filter((r) => r.label === 'dokter').map((r) => ({ ...r, sys: s.name })));
  const d = getRec('daily:' + today()); const dd = d ? d.data : {};
  const st = settings(); const tg = st.targets || {};
  const c = comb.c || {};
  const imtPos = c.imt ? Math.min(100, Math.max(0, ((c.imt - 15) / (35 - 15)) * 100)) : null;
  const meds = listRecs('med').filter((m) => m.data.aktif !== false);
  const log = (getRec('medlog:' + today()) || {}).data || {};
  const rem = ST.reminders();
  const wpts = ['scale', 'daily'].flatMap((t) => listRecs(t).filter((r) => r.data.berat).map((r) => ({ date: r.date, v: +r.data.berat }))).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-30);
  const habit = [
    ['air', 'Air minum', 'gelas', tg.air || 8, 1], ['tidur', 'Tidur', 'jam', tg.tidur || 7, 0.5], ['langkah', 'Langkah', '', tg.langkah || 8000, 500], ['menitAktif', 'Olahraga', 'menit', 30, 5],
  ];
  view().innerHTML = `
  <header class="page-head"><span class="muted">${new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span><h1>Halo${ST.profile().nama ? ', ' + esc(ST.profile().nama.split(' ')[0]) : ''}</h1></header>
  <section class="card">
    <div class="row-between"><h2>Status tubuh</h2>${badge(comb.label)}</div>
    <p class="big">${esc(comb.title)}</p><p class="muted">${esc(comb.text)}</p>
    ${c.imt ? `<div class="imt"><div class="row-between"><span>IMT <b class="mono">${fmt(c.imt)}</b> · ${esc(comb.cat.t)}</span><span class="muted small">Asia-Pasifik</span></div><div class="imt-scale"><i style="left:${imtPos}%"></i></div><div class="imt-lbl small muted"><span>18,5</span><span>23</span><span>25</span><span>30</span></div></div>` : ''}
    <div class="counts">${['baik', 'perhatian', 'dokter', 'kosong'].map((l) => `<a href="#/status" class="count ${l}"><b>${cnt[l]}</b><span>${ST.LBL[l]}</span></a>`).join('')}</div>
  </section>
  ${alerts.length ? `<section class="card alert"><h2>Perlu dibahas dengan dokter</h2>${alerts.slice(0, 4).map((a) => `<p><b>${esc(a.name)}</b> ${esc(a.value)} · ${esc(a.text)}</p>`).join('')}<a href="#/status" class="link">Lihat semua status ›</a></section>` : ''}
  <section class="card"><div class="row-between"><h2>Hari ini</h2><a href="#/catat/harian" class="link">Isi lengkap ›</a></div>
    <div class="habits">${habit.map(([k, l, u, t, step]) => { const v = ST.dayValue(today(), k); const pct = v ? Math.min(100, (v / t) * 100) : 0; return `<div class="habit"><div class="row-between"><span>${l}</span><span class="mono">${v !== null ? fmt(v) : '–'} / ${fmt(t)} ${u}</span></div><div class="bar"><i style="width:${pct}%"></i></div><div class="steppers"><button class="mini" data-h="${k}" data-d="-${step}" aria-label="Kurangi ${l}">−</button><button class="mini" data-h="${k}" data-d="${step}" aria-label="Tambah ${l}">+</button></div></div>`; }).join('')}</div>
    <div class="moods"><span>Mood</span>${[1, 2, 3, 4, 5].map((n) => `<button class="mood ${+dd.mood === n ? 'on' : ''}" data-mood="${n}" aria-label="Mood ${n}">${['😞', '😕', '😐', '🙂', '😄'][n - 1]}</button>`).join('')}</div>
  </section>
  ${meds.length ? `<section class="card"><h2>Obat dan suplemen hari ini</h2>${meds.map((m) => `<label class="check-line"><input type="checkbox" data-med="${m.id}" ${log[m.id] ? 'checked' : ''}> <span><b>${esc(m.data.nama)}</b> <span class="muted small">${esc(m.data.dosis || '')} · ${esc((m.data.jadwal || []).join(', '))}</span></span></label>`).join('')}</section>` : ''}
  <section class="card"><div class="row-between"><h2>Berat badan</h2><span class="mono">${wpts.length ? fmt(wpts[wpts.length - 1].v) + ' kg' : '–'}</span></div>${wpts.length > 1 ? sparkline(wpts, 320, 60) : '<p class="muted">Catat berat beberapa kali untuk melihat tren.</p>'}${tg.berat ? `<p class="muted small">Target ${fmt(tg.berat)} kg</p>` : ''}</section>
  ${rem.length ? `<section class="card"><h2>Pengingat</h2>${rem.map((r) => `<a class="rem" href="#/catat/${{ scale: 'timbangan', tape: 'pita', fitness: 'kebugaran', health: 'cek', mcu: 'mcu', photo: 'foto' }[r.type]}">${esc(r.text)} ›</a>`).join('')}</section>` : ''}
  <section class="quick">${[['harian', 'Harian'], ['timbangan', 'Timbangan'], ['pita', 'Ukuran pita'], ['cek', 'Tensi & gula'], ['mcu', 'MCU'], ['sakit', 'Sakit']].map(([k, l]) => `<a href="#/catat/${k}" class="btn light">${l}</a>`).join('')}</section>`;
  $$('[data-h]').forEach((b) => (b.onclick = async () => {
    const k = b.dataset.h; const rec = getRec('daily:' + today()) || { id: 'daily:' + today(), type: 'daily', date: today(), data: {} };
    const cur = +rec.data[k] || (ST.dayValue(today(), k) || 0);
    await putRec({ ...rec, data: { ...rec.data, [k]: Math.max(0, Math.round((cur + +b.dataset.d) * 100) / 100) } }); renderHome();
  }));
  $$('[data-mood]').forEach((b) => (b.onclick = async () => { const rec = getRec('daily:' + today()) || { id: 'daily:' + today(), type: 'daily', date: today(), data: {} }; await putRec({ ...rec, data: { ...rec.data, mood: +b.dataset.mood } }); renderHome(); }));
  $$('[data-med]').forEach((b) => (b.onchange = async () => { const rec = getRec('medlog:' + today()) || { id: 'medlog:' + today(), type: 'medlog', date: today(), data: {} }; await putRec({ ...rec, data: { ...rec.data, [b.dataset.med]: b.checked } }); }));
}

// ================= Form umum =================
function fieldHTML(f, v, prev) {
  const id = 'f-' + f.k; const val = v ?? '';
  const prevTxt = prev !== undefined && prev !== null && prev !== '' ? `<span class="prev">sebelumnya ${esc(fmt(prev, 2))}</span>` : '';
  if (f.type === 'number') return `<div class="field num"><label for="${id}">${esc(f.label)}${f.unit ? ` <span class="unit">${esc(f.unit)}</span>` : ''}</label><input id="${id}" name="${f.k}" type="text" inputmode="decimal" value="${esc(val === '' ? '' : String(val).replace('.', ','))}">${prevTxt}${f.how || f.hint ? `<span class="hint">${esc(f.how || f.hint)}</span>` : ''}</div>`;
  if (f.type === 'select') return `<div class="field"><label for="${id}">${esc(f.label)}</label><select id="${id}" name="${f.k}"><option value="">–</option>${f.opts.map((o) => `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
  if (f.type === 'textarea') return `<div class="field wide"><label for="${id}">${esc(f.label)}</label><textarea id="${id}" name="${f.k}" rows="2">${esc(val)}</textarea></div>`;
  if (f.type === 'check') return `<label class="check-line wide"><input type="checkbox" name="${f.k}" ${val ? 'checked' : ''}> ${esc(f.label)}</label>`;
  if (f.type === 'scale') return `<fieldset class="field wide scale"><legend>${esc(f.label)}</legend><div class="scale-row"><span class="small muted">${esc(f.lo)}</span>${[1, 2, 3, 4, 5].map((n) => `<label><input type="radio" name="${f.k}" value="${n}" ${+val === n ? 'checked' : ''}><span>${n}</span></label>`).join('')}<span class="small muted">${esc(f.hi)}</span></div></fieldset>`;
  if (f.type === 'range') return `<div class="field wide"><label for="${id}">${esc(f.label)}: <output>${esc(val || 0)}</output>/10</label><input id="${id}" name="${f.k}" type="range" min="${f.min}" max="${f.max}" value="${esc(val || 0)}" oninput="this.previousElementSibling.querySelector('output').textContent=this.value"></div>`;
  return `<div class="field"><label for="${id}">${esc(f.label)}</label><input id="${id}" name="${f.k}" type="${f.type}" value="${esc(val)}" ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ''}></div>`;
}
function groupsHTML(groups, data = {}, prev = {}) {
  return groups.map((g) => `<details class="group" ${g.collapsed ? '' : 'open'}><summary>${esc(g.group)}</summary><div class="fields">${g.fields.map((f) => fieldHTML(f, data[f.k], prev[f.k])).join('')}</div></details>`).join('');
}
function readForm(form, fields) {
  const out = {};
  for (const f of fields) {
    const els = form.querySelectorAll(`[name="${f.k}"]`); if (!els.length) continue;
    if (f.type === 'check') { if (els[0].checked) out[f.k] = true; continue; }
    if (f.type === 'scale') { const c = [...els].find((e) => e.checked); if (c) out[f.k] = +c.value; continue; }
    const v = els[0].value.trim(); if (v === '') continue;
    if (f.type === 'number' || f.type === 'range') { const n = parseFloat(v.replace(/\./g, (m, i, s) => (s.includes(',') ? '' : '.')).replace(',', '.')); if (!Number.isNaN(n)) out[f.k] = n; }
    else out[f.k] = v;
  }
  return out;
}
const flat = (groups) => groups.flatMap((g) => g.fields);

// ================= Catat =================
const TABS = [['harian', 'Harian'], ['timbangan', 'Timbangan'], ['pita', 'Ukuran pita'], ['cek', 'Cek kesehatan'], ['mcu', 'MCU'], ['kebugaran', 'Kebugaran'], ['foto', 'Foto'], ['sakit', 'Sakit/cedera'], ['obat', 'Obat']];
let editing = {};
function renderCatat(sub) {
  sub = sub || 'harian';
  view().innerHTML = `<header class="page-head"><h1>Catat</h1></header><nav class="tabs" aria-label="Jenis catatan">${TABS.map(([k, l]) => `<a href="#/catat/${k}" ${k === sub ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav><div id="catat"></div>`;
  ({ harian: () => simpleTab('daily', SC.DAILY, (d) => 'daily:' + d, 'harian'), timbangan: () => simpleTab('scale', SC.SCALE, (d) => `scale:${d}:manual`, 'timbangan', { calc: true }), pita: tapeTab, cek: () => simpleTab('health', SC.HEALTH, (d) => `health:${d}:${uid()}`, 'cek', { multi: true }), mcu: mcuTab, kebugaran: () => simpleTab('fitness', SC.FITNESS, (d) => 'fitness:' + d, 'kebugaran'), foto: photoTab, sakit: () => simpleTab('sick', SC.SICK, () => 'sick:' + uid(), 'sakit', { multi: true, dateLabel: 'Tanggal mulai' }), obat: medTab }[sub] || (() => {}))();
  const tabs = $('.tabs'); const cur = $('.tabs [aria-current]'); if (cur) tabs.scrollLeft = cur.offsetLeft - 16;
}
function historyHTML(type, key, labelFn) {
  const rs = listRecs(type).slice(0, 30);
  if (!rs.length) return '';
  return `<section class="card"><h2>Riwayat</h2>${rs.map((r) => `<div class="hist"><span><b>${dl(r.date)}</b> <span class="muted small">${esc(labelFn(r))}${r.src && r.src !== 'manual' ? ' · dari ' + esc(r.src) : ''}</span></span><span><button class="mini" data-edit="${esc(r.id)}">Ubah</button><button class="mini danger" data-del="${esc(r.id)}" aria-label="Hapus">×</button></span></div>`).join('')}</section>`;
}
function wireHistory(onEdit) {
  $$('[data-edit]').forEach((b) => (b.onclick = () => onEdit(b.dataset.edit)));
  $$('[data-del]').forEach((b) => (b.onclick = async () => { if (await confirmBox('Hapus catatan ini?')) { await delRec(b.dataset.del); toast('Dihapus'); route(); } }));
}
const summary = (r, fields) => fields.filter((f) => r.data[f.k] !== undefined && r.data[f.k] !== '' && f.type === 'number').slice(0, 4).map((f) => `${f.label} ${fmt(r.data[f.k])}${f.unit ? ' ' + f.unit : ''}`).join(' · ');

function simpleTab(type, groups, idFn, tabKey, opt = {}) {
  const host = $('#catat');
  const fields = flat(groups);
  const ed = editing[tabKey] ? getRec(editing[tabKey]) : null;
  const date = ed ? ed.date : today();
  const existing = !opt.multi && !ed ? getRec(idFn(date)) : null;
  const rec = ed || existing;
  const prevRec = listRecs(type).find((r) => r.date < date);
  host.innerHTML = `<form class="card" id="frm"><div class="row-between"><div class="field"><label for="f-date">${opt.dateLabel || 'Tanggal'}</label><input type="date" id="f-date" value="${date}" max="${today()}"></div>${rec ? '<span class="badge info">Mengubah catatan</span>' : ''}</div>
    ${tabKey === 'timbangan' ? '<p class="hint">Isi angka yang muncul di aplikasi timbangan Anda. Yang tidak ada boleh dikosongkan.</p>' : ''}
    ${tabKey === 'cek' ? '<p class="hint">Tensi: duduk tenang 5 menit, ukur 2 kali selang 1 menit, isi rata-ratanya (PERHI 2021).</p>' : ''}
    ${groupsHTML(groups, rec ? rec.data : {}, prevRec ? prevRec.data : {})}
    <div id="calc"></div>
    <div class="savebar"><button class="btn primary" type="submit">Simpan</button>${rec ? '<button class="btn light" type="button" id="f-new">Catatan baru</button>' : ''}</div></form>${historyHTML(type, tabKey, (r) => summary(r, fields) || r.data.nama || '')}`;
  $('#f-date').onchange = (e) => { if (!opt.multi) { const r = getRec(idFn(e.target.value)); editing[tabKey] = r ? r.id : null; if (r || rec) simpleTab(type, groups, idFn, tabKey, opt); } };
  if ($('#f-new')) $('#f-new').onclick = () => { editing[tabKey] = null; simpleTab(type, groups, idFn, tabKey, opt); };
  if (opt.calc) { const upd = () => { const d = readForm($('#frm'), fields); const h = ST.height(); const imt = d.berat && h ? ST.calcIMT(d.berat, h.v) : null; const cat = ST.imtCat(imt); $('#calc').innerHTML = imt ? `<p class="calc">IMT dihitung: <b class="mono">${fmt(imt)}</b> · ${cat.t} ${badge(cat.l)}</p>` : (h ? '' : '<p class="hint">Isi tinggi badan di Saya agar IMT terhitung.</p>'); }; $('#frm').addEventListener('input', upd); upd(); }
  $('#frm').onsubmit = async (e) => {
    e.preventDefault();
    const d = $('#f-date').value || today();
    const data = readForm(e.target, fields);
    if (!Object.keys(data).length) return toast('Belum ada yang diisi');
    let id = rec ? rec.id : idFn(d);
    if (rec && !opt.multi && rec.date !== d) { await delRec(rec.id); id = idFn(d); }
    await putRec({ id, type, date: d, src: 'manual', data: { ...(rec && !opt.multi ? {} : {}), ...data } });
    editing[tabKey] = null; toast('Tersimpan' + (navigator.onLine ? '' : ' di perangkat. Dikirim saat online.'));
    simpleTab(type, groups, idFn, tabKey, opt);
  };
  wireHistory((id) => { editing[tabKey] = id; simpleTab(type, groups, idFn, tabKey, opt); window.scrollTo(0, 0); });
}

function tapeTab() {
  const host = $('#catat');
  const ed = editing.pita ? getRec(editing.pita) : getRec('tape:' + today());
  const date = ed ? ed.date : today();
  const data = ed ? ed.data : {};
  const prevRec = listRecs('tape').find((r) => r.date < date);
  const prev = prevRec ? prevRec.data : {};
  const hidden = settings().hiddenTape || [];
  const fields = SC.TAPE_FIELDS.filter((f) => !hidden.includes(f.k));
  host.innerHTML = `<form class="card" id="frm"><div class="row-between"><div class="field"><label for="f-date">Tanggal ukur</label><input type="date" id="f-date" value="${date}" max="${today()}"></div>${ed ? '<span class="badge info">Mengubah</span>' : ''}</div>
    <div class="rules"><b>Aturan ukur</b><ul><li>Pagi hari, rileks, tanpa menarik perut atau mengencangkan otot (kecuali bisep kencang).</li><li>Pita sejajar lantai, menempel pas tanpa menekan kulit.</li><li>Ukur sisi yang sama setiap kali. Ulangi tiap 2–4 minggu.</li></ul></div>
    ${SC.TAPE_GROUPS.map((g, i) => { const fs = fields.filter((f) => f.group === g); if (!fs.length) return ''; const filled = fs.filter((f) => data[f.k] !== undefined).length; return `<details class="group" ${i < 2 ? 'open' : ''}><summary>${esc(g)} <span class="muted small">${filled}/${fs.length}</span></summary><div class="fields">${fs.map((f) => fieldHTML(f, data[f.k], prev[f.k])).join('')}</div></details>`; }).join('')}
    <details class="group" open><summary>Kiri-kanan (13 bagian)</summary><div class="lr-form"><span></span><b>Kiri</b><b>Kanan</b>${SC.LR_PARTS.map(([k, n]) => `<span>${n}</span><input name="lr_${k}_L" inputmode="decimal" aria-label="${n} kiri" value="${esc(data['lr_' + k + '_L'] ?? '')}"><input name="lr_${k}_R" inputmode="decimal" aria-label="${n} kanan" value="${esc(data['lr_' + k + '_R'] ?? '')}">`).join('')}</div></details>
    <div id="calc"></div><p class="hint">Ukuran yang jarang dipakai bisa disembunyikan di Saya → Ukuran pita yang ditampilkan.</p>
    <div class="savebar"><button class="btn primary" type="submit">Simpan</button></div></form>${historyHTML('tape', 'pita', (r) => Object.keys(r.data).length + ' ukuran')}`;
  const lrFields = SC.LR_PARTS.flatMap(([k]) => [{ k: `lr_${k}_L`, type: 'number' }, { k: `lr_${k}_R`, type: 'number' }]);
  const upd = () => {
    const d = readForm($('#frm'), [...fields, ...lrFields]); const p = ST.profile(); const m = ST.isMale(p);
    const h = d.t47 || (ST.height() || {}).v; const w = d.t9 || d.t7;
    const out = [];
    if (d.t1 && h) { const imt = ST.calcIMT(d.t1, h); out.push(`IMT <b>${fmt(imt)}</b> (${ST.imtCat(imt).t})`); }
    if (w && h) out.push(`Pinggang/tinggi <b>${fmt(w / h, 2)}</b>`);
    if (w && d.t11) out.push(`Pinggang/pinggul <b>${fmt(w / d.t11, 2)}</b>`);
    const nv = ST.calcNavy(m, h, d.t3, w, d.t11); if (nv) out.push(`Lemak (rumus pita) <b>${fmt(nv)}%</b>`);
    $('#calc').innerHTML = out.length ? `<p class="calc">${out.join(' · ')}</p>` : '';
  };
  $('#frm').addEventListener('input', upd); upd();
  $('#f-date').onchange = (e) => { const r = getRec('tape:' + e.target.value); editing.pita = r ? r.id : null; if (r || ed) tapeTab(); };
  $('#frm').onsubmit = async (e) => {
    e.preventDefault(); const d = $('#f-date').value;
    const vals = readForm(e.target, [...fields, ...lrFields]);
    const keepHidden = Object.fromEntries(Object.entries(data).filter(([k]) => hidden.includes(k)));
    if (ed && ed.date !== d) await delRec(ed.id);
    await putRec({ id: 'tape:' + d, type: 'tape', date: d, src: 'manual', data: { ...keepHidden, ...vals } });
    editing.pita = null; toast('Ukuran pita tersimpan'); tapeTab();
  };
  wireHistory((id) => { editing.pita = id; tapeTab(); window.scrollTo(0, 0); });
}

function mcuTab() {
  const host = $('#catat');
  const ed = editing.mcu ? getRec(editing.mcu) : null;
  const d = ed ? ed.data : { items: {}, custom: [] };
  const items = d.items || {};
  const prevRec = listRecs('mcu').find((r) => !ed || r.date < ed.date);
  host.innerHTML = `<form class="card" id="frm">
    <div class="fields"><div class="field"><label for="m-date">Tanggal MCU</label><input type="date" id="m-date" value="${ed ? ed.date : today()}"></div><div class="field"><label for="m-tempat">Tempat/lab</label><input id="m-tempat" value="${esc(d.tempat || '')}"></div><div class="field"><label for="m-dokter">Dokter</label><input id="m-dokter" value="${esc(d.dokter || '')}"></div></div>
    <div class="field wide"><label for="m-file">Lampiran hasil (foto/PDF, disimpan terenkripsi)</label><input type="file" id="m-file" accept="image/*,application/pdf">${d.fileId ? `<button type="button" class="link" id="m-open">Buka lampiran tersimpan</button>` : ''}</div>
    <p class="hint">Isi angka sesuai lembar hasil. Rujukan bawaan bisa diganti dengan rujukan dari lab Anda, karena tiap lab bisa berbeda.</p>
    ${SC.MCU.map((g, gi) => `<details class="group" ${gi < 5 ? 'open' : ''}><summary>${esc(g.group)} <span class="muted small">${g.items.filter((i) => items[i.k] && items[i.k].v !== '').length || ''}</span></summary>
      ${g.custom ? `<div id="m-custom">${(d.custom || []).map(customRow).join('')}</div><button type="button" class="btn light" id="m-add">+ Pemeriksaan lain</button>` : `<div class="lab-rows">${g.items.map((i) => labRowHTML(i, items[i.k], prevRec && prevRec.data.items && prevRec.data.items[i.k])).join('')}</div>`}</details>`).join('')}
    <div class="savebar"><button class="btn primary" type="submit">Simpan MCU</button>${ed ? '<button class="btn light" type="button" id="f-new">MCU baru</button>' : ''}</div></form>${historyHTML('mcu', 'mcu', (r) => (r.data.tempat || '') + ' · ' + Object.values(r.data.items || {}).filter((x) => x.v !== '').length + ' hasil')}`;
  const flag = (row) => { const v = parseFloat(row.querySelector('.v').value.replace(',', '.')); const lo = parseFloat((row.querySelector('.lo') || {}).value?.replace(',', '.')); const hi = parseFloat((row.querySelector('.hi') || {}).value?.replace(',', '.')); const f = row.querySelector('.flag'); if (!f) return; f.textContent = isNaN(v) ? '' : !isNaN(hi) && v > hi ? 'H' : !isNaN(lo) && v < lo ? 'L' : ''; f.className = 'flag ' + (f.textContent ? 'on' : ''); };
  $$('.lab-row').forEach((r) => { r.addEventListener('input', () => flag(r)); flag(r); });
  $('#m-add').onclick = () => $('#m-custom').insertAdjacentHTML('beforeend', customRow({}));
  if ($('#f-new')) $('#f-new').onclick = () => { editing.mcu = null; mcuTab(); };
  if ($('#m-open')) $('#m-open').onclick = async () => { const u = await fetchPhoto(d.fileId); if (u) { const w = window.open(); w.document.write(u.startsWith('data:application/pdf') ? `<iframe src="${u}" style="border:0;width:100%;height:100vh"></iframe>` : `<img src="${u}" style="max-width:100%">`); } else toast('Lampiran belum tersedia offline'); };
  $('#frm').onsubmit = async (e) => {
    e.preventDefault();
    const out = {};
    $$('.lab-row').forEach((r) => { const k = r.dataset.k; const v = r.querySelector('.v').value.trim(); if (v === '') return; const num = (x) => (x && x.value.trim() !== '' ? parseFloat(x.value.replace(',', '.')) : null); const isNum = r.dataset.t === 'lab'; out[k] = { v: isNum ? parseFloat(v.replace(',', '.')) : v, ...(isNum ? { lo: num(r.querySelector('.lo')), hi: num(r.querySelector('.hi')) } : {}) }; });
    const custom = $$('.custom-row').map((r) => ({ name: r.querySelector('.cn').value.trim(), v: r.querySelector('.cv').value.trim(), unit: r.querySelector('.cu').value.trim(), lo: r.querySelector('.cl').value.trim(), hi: r.querySelector('.ch').value.trim() })).filter((c) => c.name && c.v);
    let fileId = d.fileId;
    const file = $('#m-file').files[0];
    if (file) { if (file.size > 8e6) return toast('Lampiran maksimal 8 MB'); fileId = 'mcu-' + uid(); await store.putBlob(fileId, file.type.startsWith('image/') ? await compressImage(file, 1800, 0.8) : await fileToDataURL(file)); }
    const date = $('#m-date').value || today();
    if (ed && ed.date !== date) { /* id tetap */ }
    await putRec({ id: ed ? ed.id : 'mcu:' + date + ':' + uid(), type: 'mcu', date, src: 'manual', data: { tempat: $('#m-tempat').value.trim(), dokter: $('#m-dokter').value.trim(), items: out, custom, fileId } });
    editing.mcu = null; toast('MCU tersimpan'); mcuTab();
  };
  wireHistory((id) => { editing.mcu = id; mcuTab(); window.scrollTo(0, 0); });
}
function labRowHTML(i, it = {}, prev) {
  if (i.type !== 'lab') return `<div class="lab-row text" data-k="${i.k}" data-t="text"><label>${esc(i.label)}</label>${i.opts ? `<select class="v"><option value="">–</option>${i.opts.map((o) => `<option ${it.v === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>` : `<input class="v" value="${esc(it.v ?? '')}">`}</div>`;
  const lo = it.lo ?? i.lo, hi = it.hi ?? i.hi;
  return `<div class="lab-row" data-k="${i.k}" data-t="lab"><label>${esc(i.label)} <span class="unit">${esc(i.unit || '')}</span>${prev && prev.v !== '' ? `<span class="prev">sebelumnya ${esc(prev.v)}</span>` : ''}</label><input class="v" inputmode="decimal" value="${esc(it.v ?? '')}" aria-label="${esc(i.label)}"><span class="flag"></span><span class="ref"><input class="lo" inputmode="decimal" value="${esc(lo ?? '')}" aria-label="Rujukan bawah">–<input class="hi" inputmode="decimal" value="${esc(hi ?? '')}" aria-label="Rujukan atas"></span></div>`;
}
const customRow = (c) => `<div class="custom-row"><input class="cn" placeholder="Nama pemeriksaan" value="${esc(c.name || '')}"><input class="cv" placeholder="Hasil" value="${esc(c.v || '')}"><input class="cu" placeholder="Satuan" value="${esc(c.unit || '')}"><input class="cl" placeholder="Rujukan bawah" value="${esc(c.lo || '')}"><input class="ch" placeholder="Rujukan atas" value="${esc(c.hi || '')}"></div>`;

const fileToDataURL = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
async function compressImage(file, max = 1280, q = 0.75) {
  const url = await fileToDataURL(file);
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  const s = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', q);
}

async function photoTab() {
  const host = $('#catat');
  const ph = listRecs('photo');
  host.innerHTML = `<form class="card" id="frm"><div class="fields"><div class="field"><label for="p-date">Tanggal</label><input type="date" id="p-date" value="${today()}"></div><div class="field"><label for="p-pose">Posisi</label><select id="p-pose"><option>Depan</option><option>Samping</option><option>Belakang</option><option>Lain</option></select></div></div>
    <div class="field wide"><label for="p-file">Foto</label><input type="file" id="p-file" accept="image/*" capture="environment" multiple></div>
    <p class="hint">Tips: cahaya, jarak, pakaian, dan jam yang sama setiap kali. Foto dikecilkan dan dienkripsi sebelum disimpan.</p>
    <div class="savebar"><button class="btn primary" type="submit">Simpan foto</button></div></form>
    <section class="card"><h2>Galeri</h2><div class="gallery" id="gal">${ph.length ? '' : '<p class="muted">Belum ada foto.</p>'}</div></section>`;
  $('#frm').onsubmit = async (e) => {
    e.preventDefault(); const files = [...$('#p-file').files]; if (!files.length) return toast('Pilih foto dulu');
    for (const f of files) { const id = 'ph-' + uid(); await store.putBlob(id, await compressImage(f)); await putRec({ id: 'photo:' + id, type: 'photo', date: $('#p-date').value, data: { pose: $('#p-pose').value, blobId: id } }); }
    toast('Foto tersimpan'); photoTab();
  };
  const gal = $('#gal');
  for (const p of ph.slice(0, 60)) {
    const fig = document.createElement('figure'); fig.innerHTML = `<div class="ph-img"></div><figcaption>${dl(p.date)} · ${esc(p.data.pose)} <button class="mini danger" data-del="${esc(p.id)}" aria-label="Hapus foto">×</button></figcaption>`;
    gal.appendChild(fig);
    fetchPhoto(p.data.blobId).then((u) => { if (u) fig.querySelector('.ph-img').innerHTML = `<img src="${u}" alt="Foto ${esc(p.data.pose)} ${dl(p.date)}" loading="lazy">`; else fig.querySelector('.ph-img').textContent = 'Belum terunduh'; });
  }
  wireHistory(() => {});
}

function medTab() {
  const host = $('#catat');
  const meds = listRecs('med');
  const ed = editing.obat ? getRec(editing.obat) : null; const d = ed ? ed.data : { jadwal: [] };
  host.innerHTML = `<form class="card" id="frm"><h2>${ed ? 'Ubah' : 'Tambah'} obat/suplemen</h2><div class="fields">
    <div class="field"><label for="o-nama">Nama</label><input id="o-nama" required value="${esc(d.nama || '')}"></div>
    <div class="field"><label for="o-jenis">Jenis</label><select id="o-jenis">${['Obat dokter', 'Obat bebas', 'Suplemen', 'Herbal'].map((o) => `<option ${o === d.jenis ? 'selected' : ''}>${o}</option>`).join('')}</select></div>
    <div class="field"><label for="o-dosis">Dosis</label><input id="o-dosis" placeholder="Misalnya: 500 mg, 1 tablet" value="${esc(d.dosis || '')}"></div>
    <div class="field"><label for="o-mulai">Mulai</label><input type="date" id="o-mulai" value="${esc(d.mulai || today())}"></div>
    <div class="field"><label for="o-selesai">Selesai (kosongkan bila rutin)</label><input type="date" id="o-selesai" value="${esc(d.selesai || '')}"></div>
    <div class="field"><label for="o-untuk">Untuk</label><input id="o-untuk" placeholder="Misalnya: kolesterol" value="${esc(d.untuk || '')}"></div></div>
    <fieldset class="field wide"><legend>Jadwal</legend><div class="chips">${['Pagi', 'Siang', 'Sore', 'Malam', 'Bila perlu'].map((j) => `<label class="chip"><input type="checkbox" name="jadwal" value="${j}" ${(d.jadwal || []).includes(j) ? 'checked' : ''}><span>${j}</span></label>`).join('')}</div></fieldset>
    <label class="check-line"><input type="checkbox" id="o-aktif" ${d.aktif === false ? '' : 'checked'}> Masih diminum</label>
    <div class="savebar"><button class="btn primary">Simpan</button>${ed ? '<button type="button" class="btn light" id="f-new">Batal</button>' : ''}</div></form>
    <section class="card"><h2>Daftar</h2>${meds.length ? meds.map((m) => `<div class="hist"><span><b>${esc(m.data.nama)}</b> <span class="muted small">${esc(m.data.jenis)} · ${esc(m.data.dosis || '')} · ${esc((m.data.jadwal || []).join(', '))}${m.data.aktif === false ? ' · berhenti' : ''}</span></span><span><button class="mini" data-edit="${m.id}">Ubah</button><button class="mini danger" data-del="${m.id}" aria-label="Hapus">×</button></span></div>`).join('') : '<p class="muted">Belum ada.</p>'}</section>
    <section class="card"><h2>Kepatuhan 7 hari</h2>${meds.filter((m) => m.data.aktif !== false).map((m) => { const days = ST.lastDays(7); const n = days.filter((dd) => ((getRec('medlog:' + dd) || {}).data || {})[m.id]).length; return `<div class="row-between"><span>${esc(m.data.nama)}</span><span class="mono">${n}/7 hari</span></div>`; }).join('') || '<p class="muted">–</p>'}<p class="hint">Centang obat yang sudah diminum di Beranda.</p></section>`;
  if ($('#f-new')) $('#f-new').onclick = () => { editing.obat = null; medTab(); };
  $('#frm').onsubmit = async (e) => {
    e.preventDefault();
    const data = { nama: $('#o-nama').value.trim(), jenis: $('#o-jenis').value, dosis: $('#o-dosis').value.trim(), mulai: $('#o-mulai').value, selesai: $('#o-selesai').value, untuk: $('#o-untuk').value.trim(), jadwal: $$('[name=jadwal]:checked').map((x) => x.value), aktif: $('#o-aktif').checked };
    await putRec({ id: ed ? ed.id : 'med:' + uid(), type: 'med', date: 'meta', data });
    editing.obat = null; toast('Tersimpan'); medTab();
  };
  wireHistory((id) => { editing.obat = id; medTab(); window.scrollTo(0, 0); });
}

// ================= Status =================
let statusFilter = 'semua';
function renderStatus() {
  const comb = ST.combinedStatus(); const sys = ST.systems();
  const cnt = { baik: 0, perhatian: 0, dokter: 0, kosong: 0 }; sys.forEach((s) => cnt[s.label]++);
  const lastMcu = listRecs('mcu')[0];
  view().innerHTML = `<header class="page-head"><h1>Status seluruh tubuh</h1><p class="muted">Skrining berdasarkan patokan resmi, bukan diagnosis.</p>
    <div class="counts">${['baik', 'perhatian', 'dokter', 'kosong'].map((l) => `<span class="count ${l}"><b>${cnt[l]}</b><span>${ST.LBL[l]}</span></span>`).join('')}</div>
    <a class="btn light" href="#/saya/laporan">${icon('down', 18)} Buat laporan PDF</a></header>
    <section class="card"><div class="row-between"><h2>Status tubuh gabungan</h2>${badge(comb.label)}</div><p class="big">${esc(comb.title)}</p><p class="muted">${esc(comb.text)}</p><p class="small muted">Menggabungkan IMT, lingkar perut, rasio pinggang-tinggi, lemak tubuh, massa/kekuatan otot, dan tanda gangguan organ (PNPK 2025, Lancet Commission 2025, AWGS 2019).</p></section>
    ${lastMcu && lastMcu.data.items && lastMcu.data.items.kesimpulan ? `<section class="card"><h2>Kesimpulan dokter MCU</h2><p><b>${esc(lastMcu.data.items.kesimpulan.v)}</b> · ${dl(lastMcu.date)}</p><p class="muted">${esc((lastMcu.data.items.saran || {}).v || '')}</p></section>` : ''}
    <div class="pills" role="group" aria-label="Saring">${[['semua', 'Semua'], ['masalah', 'Perlu perhatian & dokter'], ['ada', 'Yang ada datanya']].map(([k, l]) => `<button class="pill ${statusFilter === k ? 'on' : ''}" data-f="${k}" aria-pressed="${statusFilter === k}">${l}</button>`).join('')}</div>
    ${sys.map((s) => { const rows = s.rows.filter((r) => statusFilter === 'semua' || (statusFilter === 'masalah' ? r.label === 'dokter' || r.label === 'perhatian' : r.label !== 'kosong')); if (statusFilter !== 'semua' && !rows.length) return ''; return `<details class="card sys" ${s.label === 'dokter' || s.label === 'perhatian' ? 'open' : ''}><summary><span class="sys-name">${esc(s.name)}</span>${badge(s.label)}</summary>
      ${rows.map((r) => `<div class="srow ${r.label}"><div class="row-between"><span class="sname">${esc(r.name)}</span><span class="mono">${esc(r.value)}</span></div><div class="row-between"><span class="small">${r.label !== 'kosong' && r.label !== 'info' ? badge(r.label) + ' ' : ''}${esc(r.text)}</span>${r.date ? `<span class="small muted">${dl(r.date)}</span>` : ''}</div><div class="small muted">${esc(r.ref)}${r.src ? ' · ' + esc(r.src) : ''}</div></div>`).join('')}</details>`; }).join('')}
    <p class="small muted pad">Label tiap sistem mengikuti hasil terburuk di sistem itu. Angka bertanda [cek ulang] belum diverifikasi ulang ke sumber primer.</p>`;
  $$('[data-f]').forEach((b) => (b.onclick = () => { statusFilter = b.dataset.f; renderStatus(); }));
}

// ================= Grafik =================
let gMetric = 'calc.imt', gRange = 90;
function seriesFor(m, since) {
  if (m.type === 'calc') {
    const dates = [...new Set([...listRecs('scale'), ...listRecs('daily'), ...listRecs('tape')].map((r) => r.date))].filter((d) => d >= since).sort();
    return dates.map((d) => ({ date: d, v: ST.calcAt(m.k, d) })).filter((p) => p.v !== null && isFinite(p.v));
  }
  if (m.type === 'dev') {
    const dates = [...new Set([...S.recs.values()].filter((r) => r.type === 'dev' && !r.deleted && r.date >= since).map((r) => r.date))].sort();
    return dates.map((d) => ({ date: d, v: ST.dayValue(d, m.k) })).filter((p) => p.v !== null);
  }
  const byDate = new Map();
  for (const r of listRecs(m.type)) { if (r.date < since) continue; const v = ST.valueOf(r, m.k); if (v === null || v === '' || isNaN(+v)) continue; if (!byDate.has(r.date)) byDate.set(r.date, +v); }
  return [...byDate.entries()].sort().map(([date, v]) => ({ date, v }));
}
function renderGrafik() {
  const metrics = SC.chartMetrics();
  const groups = [...new Set(metrics.map((m) => m.group))];
  const m = metrics.find((x) => x.id === gMetric) || metrics[0];
  const since = gRange ? ST.isoDate(new Date(Date.now() - gRange * 864e5)) : '0000';
  const pts = seriesFor(m, since);
  const tgt = m.k === 'berat' ? (settings().targets || {}).berat : m.k === 'langkah' ? (settings().targets || {}).langkah : null;
  const sick = listRecs('sick').map((r) => ({ from: r.date, to: r.data.selesai || today() }));
  const vals = pts.map((p) => p.v);
  const t = listRecs('tape').find((r) => SC.LR_PARTS.some(([k]) => r.data['lr_' + k + '_L'] !== undefined));
  const wos = listRecs('workout').slice(0, 10);
  view().innerHTML = `<header class="page-head"><h1>Grafik</h1></header>
    <section class="card"><div class="field wide"><label for="g-m">Data</label><select id="g-m">${groups.map((g) => `<optgroup label="${esc(g)}">${metrics.filter((x) => x.group === g).map((x) => `<option value="${x.id}" ${x.id === m.id ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</optgroup>`).join('')}</select></div>
    <div class="pills" role="group" aria-label="Rentang">${[[30, '1 bln'], [90, '3 bln'], [180, '6 bln'], [365, '1 thn'], [0, 'Semua']].map(([d, l]) => `<button class="pill ${gRange === d ? 'on' : ''}" data-r="${d}">${l}</button>`).join('')}</div>
    <h2 class="chart-title">${esc(m.label)} <span class="muted small">${esc(m.unit)}</span></h2><div id="chart" class="chart"></div>
    ${sick.length ? '<p class="small muted"><span class="sick-key"></span> masa sakit/cedera</p>' : ''}
    ${vals.length ? `<div class="stats">${[['Terbaru', vals[vals.length - 1]], ['Perubahan', vals.length > 1 ? vals[vals.length - 1] - vals[0] : null], ['Rata-rata', vals.reduce((a, b) => a + b, 0) / vals.length], ['Terendah', Math.min(...vals)], ['Tertinggi', Math.max(...vals)]].map(([l, v]) => `<div><span class="small muted">${l}</span><b class="mono">${v === null ? '–' : (l === 'Perubahan' && v > 0 ? '+' : '') + fmt(v, 2)}</b></div>`).join('')}</div>` : ''}
    <details><summary>Tabel angka (${pts.length})</summary><table class="tbl">${pts.slice().reverse().map((p) => `<tr><td>${dl(p.date)}</td><td class="mono">${fmt(p.v, 2)}</td></tr>`).join('')}</table></details></section>
    <section class="card"><h2>Kiri-kanan</h2><p class="small muted">${t ? dl(t.date) + ' · batang ke kanan = sisi kanan lebih besar' : ''}</p><div id="lr"></div></section>
    ${wos.length ? `<section class="card"><h2>Olahraga terakhir</h2>${wos.map((w) => `<div class="hist"><span><b>${esc(w.data.sport || 'Olahraga')}</b> <span class="muted small">${dl(w.date)} · ${w.data.durMin || '–'} mnt${w.data.distKm ? ' · ' + fmt(w.data.distKm, 2) + ' km' : ''}${w.data.avgHr ? ' · ' + w.data.avgHr + ' bpm' : ''} · ${esc(w.src)}</span></span></div>`).join('')}</section>` : ''}
    <section class="card"><h2>Bandingkan foto</h2><div id="cmp"></div></section>`;
  lineChart($('#chart'), pts, { unit: m.unit, target: tgt || null, sick });
  lrBars($('#lr'), t ? SC.LR_PARTS.filter(([k]) => t.data['lr_' + k + '_L'] !== undefined && t.data['lr_' + k + '_R'] !== undefined).map(([k, n]) => ({ name: n, l: +t.data['lr_' + k + '_L'], r: +t.data['lr_' + k + '_R'] })) : []);
  $('#g-m').onchange = (e) => { gMetric = e.target.value; renderGrafik(); };
  $$('[data-r]').forEach((b) => (b.onclick = () => { gRange = +b.dataset.r; renderGrafik(); }));
  const ph = listRecs('photo');
  const cmp = $('#cmp');
  if (ph.length < 2) cmp.innerHTML = '<p class="muted">Simpan minimal 2 foto untuk membandingkan.</p>';
  else {
    const opts = ph.map((p, i) => `<option value="${i}">${dl(p.date)} · ${esc(p.data.pose)}</option>`).join('');
    cmp.innerHTML = `<div class="fields"><select id="c-a" aria-label="Foto kiri">${opts}</select><select id="c-b" aria-label="Foto kanan">${opts}</select></div><div class="cmp"><div id="c-ia"></div><div id="c-ib"></div></div>`;
    $('#c-a').value = ph.length - 1; $('#c-b').value = 0;
    const show = async () => { for (const [s, t2] of [['#c-a', '#c-ia'], ['#c-b', '#c-ib']]) { const u = await fetchPhoto(ph[+$(s).value].data.blobId); $(t2).innerHTML = u ? `<img src="${u}" alt="">` : '<p class="muted">Belum terunduh</p>'; } };
    $('#c-a').onchange = $('#c-b').onchange = show; show();
  }
}

// ================= Saya =================
function renderSaya(sub) {
  if (sub === 'perangkat') return renderPerangkat();
  if (sub === 'laporan') return renderLaporan();
  if (sub === 'data') return renderData();
  const p = ST.profile(); const st = settings(); const tg = st.targets || {}; const rm = st.reminders || {};
  const isIOS = /iPhone|iPad/.test(navigator.userAgent); const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  view().innerHTML = `<header class="page-head"><h1>Saya</h1></header>
    ${standalone ? '' : `<section class="card install"><h2>Pasang di layar utama</h2><p class="muted">Buka seperti aplikasi dan tetap bisa dipakai tanpa internet.</p>${window._installEvt ? '<button class="btn primary" id="i-btn">Pasang aplikasi</button>' : isIOS ? '<ol class="small"><li>Buka di Safari</li><li>Ketuk tombol Bagikan</li><li>Pilih "Tambahkan ke Layar Utama"</li></ol>' : '<ol class="small"><li>Buka di Chrome/Edge</li><li>Menu ⋮ → "Instal aplikasi" / "Tambahkan ke layar utama"</li></ol>'}</section>`}
    <nav class="menu"><a href="#/saya/perangkat" class="btn primary">Perangkat, sinkron & PIN ›</a><a href="#/saya/laporan" class="btn light">Buat laporan PDF untuk dokter / pelatih ›</a><a href="#/saya/data" class="btn light">Impor, ekspor & cadangan ›</a></nav>
    <form class="card" id="prof">${groupsHTML(SC.PROFILE, p)}<div class="savebar"><button class="btn primary">Simpan profil</button></div></form>
    <form class="card" id="tgt"><h2>Target dan pengingat</h2><div class="fields">
      ${fieldHTML({ k: 'berat', label: 'Target berat', unit: 'kg', type: 'number' }, tg.berat)}${fieldHTML({ k: 'air', label: 'Air minum', unit: 'gelas/hari', type: 'number', hint: 'AKG 2019: ± 2,5 L pria / 2,3 L wanita dewasa' }, tg.air)}
      ${fieldHTML({ k: 'tidur', label: 'Tidur', unit: 'jam', type: 'number', hint: 'Dewasa 7–9 jam' }, tg.tidur)}${fieldHTML({ k: 'langkah', label: 'Langkah', unit: '/hari', type: 'number', hint: '8.000–10.000 (<60 th)' }, tg.langkah)}
      ${fieldHTML({ k: 'r_scale', label: 'Pengingat timbangan tiap', unit: 'hari', type: 'number' }, rm.scale)}${fieldHTML({ k: 'r_tape', label: 'Ukuran pita tiap', unit: 'hari', type: 'number' }, rm.tape)}
      ${fieldHTML({ k: 'r_photo', label: 'Foto progres tiap', unit: 'hari', type: 'number' }, rm.photo)}${fieldHTML({ k: 'r_fitness', label: 'Tes kebugaran tiap', unit: 'hari', type: 'number' }, rm.fitness)}
      ${fieldHTML({ k: 'r_health', label: 'Cek tensi/lab tiap', unit: 'hari', type: 'number' }, rm.health)}${fieldHTML({ k: 'r_mcu', label: 'MCU tiap', unit: 'hari', type: 'number' }, rm.mcu)}
    </div><div class="savebar"><button class="btn primary">Simpan</button></div></form>
    <section class="card"><details><summary>Ukuran pita yang ditampilkan (${73 - (st.hiddenTape || []).length} dari 73)</summary><form id="hid">${SC.TAPE_GROUPS.map((g) => `<h3>${esc(g)}</h3>${SC.TAPE_FIELDS.filter((f) => f.group === g).map((f) => `<label class="check-line"><input type="checkbox" value="${f.k}" ${(st.hiddenTape || []).includes(f.k) ? '' : 'checked'}> ${esc(f.label)}</label>`).join('')}`).join('')}<div class="savebar"><button class="btn primary">Simpan</button></div></form></details></section>
    <p class="small muted pad">Catatan Tubuhku · data terenkripsi dan disinkronkan ke repo GitHub privat Anda. Hanya bisa dibuka dengan PIN.</p>`;
  if ($('#i-btn')) $('#i-btn').onclick = async () => { window._installEvt.prompt(); await window._installEvt.userChoice; window._installEvt = null; renderSaya(); };
  $('#prof').onsubmit = async (e) => { e.preventDefault(); await putRec({ ...getRec('profile'), data: readForm(e.target, flat(SC.PROFILE)) }); toast('Profil tersimpan'); };
  $('#tgt').onsubmit = async (e) => {
    e.preventDefault(); const d = readForm(e.target, ['berat', 'air', 'tidur', 'langkah', 'r_scale', 'r_tape', 'r_photo', 'r_fitness', 'r_health', 'r_mcu'].map((k) => ({ k, type: 'number' })));
    await saveSettings({ targets: { ...tg, berat: d.berat ?? null, air: d.air ?? 8, tidur: d.tidur ?? 7, langkah: d.langkah ?? 8000 }, reminders: { scale: d.r_scale, tape: d.r_tape, photo: d.r_photo, fitness: d.r_fitness, health: d.r_health, mcu: d.r_mcu } }); toast('Tersimpan');
  };
  $('#hid').onsubmit = async (e) => { e.preventDefault(); await saveSettings({ hiddenTape: $$('#hid input:not(:checked)').map((x) => x.value) }); toast('Tersimpan'); renderSaya(); };
}

let devTab = 'akun';
async function renderPerangkat() {
  const cfg = await ghConfig(); const st = settings(); const last = await kvGet('lastSync'); const n = await pendingCount();
  const devs = Object.entries(st.devices || {}); const myId = await kvGet('deviceId');
  const sources = [...new Set([...S.recs.values()].filter((r) => r.type === 'dev').map((r) => r.src))];
  view().innerHTML = `<header class="page-head"><a href="#/saya" class="back">‹ Kembali</a><h1>Perangkat & sinkron</h1><p class="muted">Sambungkan jam, cincin, gelang, timbangan, atau tensimeter. Yang tidak bisa otomatis tetap bisa lewat impor file.</p></header>
    <section class="card ${cfg ? 'okcard' : ''}"><div class="row-between"><div><h2>${cfg ? 'Tersambung ke GitHub' : 'Belum tersambung ke GitHub'}</h2><p class="small muted">${cfg ? `${esc(cfg.repo)} · ${last ? 'terakhir ' + new Date(last).toLocaleString('id-ID') : 'belum pernah'}${n ? ' · ' + n + ' menunggu' : ''} · terenkripsi` : 'Data hanya ada di perangkat ini.'}</p></div>${cfg ? `<button class="btn light" id="s-now">${icon('sync', 18)} Sinkron</button>` : ''}</div>
      <details ${cfg ? '' : 'open'}><summary>${cfg ? 'Ganti repo/token' : 'Sambungkan'}</summary>${githubFormHTML()}<p class="gate-err" id="g-err"></p><button class="btn primary" id="g-ok">Simpan dan sinkron</button>${cfg ? '<button class="btn light" id="g-off">Putuskan GitHub di perangkat ini</button>' : ''}</details></section>
    <section class="card"><h2>Sumber data</h2><div class="pills" role="group">${[['akun', 'Akun merek'], ['iphone', 'iPhone'], ['bt', 'Bluetooth'], ['file', 'Impor file']].map(([k, l]) => `<button class="pill ${devTab === k ? 'on' : ''}" data-t="${k}">${l}</button>`).join('')}</div><div id="dev-body"></div></section>
    <section class="card"><h2>Sumber utama per data</h2><p class="small muted">Kalau dua alat mencatat hal yang sama di hari yang sama, yang dipakai:</p>
      ${['langkah', 'tidur', 'nadiIstirahat', 'hrv', 'spo2', 'berat', 'menitAktif'].map((k) => { const f = SC.DEVICE_FIELDS.find((x) => x.k === k); return `<div class="row-between prio"><label for="pr-${k}">${f.label}</label><select id="pr-${k}" data-prio="${k}"><option value="">Otomatis (manual dulu)</option><option value="manual" ${st.priority[k] === 'manual' ? 'selected' : ''}>Isi manual</option>${sources.map((s) => `<option ${st.priority[k] === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>`; }).join('')}</section>
    <section class="card"><h2>Perangkat yang membuka data</h2>${devs.length ? devs.map(([id, d]) => `<div class="hist"><span><b>${esc(d.name)}</b> <span class="small muted">terakhir ${new Date(d.lastSeen).toLocaleString('id-ID')}</span></span>${id === myId ? '<span class="badge baik">Ini</span>' : ''}</div>`).join('') : '<p class="muted small">Muncul setelah sinkron.</p>'}
      <p class="small muted">Untuk memutus perangkat yang hilang: cabut token di GitHub (Settings → Developer settings → Fine-grained tokens), buat token baru, lalu sambungkan ulang perangkat yang masih dipakai. Ganti PIN juga.</p>
      ${cfg ? `<button class="btn light" id="qr-btn">Tambah perangkat baru (kode QR)</button><div id="qr"></div>` : ''}</section>
    <section class="card"><h2>Keamanan</h2>
      <div class="row-between prio"><label for="al">Kunci otomatis</label><select id="al">${[1, 2, 5, 10, 15, 30].map((m) => `<option value="${m}" ${st.autolock === m ? 'selected' : ''}>${m} menit</option>`).join('')}</select></div>
      <button class="btn light" id="pin-ch">Ganti PIN</button><button class="btn light" id="rec-new">Buat kode pemulihan baru</button><button class="btn light" id="lock">Kunci sekarang</button>
      <button class="btn danger" id="wipe">Keluar dan hapus data dari perangkat ini</button>
      <p class="small muted">Enkripsi AES-256-GCM. Kunci dibungkus PIN (PBKDF2-SHA256 600.000 putaran) dan kode pemulihan. PIN tidak pernah dikirim ke mana pun.</p></section>`;
  if ($('#s-now')) $('#s-now').onclick = () => doSync(true).then(renderPerangkat);
  $('#g-ok').onclick = async () => {
    const repo = $('#g-repo').value.trim().replace(/^https:\/\/github.com\//, '').replace(/\.git$/, ''), token = $('#g-token').value.trim();
    $('#g-err').textContent = 'Memeriksa…';
    try {
      await testConnection(repo, token);
      const kr = await fetchRemoteKeyring(repo, token);
      if (kr && kr.pin.salt !== S.keyring.pin.salt && kr.created !== S.keyring.created) { $('#g-err').textContent = 'Repo ini berisi data Catatan Tubuhku lain (kunci berbeda). Pakai repo kosong, atau di perangkat baru pilih "Sambungkan ke data yang sudah ada".'; return; }
      await setGhConfig({ repo, token }); await kvSet('shas', kr ? { 'keys.json': 'remote' } : {});
      const all = [...new Set([...S.recs.values()].map(store.monthOf))]; for (const m of all) await store.markDirty(m);
      await doSync(true); renderPerangkat();
    } catch (e) { $('#g-err').textContent = e.message; }
  };
  if ($('#g-off')) $('#g-off').onclick = async () => { if (await confirmBox('Putuskan GitHub di perangkat ini? Data lokal tetap ada.')) { await store.kvDel('gh'); await kvSet('shas', {}); renderPerangkat(); } };
  $$('[data-t]').forEach((b) => (b.onclick = () => { devTab = b.dataset.t; renderPerangkat(); }));
  $$('[data-prio]').forEach((s) => (s.onchange = async () => { await saveSettings({ priority: { ...settings().priority, [s.dataset.prio]: s.value } }); }));
  $('#al').onchange = async (e) => { await saveSettings({ autolock: +e.target.value }); resetAutolock(); toast('Tersimpan'); };
  $('#lock').onclick = lockNow;
  $('#pin-ch').onclick = changePin;
  $('#rec-new').onclick = async () => { if (!(await confirmBox('Kode pemulihan lama tidak berlaku lagi. Lanjut?'))) return; const { keyring, recovery } = await store.rewrapRecovery(S.keyring, S.key); S.keyring = keyring; await kvSet('keyring', keyring); await kvSet('keyringDirty', true); doSync(); alert('Kode pemulihan baru (simpan baik-baik):\n\n' + recovery); };
  $('#wipe').onclick = async () => { if (!(await confirmBox('Hapus semua data dari perangkat ini? Data di GitHub tidak terhapus. Catatan yang belum tersinkron akan hilang.'))) return; await store.wipeAll(); location.reload(); };
  if ($('#qr-btn')) $('#qr-btn').onclick = async () => {
    const code = 'CT1.' + btoa(JSON.stringify({ r: cfg.repo, t: cfg.token }));
    const link = location.origin + location.pathname + '?sambung=' + encodeURIComponent(code);
    $('#qr').innerHTML = `<div class="qrbox"><div id="qr-img" class="qr-img"></div><div><p class="small"><b>Pindai dengan kamera perangkat baru</b>, atau salin kode sambung. Perangkat baru tetap meminta PIN.</p><button class="btn light" id="qr-copy">Salin kode sambung</button><p class="small muted">Kode ini berisi token GitHub. Jangan dibagikan. Tutup setelah dipakai.</p></div></div>`;
    $('#qr-copy').onclick = () => navigator.clipboard.writeText(code).then(() => toast('Kode disalin'));
    try { await loadScript('https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'); const q = window.qrcode(0, 'L'); q.addData(link); q.make(); $('#qr-img').innerHTML = q.createSvgTag({ cellSize: 3, margin: 2, scalable: true }); } catch (e) { $('#qr-img').textContent = 'QR butuh internet. Pakai kode sambung.'; }
    setTimeout(() => { if ($('#qr')) $('#qr').innerHTML = ''; }, 120000);
  };
  renderDevBody();
}
const loadScript = (src) => new Promise((res, rej) => { if ([...document.scripts].some((s) => s.src === src)) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });

function renderDevBody() {
  const host = $('#dev-body'); const st = settings();
  if (devTab === 'akun') {
    host.innerHTML = `<p class="small muted">Login ke akun merek sekali, data ditarik otomatis tiap aplikasi dibuka. Butuh Cloudflare Worker gratis (lihat README) dan aplikasi developer gratis di tiap merek.</p>
      <div class="field wide"><label for="w-url">Alamat Worker</label><input id="w-url" placeholder="https://catatan-oauth.namaanda.workers.dev" value="${esc(st.workerUrl || '')}"></div>
      ${Object.entries(DV.PROVIDERS).map(([k, p]) => { const on = st.oauth && st.oauth[k]; return `<div class="dev-row"><div><b>${esc(p.name)}</b><span class="small muted">${esc(p.data)}</span>${on ? '' : `<input class="cid" data-cid="${k}" placeholder="Client ID ${esc(p.name.split(' ')[0])}" value="${esc((st.clients || {})[k] || '')}">`}</div>${on ? `<span><button class="mini" data-pull="${k}">Tarik</button><button class="mini danger" data-un="${k}">Putus</button></span>` : `<button class="btn primary sm" data-con="${k}">Sambungkan</button>`}</div>`; }).join('')}
      <p class="small muted">Redirect URI untuk didaftarkan di tiap merek: <code>${esc(location.origin + location.pathname)}</code></p>`;
    $('#w-url').onchange = (e) => saveSettings({ workerUrl: e.target.value.trim() });
    $$('[data-con]').forEach((b) => (b.onclick = async () => {
      const k = b.dataset.con; const cid = $(`[data-cid="${k}"]`).value.trim(); const w = $('#w-url').value.trim();
      if (!w || !cid) return toast('Isi alamat Worker dan Client ID dulu');
      if (!navigator.onLine) return toast('Butuh internet');
      await saveSettings({ workerUrl: w, clients: { ...settings().clients, [k]: cid } });
      await doSync(); DV.startOAuth(k, cid);
    }));
    $$('[data-pull]').forEach((b) => (b.onclick = async () => { const k = b.dataset.pull; b.disabled = true; try { const n = await DV.pullProvider(settings().workerUrl, k, settings().oauth[k], async (t) => saveSettings({ oauth: { ...settings().oauth, [k]: t } }), 30); toast(`${DV.PROVIDERS[k].name}: ${n} catatan`); } catch (e) { toast(e.message, 5000); } b.disabled = false; }));
    $$('[data-un]').forEach((b) => (b.onclick = async () => { const o = { ...settings().oauth }; delete o[b.dataset.un]; await saveSettings({ oauth: o }); renderDevBody(); }));
  }
  if (devTab === 'iphone') {
    host.innerHTML = `<p class="small muted">Apple Health tidak bisa dibaca langsung dari web. Ada dua cara:</p>
      <h3>1. Pintasan iPhone otomatis (disarankan)</h3><ol class="small"><li>Buat Pintasan "Kirim Kesehatan" sesuai langkah di README (bagian Pintasan iPhone).</li><li>Di app Pintasan → Otomatisasi → Waktu (mis. 21.00 tiap hari) → jalankan "Kirim Kesehatan", matikan "Tanya sebelum menjalankan".</li><li>Data masuk ke folder inbox/ di repo, lalu otomatis diambil, dienkripsi, dan dihapus dari inbox saat aplikasi ini sinkron.</li></ol>
      <p class="small muted">Lewat Apple Health juga ikut: Apple Watch, Xiaomi/Mi Fitness, Huawei Health, Garmin, Oura, Withings, timbangan dan tensimeter yang tersambung ke Health.</p>
      <h3>2. Impor file ekspor</h3><p class="small">App Kesehatan → foto profil → Ekspor Semua Data Kesehatan → simpan export.zip → impor di tab "Impor file".</p>`;
  }
  if (devTab === 'bt') {
    host.innerHTML = DV.BT_SUPPORTED ? `<p class="small muted">Untuk alat dengan standar Bluetooth kesehatan. Nyalakan alat dan mode pairing, lalu tekan Hubungkan. Hasil ukur tersimpan otomatis.</p>${Object.entries(DV.BT_DEVICES).map(([k, d]) => `<div class="dev-row"><b>${d.name}</b><button class="btn primary sm" data-bt="${k}">Hubungkan</button></div>`).join('')}<p class="small" id="bt-out" aria-live="polite"></p><p class="small muted">Alat dengan protokol tertutup (mis. sebagian timbangan Xiaomi/Huawei) tidak bisa. Pakai aplikasinya lalu ekspor CSV atau lewat Apple Health/Strava.</p>`
      : '<p class="muted">Browser ini tidak mendukung Bluetooth dari web. Pakai Chrome atau Edge di Android, Windows, atau Mac. iPhone tidak mendukung.</p>';
    $$('[data-bt]').forEach((b) => (b.onclick = async () => { try { const dev = await DV.connectBluetooth(b.dataset.bt, (r) => { $('#bt-out').textContent = `${DV.BT_DEVICES[b.dataset.bt].name}: ${r.text}${r.kind !== 'live' ? ' · tersimpan' : ''}`; }); $('#bt-out').textContent = 'Tersambung ke ' + (dev.name || 'alat') + '. Silakan mengukur…'; } catch (e) { $('#bt-out').textContent = 'Gagal: ' + e.message; } }));
  }
  if (devTab === 'file') {
    host.innerHTML = `<p class="small muted">File diproses di perangkat ini, tidak dikirim ke mana pun selain repo Anda (terenkripsi).</p>
      ${[['ah', 'Apple Health', 'export.zip atau export.xml', '.zip,.xml'], ['csv', 'Samsung Health, aplikasi timbangan, Google Takeout/Fitbit, Garmin, Huawei, Zepp/Mi Fitness', 'File CSV (kolom dicocokkan otomatis, bisa diubah)', '.csv,.txt'], ['act', 'File olahraga', 'FIT, GPX, TCX', '.fit,.gpx,.tcx'], ['xlsx', 'Lembar Ukuran Badan', 'File Excel .xlsx', '.xlsx']].map(([k, n, d, acc]) => `<div class="dev-row"><div><b>${n}</b><span class="small muted">${d}</span></div><label class="btn primary sm">Pilih file<input type="file" hidden data-imp="${k}" accept="${acc}" ${k === 'act' ? 'multiple' : ''}></label></div>`).join('')}
      <div id="imp-out" aria-live="polite"></div>`;
    $$('[data-imp]').forEach((inp) => (inp.onchange = () => handleImport(inp.dataset.imp, [...inp.files])));
  }
}

async function handleImport(kind, files) {
  const out = $('#imp-out') || $('#data-out');
  if (!files.length) return;
  try {
    if (kind === 'ah') {
      const since = prompt('Impor data sejak tanggal (YYYY-MM-DD). Kosongkan untuk semua. File besar bisa lama.', ST.isoDate(new Date(Date.now() - 365 * 864e5))) ?? null;
      if (since === null) return;
      out.innerHTML = '<p>Membaca Apple Health… <progress id="ah-p" max="100" value="0"></progress> <span id="ah-n"></span></p>';
      const r = await DV.importAppleHealth(files[0], (p, n) => { $('#ah-p').value = p; $('#ah-n').textContent = n.toLocaleString('id-ID') + ' catatan'; }, since);
      out.innerHTML = `<p class="okcard pad">Selesai: ${r.days} hari data dan ${r.workouts} sesi olahraga.</p>`;
    }
    if (kind === 'act') { let n = 0; for (const f of files) n += await DV.importActivityFile(f); out.innerHTML = `<p class="okcard pad">${n} sesi olahraga diimpor.</p>`; }
    if (kind === 'csv') {
      const parsed = DV.parseCSV(await files[0].text());
      const g = DV.guessMapping(parsed.head); const targets = DV.importTargets();
      out.innerHTML = `<h3>Cocokkan kolom · ${parsed.rows.length} baris</h3><div class="field"><label>Nama sumber</label><input id="c-src" value="${esc(files[0].name.replace(/\.\w+$/, '').slice(0, 20))}"></div>
        <div class="field"><label>Kolom tanggal</label><select id="c-date">${parsed.head.map((h, i) => `<option value="${i}" ${i === g.dateIdx ? 'selected' : ''}>${esc(h)} (mis. ${esc((parsed.rows[0] || [])[i] || '')})</option>`).join('')}</select></div>
        ${parsed.head.map((h, i) => `<div class="row-between map"><span class="small">${esc(h)} <span class="muted">${esc((parsed.rows[0] || [])[i] || '')}</span></span><select data-col="${i}"><option value="">Lewati</option>${targets.map(([t, k, l]) => `<option value="${t}.${k}" ${g.map[i] === t + '.' + k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`).join('')}
        <button class="btn primary" id="c-go">Impor</button>`;
      $('#c-go').onclick = async () => { const map = parsed.head.map((_, i) => $(`[data-col="${i}"]`).value); const n = await DV.importCSVRows(parsed, +$('#c-date').value, map, $('#c-src').value.trim() || 'csv'); out.innerHTML = `<p class="okcard pad">${n} catatan diimpor.</p>`; };
    }
    if (kind === 'xlsx') {
      out.innerHTML = '<p>Membaca Excel…</p>';
      const { cols, lr } = await DV.readSheetFile(files[0]);
      if (!cols.length && !lr) { out.innerHTML = '<p>Tidak ada angka yang terbaca.</p>'; return; }
      out.innerHTML = `<h3>Isi tanggal tiap pengukuran</h3><p class="small muted">Tanggal di lembar Anda kosong. Isi perkiraannya.</p>${cols.map((c, i) => `<div class="row-between map"><span>${c.label} · ${Object.keys(c.values).length} ukuran</span><input type="date" data-xd="${i}" value="${c.date || ''}"></div>`).join('')}${lr ? `<div class="row-between map"><span>Kiri-kanan · ${Object.keys(lr.values).length} angka</span><input type="date" id="xd-lr" value="${lr.date || ''}"></div>` : ''}<button class="btn primary" id="x-go">Impor</button>`;
      $('#x-go').onclick = async () => {
        cols.forEach((c, i) => { c.date = $(`[data-xd="${i}"]`).value; });
        if (lr) lr.date = $('#xd-lr').value;
        if (cols.some((c) => !c.date)) return toast('Isi semua tanggal');
        const n = await DV.saveSheetImport(cols, lr); out.innerHTML = `<p class="okcard pad">${n} catatan ukuran pita diimpor.</p>`;
      };
    }
  } catch (e) { out.innerHTML = `<p class="gate-err">${esc(e.message)}</p>`; }
}

async function changePin() {
  const ctl0 = { first: null, ok: false };
  pinPad(gate(), { title: 'Ganti PIN', sub: 'Masukkan PIN lama', extra: '<button class="link" id="c-cancel">Batal</button>', onDone: async (p, c) => {
    if (!ctl0.ok) { try { await store.unlockWithPin(S.keyring, p); ctl0.ok = true; c.reset(); c.sub('PIN baru'); } catch (e) { c.reset('PIN lama salah'); } return; }
    if (!ctl0.first) { ctl0.first = p; c.reset(); c.sub('Ulangi PIN baru'); return; }
    if (p !== ctl0.first) { ctl0.first = null; c.sub('PIN baru'); return c.reset('Tidak sama'); }
    const nk = await store.rewrapPin(S.keyring, S.key, p); S.keyring = nk; await kvSet('keyring', nk); await kvSet('keyringDirty', true);
    $('#gate').hidden = true; $('#app').hidden = false; document.onkeydown = null; toast('PIN diganti. Perangkat lain memakai PIN baru setelah sinkron.'); doSync();
  } });
  $('#c-cancel').onclick = () => { $('#gate').hidden = true; $('#app').hidden = false; document.onkeydown = null; };
}

let repKind = 'dokter', repMonths = 3;
function renderLaporan() {
  const secs = SECTIONS[repKind];
  view().innerHTML = `<header class="page-head"><a href="#/saya" class="back">‹ Kembali</a><h1>Laporan PDF</h1><p class="muted">Ringkasan rapi untuk dibawa saat konsultasi.</p></header>
    <div class="who">${[['dokter', 'Dokter', 'Status organ, MCU, tensi, gula, obat, riwayat'], ['pelatih', 'Pelatih olahraga', 'Komposisi, ukuran pita, kebugaran, cedera']].map(([k, l, d]) => `<button class="whob ${repKind === k ? 'on' : ''}" data-k="${k}" aria-pressed="${repKind === k}"><b>${l}</b><span class="small">${d}</span></button>`).join('')}</div>
    <section class="card"><h2>Periode data</h2><div class="pills">${[[1, '1 bln'], [3, '3 bln'], [6, '6 bln'], [12, '1 thn']].map(([m, l]) => `<button class="pill ${repMonths === m ? 'on' : ''}" data-m="${m}">${l}</button>`).join('')}</div></section>
    <section class="card"><h2>Isi laporan</h2>${secs.map(([k, n, d, on]) => `<label class="check-line"><input type="checkbox" data-s="${k}" ${on ? 'checked' : ''}><span><b>${n}</b><br><span class="small muted">${d}</span></span></label>`).join('')}</section>
    <section class="card"><label for="r-note"><h2>${repKind === 'dokter' ? 'Pertanyaan untuk dokter' : 'Catatan untuk pelatih'}</h2></label><textarea id="r-note" rows="3" placeholder="${repKind === 'dokter' ? 'Misalnya: perlu obat kolesterol atau cukup diet dulu?' : 'Misalnya: target turun lemak perut, lutut kanan kadang nyeri saat squat'}"></textarea></section>
    <p class="note">Laporan diberi keterangan sumber patokan dan catatan "skrining, bukan diagnosis". Di jendela cetak, pilih <b>Simpan sebagai PDF</b>.</p>
    <div class="savebar sticky"><button class="btn primary" id="r-go">${icon('down', 18)} Buat PDF</button></div>`;
  $$('[data-k]').forEach((b) => (b.onclick = () => { repKind = b.dataset.k; renderLaporan(); }));
  $$('[data-m]').forEach((b) => (b.onclick = () => { repMonths = +b.dataset.m; renderLaporan(); }));
  $('#r-go').onclick = () => printReport({ kind: repKind, months: repMonths, on: Object.fromEntries($$('[data-s]').map((c) => [c.dataset.s, c.checked])), note: $('#r-note').value.trim() });
}

function renderData() {
  view().innerHTML = `<header class="page-head"><a href="#/saya" class="back">‹ Kembali</a><h1>Impor, ekspor & cadangan</h1></header>
    <section class="card"><h2>Impor</h2><div class="dev-row"><div><b>Lembar Ukuran Badan (.xlsx)</b><span class="small muted">Sheet Ukuran Badan dan Kiri-Kanan</span></div><label class="btn primary sm">Pilih<input type="file" hidden accept=".xlsx" data-imp="xlsx"></label></div>
      <div class="dev-row"><div><b>CSV dari aplikasi lain</b><span class="small muted">Kolom bisa dicocokkan</span></div><label class="btn primary sm">Pilih<input type="file" hidden accept=".csv,.txt" data-imp="csv"></label></div>
      <p class="small muted">Apple Health, FIT/GPX/TCX ada di Perangkat & sinkron → Impor file.</p><div id="data-out" aria-live="polite"></div></section>
    <section class="card"><h2>Ekspor</h2><button class="btn light" id="x-xlsx">Ekspor ke Excel (.xlsx)</button><button class="btn light" id="x-csv">Ekspor ukuran pita (.csv)</button><p class="small muted">File ekspor TIDAK terenkripsi. Simpan dengan hati-hati.</p></section>
    <section class="card"><h2>Cadangan</h2><button class="btn light" id="b-save">Unduh cadangan terenkripsi (.json)</button><label class="btn light">Pulihkan dari cadangan<input type="file" hidden accept=".json" id="b-load"></label><p class="small muted">Cadangan terenkripsi hanya bisa dibuka dengan PIN atau kode pemulihan yang berlaku saat cadangan dibuat. Repo GitHub sendiri sudah menyimpan riwayat versi.</p></section>`;
  $$('[data-imp]').forEach((inp) => (inp.onchange = () => handleImport(inp.dataset.imp, [...inp.files])));
  $('#x-xlsx').onclick = async () => {
    const sheet = (type, fields) => listRecs(type).map((r) => ({ Tanggal: r.date, ...Object.fromEntries(fields.filter((f) => r.data[f.k] !== undefined).map((f) => [f.label + (f.unit ? ` (${f.unit})` : ''), r.data[f.k]])) }));
    const mcu = listRecs('mcu').flatMap((r) => Object.entries(r.data.items || {}).map(([k, it]) => { const i = SC.MCU_ITEMS.find((x) => x.k === k) || {}; return { Tanggal: r.date, Kelompok: i.group, Pemeriksaan: i.label || k, Hasil: it.v, Satuan: i.unit, 'Rujukan bawah': it.lo, 'Rujukan atas': it.hi }; }));
    const lr = SC.LR_PARTS.flatMap(([k, n]) => [{ k: `lr_${k}_L`, label: n + ' kiri', unit: 'cm' }, { k: `lr_${k}_R`, label: n + ' kanan', unit: 'cm' }]);
    try { await DV.exportExcel({ Harian: sheet('daily', flat(SC.DAILY)), Timbangan: sheet('scale', flat(SC.SCALE)), 'Ukuran pita': sheet('tape', [...SC.TAPE_FIELDS, ...lr]), 'Cek kesehatan': sheet('health', flat(SC.HEALTH)), MCU: mcu, Kebugaran: sheet('fitness', flat(SC.FITNESS)), 'Sakit-cedera': sheet('sick', flat(SC.SICK)), Perangkat: sheet('dev', SC.DEVICE_FIELDS) }); } catch (e) { toast(e.message, 5000); }
  };
  $('#x-csv').onclick = () => {
    const recs = listRecs('tape').slice().reverse();
    const rows = [['No', 'Kelompok', 'Bagian', 'Satuan', ...recs.map((r) => r.date)], ...SC.TAPE_FIELDS.map((f, i) => [i + 1, f.group, f.label, f.unit, ...recs.map((r) => (r.data[f.k] ?? ''))])];
    download(`ukuran-pita-${today()}.csv`, '﻿' + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n'), 'text/csv');
  };
  $('#b-save').onclick = async () => { const env = await store.encrypt(S.key, [...S.recs.values()]); download(`cadangan-catatan-tubuhku-${today()}.json`, JSON.stringify({ app: 'catatan-tubuhku', v: 1, keyring: S.keyring, ...env }), 'application/json'); };
  $('#b-load').onchange = async (e) => {
    try {
      const j = JSON.parse(await e.target.files[0].text());
      let key = S.key;
      try { await store.decrypt(key, j); } catch (er) { const pin = prompt('Cadangan memakai kunci lain. Masukkan PIN saat cadangan dibuat:'); if (!pin) return; key = await store.unlockWithPin(j.keyring, pin); }
      const recs = await store.decrypt(key, j); let n = 0;
      for (const r of recs) { const l = S.recs.get(r.id); if (!l || r.updatedAt > l.updatedAt) { await putRec({ ...r }, {}); n++; } }
      toast(n + ' catatan dipulihkan');
    } catch (er) { toast('Gagal memulihkan: ' + er.message, 5000); }
  };
}
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

boot().catch((e) => { document.body.innerHTML = `<p style="padding:24px;font-family:sans-serif">Gagal memulai: ${esc(e.message)}. Pastikan browser mendukung IndexedDB dan WebCrypto (buka lewat https).</p>`; });
