// Laporan PDF: dibuat sebagai halaman cetak A4, lalu "Simpan sebagai PDF" dari dialog cetak. Bekerja offline.
import { listRecs, getRec } from './store.js';
import { systems, combinedStatus, profile, age, LBL, fmt, valueOf, avgDays, weeklyActive, lrDiff, isoDate } from './standards.js';
import { MCU_ITEMS, TAPE_FIELDS, LR_PARTS, FITNESS } from './schema.js';
import { sparkline } from './charts.js';
import { fetchPhoto } from './sync.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dl = (d) => (d ? new Date(d + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '–');

export const SECTIONS = {
  dokter: [
    ['profil', 'Profil dan profil medis', 'Usia, golongan darah, alergi, riwayat penyakit', true],
    ['status', 'Status seluruh tubuh', '14 sistem dengan label dan patokannya', true],
    ['mcu', 'Hasil MCU terbaru', 'Lab, rujukan lab, hasil yang ditandai H/L', true],
    ['tren', 'Tren tensi, gula, lemak darah', 'Semua pengukuran di periode ini', true],
    ['komposisi', 'Komposisi tubuh dan IMT', 'Berat, IMT, lemak, pinggang', true],
    ['obat', 'Obat dan suplemen', 'Dosis, jadwal, kepatuhan minum', true],
    ['sakit', 'Sakit dan cedera', 'Keluhan dan periode sakit', true],
    ['kebiasaan', 'Kebiasaan harian', 'Rata-rata tidur, aktivitas, rokok, alkohol', false],
  ],
  pelatih: [
    ['profilSingkat', 'Profil singkat', 'Usia, jenis kelamin, tinggi, tingkat aktivitas', true],
    ['komposisi', 'Komposisi tubuh dan IMT', 'Berat, lemak, otot, air, visceral, BMR', true],
    ['pita', 'Ukuran pita', 'Semua ukuran yang diisi, dengan perubahannya', true],
    ['lr', 'Kiri-kanan', 'Selisih lingkar lengan dan kaki', true],
    ['fitness', 'Tes kebugaran', 'Push-up, plank, kelenturan, lari, genggam', true],
    ['cedera', 'Cedera dan keluhan', 'Bagian tubuh dan status pemulihan', true],
    ['aktivitas', 'Aktivitas dan tidur', 'Menit olahraga, langkah, rata-rata tidur', true],
    ['foto', 'Foto progres', 'Awal vs terbaru', false],
    ['statusPenting', 'Status kesehatan penting', 'Hanya yang relevan untuk latihan: tensi, jantung, gula', true],
  ],
};

function series(type, k, since) { return listRecs(type).filter((r) => r.date >= since && valueOf(r, k) !== null).map((r) => ({ date: r.date, v: +valueOf(r, k) })).reverse(); }
function multi(sources, since) { const m = new Map(); for (const [t, k] of sources) for (const p of series(t, k, since)) m.set(p.date, p.v); return [...m.entries()].sort().map(([date, v]) => ({ date, v })); }
const badge = (l) => `<span class="pb ${l}">${LBL[l]}</span>`;

export async function buildReport({ kind, months, on, note }) {
  const p = profile(); const a = age(p);
  const since = isoDate(new Date(Date.now() - months * 30.4 * 864e5));
  const now = isoDate(new Date());
  const sys = systems(); const comb = combinedStatus();
  const parts = [];
  const sec = (title, html) => parts.push(`<section class="p-sec"><h2>${esc(title)}</h2>${html}</section>`);

  parts.push(`<header class="p-head"><div><h1>${kind === 'dokter' ? 'Ringkasan kesehatan untuk dokter' : 'Ringkasan tubuh untuk pelatih olahraga'}</h1>
    <p>${esc(p.nama || '[Nama]')} · ${p.jk || '–'} · ${a ?? '–'} tahun · tinggi ${fmt(p.tinggi)} cm</p></div>
    <div class="p-meta">Periode ${dl(since)} – ${dl(now)}<br>Dibuat ${dl(now)} · Catatan Tubuhku</div></header>`);

  if (on.profil) sec('Profil medis', `<table class="p-kv">${[['Golongan darah', p.golDarah], ['Alergi', p.alergi], ['Riwayat penyakit/operasi', p.riwayat], ['Riwayat keluarga', p.keluarga], ['Obat rutin', p.obatRutin], ['Vaksinasi', p.vaksin], ['Status merokok', p.rokokStatus], ['Dokter/faskes', p.dokter], ['Kontak darurat', p.kontak]].map(([k, v]) => `<tr><th>${k}</th><td>${esc(v || '–')}</td></tr>`).join('')}</table>`);
  if (on.profilSingkat) sec('Profil', `<table class="p-kv"><tr><th>Usia</th><td>${a ?? '–'} tahun</td></tr><tr><th>Jenis kelamin</th><td>${esc(p.jk || '–')}</td></tr><tr><th>Tinggi</th><td>${fmt(p.tinggi)} cm</td></tr><tr><th>Aktivitas</th><td>${esc(p.aktivitas || '–')}</td></tr><tr><th>Riwayat penting</th><td>${esc(p.riwayat || '–')}</td></tr></table>`);

  if (on.status) {
    const grid = sys.map((s) => `<div class="p-sys"><span>${esc(s.name)}</span>${badge(s.label)}</div>`).join('');
    const bad = sys.flatMap((s) => s.rows.filter((r) => r.label === 'dokter' || r.label === 'perhatian').map((r) => ({ ...r, sys: s.name })));
    sec('Status seluruh tubuh', `<p class="p-comb"><b>Status tubuh gabungan: ${esc(comb.title)}</b> ${badge(comb.label)}<br>${esc(comb.text)}</p><div class="p-grid">${grid}</div>
      ${bad.length ? `<h3>Hasil yang perlu dibahas</h3><table class="p-tab"><tr><th>Sistem</th><th>Pemeriksaan</th><th>Nilai</th><th>Status</th><th>Patokan</th><th>Tanggal</th></tr>${bad.map((r) => `<tr><td>${esc(r.sys)}</td><td>${esc(r.name)}</td><td class="mono">${esc(r.value)}</td><td>${badge(r.label)} ${esc(r.text)}</td><td>${esc(r.ref)}<br><small>${esc(r.src)}</small></td><td>${dl(r.date)}</td></tr>`).join('')}</table>` : '<p>Tidak ada hasil yang ditandai.</p>'}`);
  }
  if (on.statusPenting) {
    const keep = ['Jantung dan pembuluh darah', 'Gula darah', 'Paru dan pernapasan', 'Otot, tulang, kebugaran'];
    sec('Status kesehatan penting untuk latihan', sys.filter((s) => keep.includes(s.name)).map((s) => `<h3>${esc(s.name)} ${badge(s.label)}</h3><table class="p-tab">${s.rows.filter((r) => r.label !== 'kosong').map((r) => `<tr><td>${esc(r.name)}</td><td class="mono">${esc(r.value)}</td><td>${badge(r.label)} ${esc(r.text)}</td></tr>`).join('') || '<tr><td>Belum ada data</td></tr>'}</table>`).join(''));
  }
  if (on.mcu) {
    const m = listRecs('mcu')[0];
    if (!m) sec('Hasil MCU terbaru', '<p>Belum ada data MCU.</p>');
    else {
      const items = m.data.items || {};
      const rows = MCU_ITEMS.filter((i) => items[i.k] && items[i.k].v !== '' && items[i.k].v !== undefined).map((i) => {
        const it = items[i.k]; const lo = it.lo ?? i.lo, hi = it.hi ?? i.hi; const v = +it.v;
        const flag = i.type === 'lab' && !isNaN(v) ? (hi != null && hi !== '' && v > hi ? 'H' : lo != null && lo !== '' && v < lo ? 'L' : '') : '';
        return `<tr class="${flag ? 'flag' : ''}"><td>${esc(i.group)}</td><td>${esc(i.label)}</td><td class="mono">${esc(it.v)} ${esc(i.unit || '')}</td><td class="mono">${i.type === 'lab' && lo != null ? `${lo}–${hi}` : ''}</td><td><b>${flag}</b></td></tr>`;
      }).join('');
      const custom = (m.data.custom || []).map((c) => `<tr><td>${esc(c.group || 'Lain')}</td><td>${esc(c.name)}</td><td class="mono">${esc(c.v)} ${esc(c.unit)}</td><td class="mono">${esc(c.lo)}–${esc(c.hi)}</td><td></td></tr>`).join('');
      sec(`Hasil MCU ${dl(m.date)} · ${esc(m.data.tempat || '')}`, `${m.data.items && m.data.items.kesimpulan ? `<p><b>Kesimpulan dokter MCU:</b> ${esc(m.data.items.kesimpulan.v)}. ${esc((m.data.items.saran || {}).v || '')}</p>` : ''}<table class="p-tab"><tr><th>Kelompok</th><th>Pemeriksaan</th><th>Hasil</th><th>Rujukan lab</th><th></th></tr>${rows}${custom}</table>`);
    }
  }
  if (on.tren) {
    const tr = (name, src, unit) => { const s = multi(src, since); return `<div class="p-trend"><b>${name}</b><span>${s.length ? `${fmt(s[0].v)} → ${fmt(s[s.length - 1].v)} ${unit} · ${s.length} kali` : 'Tidak ada data'}</span>${sparkline(s)}</div>`; };
    const bps = [...listRecs('health'), ...listRecs('mcu')].filter((r) => r.date >= since && valueOf(r, 'sbp')).sort((x, y) => (x.date < y.date ? -1 : 1));
    sec('Tren di periode ini', `<div class="p-trends">${tr('Sistolik', [['health', 'sbp'], ['mcu', 'sbp']], 'mmHg')}${tr('Diastolik', [['health', 'dbp'], ['mcu', 'dbp']], 'mmHg')}${tr('Gula darah puasa', [['health', 'gdp'], ['mcu', 'gdp']], 'mg/dL')}${tr('HbA1c', [['health', 'hba1c'], ['mcu', 'hba1c']], '%')}${tr('LDL', [['health', 'ldl'], ['mcu', 'ldl']], 'mg/dL')}${tr('Trigliserida', [['health', 'tg'], ['mcu', 'tg']], 'mg/dL')}</div>
      ${bps.length ? `<h3>Catatan tensi</h3><table class="p-tab"><tr><th>Tanggal</th><th>Tensi</th><th>Nadi</th></tr>${bps.slice(-20).map((r) => `<tr><td>${dl(r.date)}</td><td class="mono">${valueOf(r, 'sbp')}/${valueOf(r, 'dbp')}</td><td class="mono">${valueOf(r, 'nadi') ?? '–'}</td></tr>`).join('')}</table>` : ''}`);
  }
  if (on.komposisi) {
    const c = comb.c || {};
    const s = multi([['scale', 'berat'], ['daily', 'berat'], ['tape', 't1']], since);
    const sc = listRecs('scale')[0];
    sec('Komposisi tubuh', `<table class="p-kv"><tr><th>Berat terbaru</th><td>${c.b ? fmt(c.b.v) + ' kg (' + dl(c.b.date) + ')' : '–'}</td></tr><tr><th>IMT</th><td>${c.imt ? fmt(c.imt) + ' kg/m² · ' + esc(comb.cat ? comb.cat.t : '') : '–'} <small>(Asia-Pasifik, PNPK 2025)</small></td></tr>
      <tr><th>Lingkar pinggang</th><td>${c.w ? fmt(c.w.v) + ' cm' : '–'}</td></tr><tr><th>Rasio pinggang-tinggi</th><td>${c.whtr ? fmt(c.whtr, 2) : '–'}</td></tr><tr><th>Lemak tubuh</th><td>${c.fat ? fmt(c.fat.v) + ' % (timbangan)' : '–'}${c.navy ? ' · ' + fmt(c.navy) + ' % (rumus pita)' : ''}</td></tr>
      ${sc ? ['massaOtot:Massa otot:kg', 'ototRangka:Otot rangka:%', 'visceral:Lemak visceral:', 'air:Air tubuh:%', 'tulang:Massa tulang:kg', 'bmr:BMR:kkal', 'usiaTubuh:Usia tubuh:th'].map((x) => { const [k, l, u] = x.split(':'); return sc.data[k] !== undefined && sc.data[k] !== '' ? `<tr><th>${l}</th><td>${fmt(sc.data[k])} ${u}</td></tr>` : ''; }).join('') : ''}
      <tr><th>Tren berat</th><td>${s.length > 1 ? `${fmt(s[0].v)} → ${fmt(s[s.length - 1].v)} kg ${sparkline(s, 180, 36)}` : '–'}</td></tr></table>`);
  }
  if (on.pita) {
    const tapes = listRecs('tape').filter((r) => r.date >= since || r === listRecs('tape')[0]);
    if (!tapes.length) sec('Ukuran pita', '<p>Belum ada data.</p>');
    else {
      const last = tapes[0], first = tapes[tapes.length - 1];
      const rows = TAPE_FIELDS.filter((f) => last.data[f.k] !== undefined && last.data[f.k] !== '').map((f) => { const d = first !== last && first.data[f.k] !== undefined && first.data[f.k] !== '' ? +last.data[f.k] - +first.data[f.k] : null; return `<tr><td>${esc(f.group)}</td><td>${esc(f.label)}</td><td class="mono">${fmt(last.data[f.k])} ${f.unit}</td><td class="mono">${d === null ? '' : (d > 0 ? '+' : '') + fmt(d)}</td></tr>`; }).join('');
      sec(`Ukuran pita ${dl(last.date)}`, `<table class="p-tab"><tr><th>Kelompok</th><th>Bagian</th><th>Ukuran</th><th>Perubahan sejak ${dl(first.date)}</th></tr>${rows}</table>`);
    }
  }
  if (on.lr) {
    const t = listRecs('tape').find((r) => LR_PARTS.some(([k]) => r.data['lr_' + k + '_L'] !== undefined && r.data['lr_' + k + '_L'] !== ''));
    const lr = lrDiff();
    sec('Kiri-kanan', t ? `<table class="p-tab"><tr><th>Bagian</th><th>Kiri</th><th>Kanan</th><th>Selisih</th></tr>${LR_PARTS.filter(([k]) => t.data['lr_' + k + '_L'] !== undefined && t.data['lr_' + k + '_L'] !== '').map(([k, n]) => { const l = +t.data['lr_' + k + '_L'], r = +t.data['lr_' + k + '_R']; return `<tr><td>${n}</td><td class="mono">${fmt(l)}</td><td class="mono">${fmt(r)}</td><td class="mono">${fmt(Math.abs(l - r))} ${l > r ? '(kiri)' : l < r ? '(kanan)' : ''}</td></tr>`; }).join('')}</table>${lr ? `<p>Selisih terbesar: ${esc(lr.name)} ${fmt(lr.diff)} cm (${fmt(lr.pct)}%).</p>` : ''}` : '<p>Belum ada data.</p>');
  }
  if (on.fitness) {
    const fs = listRecs('fitness').filter((r) => r.date >= since);
    const fields = FITNESS.flatMap((g) => g.fields).filter((f) => f.type === 'number' && fs.some((r) => r.data[f.k] !== undefined && r.data[f.k] !== ''));
    sec('Tes kebugaran', fs.length ? `<table class="p-tab"><tr><th>Tes</th>${fs.slice(0, 5).reverse().map((r) => `<th>${dl(r.date)}</th>`).join('')}</tr>${fields.map((f) => `<tr><td>${esc(f.label)} (${f.unit})</td>${fs.slice(0, 5).reverse().map((r) => `<td class="mono">${r.data[f.k] !== undefined && r.data[f.k] !== '' ? fmt(r.data[f.k]) : ''}</td>`).join('')}</tr>`).join('')}</table>` : '<p>Belum ada tes di periode ini.</p>');
  }
  if (on.obat) {
    const meds = listRecs('med');
    const logs = listRecs('medlog').filter((r) => r.date >= isoDate(new Date(Date.now() - 30 * 864e5)));
    sec('Obat dan suplemen', meds.length ? `<table class="p-tab"><tr><th>Nama</th><th>Jenis</th><th>Dosis</th><th>Jadwal</th><th>Mulai</th><th>Kepatuhan 30 hari</th></tr>${meds.map((m) => { const taken = logs.filter((l) => l.data[m.id]).length; const sched = (m.data.jadwal || []).length || 1; return `<tr><td>${esc(m.data.nama)}${m.data.aktif === false ? ' (berhenti)' : ''}</td><td>${esc(m.data.jenis)}</td><td>${esc(m.data.dosis)}</td><td>${esc((m.data.jadwal || []).join(', '))}</td><td>${dl(m.data.mulai)}</td><td class="mono">${Math.round((taken / 30) * 100 / Math.min(1, sched))}%</td></tr>`; }).join('')}</table>` : '<p>Tidak ada.</p>');
  }
  if (on.sakit || on.cedera) {
    const ss = listRecs('sick').filter((r) => r.date >= since || r.data.status !== 'Sembuh').filter((r) => on.sakit || r.data.jenis === 'Cedera');
    sec(on.sakit ? 'Sakit dan cedera' : 'Cedera dan keluhan', ss.length ? `<table class="p-tab"><tr><th>Mulai</th><th>Jenis</th><th>Keluhan</th><th>Bagian</th><th>Nyeri</th><th>Status</th></tr>${ss.map((r) => `<tr><td>${dl(r.date)}${r.data.selesai ? ' – ' + dl(r.data.selesai) : ''}</td><td>${esc(r.data.jenis)}</td><td>${esc(r.data.nama)}<br><small>${esc(r.data.gejala || '')}</small></td><td>${esc(r.data.bagian || '')}</td><td>${esc(r.data.tingkat ?? '')}/10</td><td>${esc(r.data.status || '')}</td></tr>`).join('')}</table>` : '<p>Tidak ada catatan.</p>');
  }
  if (on.kebiasaan || on.aktivitas) {
    const g = (k, n) => avgDays(k, n);
    const w = weeklyActive();
    const t = g('tidur', 30), l = g('langkah', 30), m = g('menitAktif', 30), r = g('rokok', 30), al = g('alkohol', 30), air = g('air', 30);
    const wos = listRecs('workout').filter((x) => x.date >= since);
    sec(on.aktivitas ? 'Aktivitas dan tidur' : 'Kebiasaan harian (rata-rata 30 hari)', `<table class="p-kv"><tr><th>Tidur</th><td>${t ? fmt(t.v) + ' jam/malam' : '–'}</td></tr><tr><th>Langkah</th><td>${l ? fmt(l.v, 0) + '/hari' : '–'}</td></tr><tr><th>Olahraga 7 hari terakhir</th><td>${w ? w.min + ' menit · latihan otot ' + w.otot + ' hari' : '–'}</td></tr>
      ${on.kebiasaan ? `<tr><th>Air minum</th><td>${air ? fmt(air.v) + ' gelas/hari' : '–'}</td></tr><tr><th>Rokok</th><td>${r ? fmt(r.v) + ' batang/hari' : '–'}</td></tr><tr><th>Alkohol</th><td>${al ? fmt(al.v) + ' unit/hari' : '–'}</td></tr>` : ''}
      ${wos.length ? `<tr><th>Sesi olahraga tercatat</th><td>${wos.length} sesi · ${wos.reduce((s, x) => s + (+x.data.durMin || 0), 0)} menit total</td></tr>` : ''}</table>`);
  }
  if (on.foto) {
    const ph = listRecs('photo');
    if (ph.length >= 1) {
      const last = ph[0], first = ph.filter((x) => x.data.pose === last.data.pose).pop();
      const [a1, b1] = await Promise.all([fetchPhoto(first.data.blobId), fetchPhoto(last.data.blobId)]);
      sec('Foto progres (' + esc(last.data.pose || '') + ')', `<div class="p-photos"><figure>${a1 ? `<img src="${a1}">` : ''}<figcaption>${dl(first.date)}</figcaption></figure><figure>${b1 ? `<img src="${b1}">` : ''}<figcaption>${dl(last.date)}</figcaption></figure></div>`);
    }
  }
  if (note) sec(kind === 'dokter' ? 'Pertanyaan untuk dokter' : 'Catatan untuk pelatih', `<p class="p-note">${esc(note).replace(/\n/g, '<br>')}</p>`);
  parts.push(`<footer class="p-foot">Dibuat dari catatan pribadi. Status adalah skrining berdasarkan patokan yang disebutkan, bukan diagnosis. Keputusan medis tetap oleh tenaga kesehatan. Angka bertanda [cek ulang] belum diverifikasi ulang ke sumber primer.</footer>`);
  return parts.join('');
}

export async function printReport(opts) {
  const host = document.getElementById('print');
  host.innerHTML = await buildReport(opts);
  await Promise.all([...host.querySelectorAll('img')].map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; }))));
  const p = profile();
  const old = document.title;
  document.title = `Laporan ${opts.kind} ${p.nama || ''} ${isoDate(new Date())}`.trim();
  window.print();
  setTimeout(() => { document.title = old; }, 1000);
}
