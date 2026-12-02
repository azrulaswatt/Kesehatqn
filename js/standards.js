// Patokan kesehatan dan perhitungan status. Ini skrining, bukan diagnosis.
// Sumber utama: PNPK Obesitas Dewasa (KMK HK.01.07/MENKES/509/2025), Lancet Diabetes & Endocrinology Commission 2025,
// AWGS 2019, NICE NG246 (rasio pinggang-tinggi), WHO 2008 (rasio pinggang-pinggul), Konsensus PERHI 2021,
// PNPK Diabetes (KMK 603/2020) / PERKENI, NCEP ATP III (lemak darah), KDIGO 2024 (ginjal), WHO 2024 (anemia),
// GOLD 2024 (paru), WHO World Report on Hearing 2021, WHO 2020 aktivitas fisik, AASM/NSF (tidur).
// Ditandai [cek ulang]: angka yang belum diverifikasi ulang ke sumber primer.
import { S, getRec, listRecs } from './store.js';
import { MCU_ITEMS, LR_PARTS } from './schema.js';

export const LBL = { baik: 'Baik', perhatian: 'Perlu perhatian', dokter: 'Perlu ke dokter', kosong: 'Belum ada data', info: 'Catatan' };
const RANK = { kosong: 0, info: 0, baik: 1, perhatian: 2, dokter: 3 };
export const worst = (arr) => arr.reduce((w, x) => (RANK[x] > RANK[w] ? x : w), 'kosong');

const num = (v) => (v === '' || v === null || v === undefined || isNaN(+v) ? null : +v);
export const fmt = (v, d = 1) => (v === null || v === undefined ? '–' : (+v).toLocaleString('id-ID', { maximumFractionDigits: d, minimumFractionDigits: 0 }));

// ---------- akses data ----------
export const profile = () => (getRec('profile') || {}).data || {};
export const settings = () => (getRec('settings') || {}).data || {};
export function age(p = profile(), at = new Date()) {
  if (!p.lahir) return null;
  const b = new Date(p.lahir);
  let a = at.getFullYear() - b.getFullYear();
  if (at.getMonth() < b.getMonth() || (at.getMonth() === b.getMonth() && at.getDate() < b.getDate())) a--;
  return a;
}
export const isMale = (p = profile()) => p.jk !== 'Wanita';

// nilai dari satu catatan: daily/scale/health/fitness/tape/dev langsung, mcu di data.items
export function valueOf(rec, k) {
  if (!rec) return null;
  if (rec.type === 'mcu') { const it = rec.data.items && rec.data.items[k]; return it ? (it.v === '' ? null : it.v) : null; }
  const v = rec.data[k];
  return v === '' || v === undefined ? null : v;
}
// nilai terbaru dari beberapa sumber [[type, key], ...]
export function latest(sources, { before } = {}) {
  let best = null;
  for (const [type, k] of sources) {
    for (const r of listRecs(type)) {
      if (before && r.date > before) continue;
      const v = valueOf(r, k);
      if (v === null || v === undefined || v === '') continue;
      if (!best || r.date > best.date) best = { v, date: r.date, type, rec: r };
      break; // listRecs sudah urut terbaru
    }
  }
  return best;
}
export const SRC = {
  berat: [['scale', 'berat'], ['daily', 'berat'], ['tape', 't1'], ['dev', 'berat'], ['mcu', 'bb']],
  tinggi: [['tape', 't47'], ['mcu', 'tb']],
  pinggang: [['tape', 't9'], ['tape', 't7'], ['mcu', 'lp']],
  pinggul: [['tape', 't11']], leher: [['tape', 't3']],
  lemak: [['scale', 'lemak'], ['tape', 't73'], ['dev', 'lemak']],
  sbp: [['health', 'sbp'], ['mcu', 'sbp'], ['dev', 'sbp']], dbp: [['health', 'dbp'], ['mcu', 'dbp'], ['dev', 'dbp']],
  nadi: [['dev', 'nadiIstirahat'], ['health', 'nadi'], ['mcu', 'nadi']],
  spo2: [['health', 'spo2'], ['mcu', 'spo2'], ['dev', 'spo2']],
};
const L = (k, extra = []) => latest([['health', k], ['mcu', k], ...extra]);
export function height() { const t = latest(SRC.tinggi); if (t) return { v: +t.v, date: t.date }; const p = profile(); return p.tinggi ? { v: +p.tinggi, date: null } : null; }

// ---------- rumus ----------
export const calcIMT = (kg, cm) => (kg && cm ? kg / Math.pow(cm / 100, 2) : null);
// US Navy (Hodgdon & Beckett 1984), satuan cm
export function calcNavy(male, h, neck, waist, hip) {
  if (!h || !neck || !waist) return null;
  if (male) { if (waist - neck <= 0) return null; return 495 / (1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15456 * Math.log10(h)) - 450; }
  if (!hip || waist + hip - neck <= 0) return null;
  return 495 / (1.29579 - 0.35004 * Math.log10(waist + hip - neck) + 0.221 * Math.log10(h)) - 450;
}
// CKD-EPI 2021 tanpa ras
export function calcEGFR(scr, a, male) {
  if (!scr || !a) return null;
  const k = male ? 0.9 : 0.7, al = male ? -0.302 : -0.241;
  return 142 * Math.pow(Math.min(scr / k, 1), al) * Math.pow(Math.max(scr / k, 1), -1.2) * Math.pow(0.9938, a) * (male ? 1 : 1.012);
}
export const calcBMR = (kg, cm, a, male) => (kg && cm && a ? 10 * kg + 6.25 * cm - 5 * a + (male ? 5 : -161) : null); // Mifflin-St Jeor

// Nilai hitungan untuk grafik pada tanggal tertentu (memakai data terbaru sampai tanggal itu)
export function calcAt(k, date) {
  const p = profile(); const m = isMale(p);
  const h = (latest(SRC.tinggi, { before: date }) || {}).v || p.tinggi;
  const w = (latest(SRC.pinggang, { before: date }) || {}).v;
  if (k === 'imt') { const b = latest(SRC.berat, { before: date }); return b ? calcIMT(+b.v, +h) : null; }
  if (k === 'whtr') return w && h ? w / h : null;
  if (k === 'whr') { const hip = (latest(SRC.pinggul, { before: date }) || {}).v; return w && hip ? w / hip : null; }
  if (k === 'navy') return calcNavy(m, +h, +(latest(SRC.leher, { before: date }) || {}).v, +(latest([['tape', 't9'], ['tape', 't7']], { before: date }) || {}).v, +(latest(SRC.pinggul, { before: date }) || {}).v);
  return null;
}

// ---------- klasifikasi ----------
export function imtCat(v) {
  if (v === null) return null;
  if (v < 17) return { t: 'Kurus berat', l: 'dokter' };
  if (v < 18.5) return { t: 'Kurus', l: 'perhatian' };
  if (v < 23) return { t: 'Normal', l: 'baik' };
  if (v < 25) return { t: 'Berat badan lebih', l: 'perhatian' };
  if (v < 30) return { t: 'Obesitas I', l: 'perhatian' };
  return { t: 'Obesitas II', l: 'dokter' };
}
export function bpCat(s, d) {
  if (s === null || d === null) return null;
  const g = (x, y) => s >= x || d >= y;
  if (g(180, 110)) return { t: 'Hipertensi derajat 3', l: 'dokter' };
  if (g(160, 100)) return { t: 'Hipertensi derajat 2', l: 'dokter' };
  if (g(140, 90)) return { t: 'Hipertensi derajat 1', l: 'dokter' };
  if (g(130, 85)) return { t: 'Normal tinggi', l: 'perhatian' };
  if (g(120, 80)) return { t: 'Normal', l: 'baik' };
  if (s < 90 || d < 60) return { t: 'Rendah', l: 'perhatian' };
  return { t: 'Optimal', l: 'baik' };
}
const band = (v, cuts) => { for (const [max, t, l] of cuts) if (v < max) return { t, l }; return null; };

// Rujukan lab: pakai rujukan yang diisi dari hasil lab, kalau tidak ada pakai bawaan
function labRow(name, k, extra = {}) {
  const r = latest([['mcu', k], ['health', k]]);
  const def = MCU_ITEMS.find((i) => i.k === k) || {};
  if (!r) return row(name, null, 'kosong', '', extra.ref || (def.lo !== undefined ? `Rujukan lab ${fmt(def.lo, 2)}–${fmt(def.hi, 2)}` : ''), extra.src || 'Rujukan laboratorium');
  const it = r.type === 'mcu' ? r.rec.data.items[k] : {};
  const lo = num(it.lo) ?? def.lo, hi = num(it.hi) ?? def.hi;
  const v = +r.v;
  let l = 'baik', t = 'Dalam rujukan';
  if (hi !== undefined && hi !== null && v > hi) { l = v > hi * (extra.dokterX || 3) ? 'dokter' : 'perhatian'; t = 'Di atas rujukan (H)'; }
  if (lo !== undefined && lo !== null && v < lo) { l = 'perhatian'; t = 'Di bawah rujukan (L)'; }
  return row(name, fmt(v, 2) + ' ' + (def.unit || ''), l, t, `Rujukan lab ${fmt(lo, 2)}–${fmt(hi, 2)}`, extra.src || 'Rujukan laboratorium', r.date);
}
const row = (name, value, label, text = '', ref = '', src = '', date = null) => ({ name, value: value ?? '–', label, text, ref, src, date });
const textRow = (name, k, badWords = [], ref = '', src = 'Hasil pemeriksaan') => {
  const r = latest([['mcu', k]]);
  if (!r) return row(name, null, 'kosong', '', ref, src);
  const s = String(r.v);
  const bad = badWords.some((w) => s.toLowerCase().includes(w));
  return row(name, s, bad ? 'dokter' : 'baik', bad ? 'Ada temuan, bahas dengan dokter' : 'Tidak ada temuan', ref, src, r.date);
};

// rata-rata harian (gabungan manual + perangkat) N hari terakhir
export function dayValue(date, k) {
  const pr = settings().priority || {};
  const man = getRec('daily:' + date);
  const devs = [...S.recs.values()].filter((r) => r.type === 'dev' && !r.deleted && r.date === date && r.data[k] !== undefined && r.data[k] !== '');
  const pick = pr[k];
  if (pick && pick !== 'manual') { const d = devs.find((r) => r.src === pick); if (d) return +d.data[k]; }
  if (man && man.data[k] !== undefined && man.data[k] !== '' && man.data[k] !== null && man.data[k] !== false) return typeof man.data[k] === 'boolean' ? (man.data[k] ? 1 : 0) : +man.data[k];
  if (devs.length) return +devs[0].data[k];
  return null;
}
export function lastDays(n, end = new Date()) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) { const d = new Date(end); d.setDate(d.getDate() - i); out.push(isoDate(d)); }
  return out;
}
export const isoDate = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export function avgDays(k, n) {
  const vals = lastDays(n).map((d) => dayValue(d, k)).filter((v) => v !== null);
  return vals.length ? { v: vals.reduce((a, b) => a + b, 0) / vals.length, n: vals.length } : null;
}
export function weeklyActive() {
  const days = lastDays(7);
  let min = 0, otot = 0, any = false;
  for (const d of days) {
    const m = dayValue(d, 'menitAktif'); if (m !== null) { min += m; any = true; }
    const o = dayValue(d, 'latihanOtot'); if (o) { otot++; any = true; }
    for (const w of listRecs('workout').filter((x) => x.date === d)) { if (m === null) min += +w.data.durMin || 0; any = true; }
  }
  return any ? { min, otot } : null;
}

// ---------- ringkasan komposisi ----------
export function composition() {
  const p = profile(); const male = isMale(p); const a = age(p);
  const b = latest(SRC.berat); const h = height();
  const imt = b && h ? calcIMT(+b.v, h.v) : null;
  const w = latest(SRC.pinggang); const hip = latest(SRC.pinggul); const neck = latest(SRC.leher);
  const whtr = w && h ? +w.v / h.v : null;
  const whr = w && hip ? +w.v / +hip.v : null;
  const fat = latest(SRC.lemak);
  const navyWaist = latest([['tape', 't9'], ['tape', 't7']]);
  const navy = h && neck && navyWaist ? calcNavy(male, h.v, +neck.v, +navyWaist.v, hip ? +hip.v : null) : null;
  const sc = listRecs('scale')[0];
  const sd = sc ? sc.data : {};
  const arms = num(sd.segOtotLenKa) !== null && num(sd.segOtotLenKi) !== null && num(sd.segOtotKakKa) !== null && num(sd.segOtotKakKi) !== null ? +sd.segOtotLenKa + +sd.segOtotLenKi + +sd.segOtotKakKa + +sd.segOtotKakKi : null;
  const asmi = arms && h ? arms / Math.pow(h.v / 100, 2) : null;
  const ffm = num(sd.bebasLemak) ?? (b && fat ? +b.v * (1 - +fat.v / 100) : null);
  const ffmi = ffm && h ? ffm / Math.pow(h.v / 100, 2) : null;
  const grip = latest([['fitness', 'gripKa'], ['fitness', 'gripKi']]);
  const gripMax = (() => { const r = listRecs('fitness').find((x) => num(x.data.gripKa) !== null || num(x.data.gripKi) !== null); return r ? Math.max(num(r.data.gripKa) || 0, num(r.data.gripKi) || 0) : null; })();
  return { p, male, a, b, h, imt, w, hip, whtr, whr, fat, navy, sd, sc, asmi, ffmi, gripMax, grip };
}
export function waistHigh(c) { if (!c.w) return null; return +c.w.v >= (c.male ? 90 : 80); }
export function fatCat(v, male) {
  if (v === null || v === undefined) return null;
  v = +v;
  if (male) return v < 8 ? { t: 'Terlalu rendah', l: 'perhatian' } : v < 20 ? { t: 'Normal', l: 'baik' } : v < 25 ? { t: 'Batas atas', l: 'perhatian' } : { t: 'Tinggi (obesitas lemak)', l: 'perhatian' };
  return v < 21 ? { t: 'Terlalu rendah', l: 'perhatian' } : v < 30 ? { t: 'Normal', l: 'baik' } : v < 35 ? { t: 'Batas atas', l: 'perhatian' } : { t: 'Tinggi (obesitas lemak)', l: 'perhatian' };
}

// Tanda gangguan organ (untuk membedakan obesitas klinis vs praklinis, Lancet 2025)
function organSigns() {
  const out = [];
  const s = latest(SRC.sbp), d = latest(SRC.dbp);
  const bp = s && d ? bpCat(+s.v, +d.v) : null; if (bp && bp.l === 'dokter') out.push('tekanan darah tinggi');
  const g = L('gdp'); if (g && +g.v >= 126) out.push('gula darah puasa tinggi');
  const a1 = L('hba1c'); if (a1 && +a1.v >= 6.5) out.push('HbA1c tinggi');
  const tg = L('tg'); if (tg && +tg.v >= 200) out.push('trigliserida tinggi');
  const alt = latest([['mcu', 'sgpt']]); if (alt && +alt.v > 41) out.push('enzim hati naik');
  return out;
}

// ---------- status tubuh gabungan (10 aturan) ----------
export function combinedStatus() {
  const c = composition();
  const cat = imtCat(c.imt);
  if (!cat) return { title: 'Belum ada data', label: 'kosong', text: 'Isi berat badan dan tinggi badan untuk mulai.', c };
  const fatV = c.fat ? +c.fat.v : c.navy;
  const fc = fatCat(fatV, c.male);
  const wh = waistHigh(c);
  const whtrHigh = c.whtr !== null ? c.whtr >= 0.5 : null;
  const fatHigh = fc ? fatV >= (c.male ? 25 : 35) : null;
  const fatNWO = fc ? fatV >= (c.male ? 20 : 30) : null; // ambang normal-weight obesity [cek ulang]
  const lowMuscle = c.asmi !== null ? c.asmi < (c.male ? 7 : 5.7) : c.gripMax ? c.gripMax < (c.male ? 28 : 18) : null;
  const excessSign = [wh, whtrHigh, fatHigh].some((x) => x === true);
  const anthroKnown = [wh, whtrHigh, fatHigh].some((x) => x !== null);
  const organ = organSigns();
  const v = c.imt;
  let r;
  if (v < 18.5 && lowMuscle) r = ['Kurus dengan otot rendah', v < 17 ? 'dokter' : 'perhatian', 'IMT rendah dan massa/kekuatan otot di bawah batas AWGS 2019. Perlu asupan energi dan protein cukup serta latihan kekuatan.'];
  else if (v < 18.5) r = ['Kurus', cat.l, 'IMT di bawah 18,5. Periksa asupan makan dan kemungkinan penyebab lain bila berat turun tanpa sebab.'];
  else if (fc && fc.t === 'Terlalu rendah') r = ['Lemak tubuh terlalu rendah', 'perhatian', 'Persentase lemak di bawah batas sehat. Bisa mengganggu hormon dan daya tahan.'];
  else if (v < 23 && (wh || whtrHigh || fatNWO) && lowMuscle) r = ['Lemak tinggi dengan otot rendah', 'perhatian', 'Berat terlihat normal, tetapi lemak tinggi dan otot rendah (risiko sarcopenic obesity).'];
  else if (v < 23 && (wh || whtrHigh || fatNWO)) r = ['Normal tapi lemak berlebih', 'perhatian', 'IMT normal, tetapi lingkar perut atau persentase lemak tinggi ("normal-weight obesity"). Risiko metabolik tetap ada.'];
  else if (v < 23) r = ['Normal sehat', anthroKnown ? 'baik' : 'baik', anthroKnown ? 'IMT, lingkar perut, dan lemak tubuh dalam batas sehat.' : 'IMT normal. Tambahkan lingkar perut atau lemak tubuh untuk memastikan.'];
  else if (anthroKnown && !excessSign && (c.ffmi !== null && c.ffmi >= (c.male ? 20 : 17))) r = ['Berat karena otot', 'baik', 'IMT di atas normal, tetapi lingkar perut dan lemak normal dan massa otot tinggi. IMT tidak cocok dipakai sendiri.'];
  else if (anthroKnown && !excessSign) r = ['IMT lebih, lemak normal', 'perhatian', 'IMT di atas normal, tetapi lingkar perut dan lemak masih normal. Pantau tren lingkar perut.'];
  else if (excessSign && organ.length) r = ['Kelebihan lemak dengan tanda gangguan organ', 'dokter', 'Kelebihan lemak terkonfirmasi disertai ' + organ.join(', ') + '. Menurut Lancet Commission 2025 ini mengarah ke obesitas klinis. Konsultasikan ke dokter.'];
  else if (excessSign) r = ['Kelebihan lemak terkonfirmasi', v >= 30 ? 'dokter' : 'perhatian', 'IMT ' + cat.t.toLowerCase() + ' dan lingkar perut/lemak tubuh tinggi. Belum terlihat gangguan organ (praklinis). Turunkan lemak perut.'];
  else r = ['Perlu ukur pinggang atau lemak', 'perhatian', 'IMT ' + cat.t.toLowerCase() + '. Untuk memastikan apakah kelebihan lemak, isi lingkar perut (ukuran pita) atau lemak tubuh (timbangan).'];
  return { title: r[0], label: r[1], text: r[2], c, cat };
}

// ---------- 14 sistem ----------
export function systems() {
  const c = composition();
  const p = c.p; const male = c.male; const a = c.a;
  const out = [];
  const sys = (name, rows, note = '') => out.push({ name, rows, note, label: worst(rows.map((r) => r.label)) });

  // 1 Komposisi tubuh
  {
    const rows = [];
    const cat = imtCat(c.imt);
    rows.push(row('IMT', c.imt ? fmt(c.imt) + ' kg/m²' : null, cat ? cat.l : 'kosong', cat ? cat.t : '', 'Normal 18,5–22,9 · lebih 23–24,9 · Ob I 25–29,9 · Ob II ≥30', 'PNPK Obesitas 2025 (Asia-Pasifik)', c.b && c.b.date));
    const wh = waistHigh(c);
    rows.push(row('Lingkar pinggang', c.w ? fmt(c.w.v) + ' cm' : null, wh === null ? 'kosong' : wh ? 'perhatian' : 'baik', wh === null ? '' : wh ? 'Obesitas sentral' : 'Normal', male ? 'Pria < 90 cm' : 'Wanita < 80 cm', 'PNPK Obesitas 2025', c.w && c.w.date));
    const wt = c.whtr;
    rows.push(row('Rasio pinggang-tinggi', wt ? fmt(wt, 2) : null, wt === null ? 'kosong' : wt >= 0.5 ? 'perhatian' : wt < 0.4 ? 'perhatian' : 'baik', wt === null ? '' : wt >= 0.6 ? 'Risiko sangat tinggi' : wt >= 0.5 ? 'Risiko meningkat' : wt < 0.4 ? 'Terlalu kecil' : 'Sehat', '0,4–0,49 sehat · 0,5–0,59 meningkat · ≥0,6 tinggi', 'NICE NG246', c.w && c.w.date));
    const r = c.whr;
    rows.push(row('Rasio pinggang-pinggul', r ? fmt(r, 2) : null, r === null ? 'kosong' : r >= (male ? 0.9 : 0.85) ? 'perhatian' : 'baik', r === null ? '' : r >= (male ? 0.9 : 0.85) ? 'Obesitas sentral' : 'Normal', male ? 'Pria < 0,90' : 'Wanita < 0,85', 'WHO 2008', c.hip && c.hip.date));
    const fc = c.fat ? fatCat(+c.fat.v, male) : null;
    rows.push(row('Lemak tubuh (timbangan)', c.fat ? fmt(c.fat.v) + ' %' : null, fc ? fc.l : 'kosong', fc ? fc.t : '', male ? 'Pria 8–19,9% · obesitas ≥25%' : 'Wanita 21–29,9% · obesitas ≥35%', 'Gallagher 2000; ambang obesitas WHO/AACE [cek ulang]', c.fat && c.fat.date));
    const nc = c.navy !== null ? fatCat(c.navy, male) : null;
    rows.push(row('Lemak tubuh (rumus pita)', c.navy !== null ? fmt(c.navy) + ' %' : null, nc ? nc.l : 'kosong', nc ? nc.t : 'Isi leher, perut (pusar)' + (male ? '' : ', pinggul') + ', dan tinggi', 'Rumus US Navy', 'Hodgdon & Beckett 1984'));
    rows.push(row('Otot anggota gerak (ASMI)', c.asmi ? fmt(c.asmi, 2) + ' kg/m²' : null, c.asmi === null ? 'kosong' : c.asmi < (male ? 7 : 5.7) ? 'perhatian' : 'baik', c.asmi === null ? 'Perlu data otot per segmen' : c.asmi < (male ? 7 : 5.7) ? 'Otot rendah' : 'Cukup', male ? 'Pria ≥ 7,0 (BIA)' : 'Wanita ≥ 5,7 (BIA)', 'AWGS 2019'));
    rows.push(row('FFMI', c.ffmi ? fmt(c.ffmi) + ' kg/m²' : null, c.ffmi === null ? 'kosong' : c.ffmi < (male ? 17 : 15) ? 'perhatian' : 'baik', c.ffmi === null ? '' : c.ffmi < (male ? 17 : 15) ? 'Massa bebas lemak rendah' : 'Cukup', male ? 'Pria ≥ 17' : 'Wanita ≥ 15', 'Schutz 2002 [cek ulang]'));
    const vis = latest([['scale', 'visceral']]);
    rows.push(row('Lemak visceral', vis ? fmt(vis.v) : null, vis ? (+vis.v >= 13 ? 'perhatian' : 'baik') : 'kosong', vis ? (+vis.v >= 13 ? 'Tinggi' : 'Sehat') : '', 'Indeks 1–12 sehat (skala timbangan)', 'Panduan produsen timbangan [cek ulang]', vis && vis.date));
    const air = latest([['scale', 'air']]);
    const airOk = air ? (male ? +air.v >= 50 && +air.v <= 65 : +air.v >= 45 && +air.v <= 60) : null;
    rows.push(row('Air tubuh', air ? fmt(air.v) + ' %' : null, air ? (airOk ? 'baik' : 'perhatian') : 'kosong', air ? (airOk ? 'Normal' : 'Di luar rentang') : '', male ? 'Pria 50–65%' : 'Wanita 45–60%', 'Panduan produsen timbangan [cek ulang]', air && air.date));
    const ut = latest([['scale', 'usiaTubuh']]);
    rows.push(row('Usia tubuh', ut ? fmt(ut.v, 0) + ' th' : null, ut && a ? (+ut.v > a ? 'perhatian' : 'baik') : 'kosong', ut && a ? (+ut.v > a ? `Lebih tua ${+ut.v - a} th dari usia asli` : 'Sama/lebih muda dari usia asli') : '', 'Dibanding usia asli', 'Timbangan', ut && ut.date));
    sys('Komposisi tubuh', rows);
  }
  // 2 Jantung dan pembuluh darah
  {
    const rows = [];
    const s = latest(SRC.sbp), d = latest(SRC.dbp);
    const bp = s && d ? bpCat(+s.v, +d.v) : null;
    rows.push(row('Tekanan darah', bp ? `${s.v}/${d.v} mmHg` : null, bp ? bp.l : 'kosong', bp ? bp.t : '', 'Optimal <120/80 · normal tinggi 130–139/85–89 · hipertensi ≥140/90', 'PERHI 2021', s && s.date));
    const since = isoDate(new Date(Date.now() - 30 * 864e5));
    const bps = [...listRecs('health'), ...listRecs('mcu')].filter((r) => r.date >= since && num(valueOf(r, 'sbp')) && num(valueOf(r, 'dbp')));
    if (bps.length >= 2) {
      const as = bps.reduce((x, r) => x + +valueOf(r, 'sbp'), 0) / bps.length, ad = bps.reduce((x, r) => x + +valueOf(r, 'dbp'), 0) / bps.length;
      const c2 = bpCat(as, ad);
      rows.push(row('Rata-rata tensi 30 hari', `${fmt(as, 0)}/${fmt(ad, 0)} (${bps.length}x)`, c2.l === 'dokter' && as < 135 && ad < 85 ? 'perhatian' : c2.l, c2.t, 'Tensi rumah: hipertensi bila rata-rata ≥135/85', 'PERHI 2021'));
    } else rows.push(row('Rata-rata tensi 30 hari', null, 'kosong', 'Butuh ≥2 pengukuran', 'Tensi rumah: hipertensi bila rata-rata ≥135/85', 'PERHI 2021'));
    const n = latest(SRC.nadi);
    rows.push(row('Nadi istirahat', n ? fmt(n.v, 0) + ' bpm' : null, n ? (+n.v > 100 ? 'dokter' : +n.v < 50 ? 'perhatian' : 'baik') : 'kosong', n ? (+n.v > 100 ? 'Terlalu cepat' : +n.v < 50 ? 'Lambat (wajar pada atlet)' : 'Normal') : '', '60–100 bpm', 'AHA [cek ulang]', n && n.date));
    const hrv = hrvTrend();
    rows.push(hrv);
    rows.push(vo2Row(a, male));
    rows.push(textRow('EKG', 'ekg', ['tidak normal']));
    rows.push(textRow('Treadmill test', 'treadmill', ['positif']));
    sys('Jantung dan pembuluh darah', rows);
  }
  // 3 Gula darah
  {
    const rows = [];
    const h = L('hba1c');
    rows.push(row('HbA1c', h ? fmt(h.v) + ' %' : null, h ? band(+h.v, [[5.7, 'Normal', 'baik'], [6.5, 'Prediabetes', 'perhatian'], [99, 'Diabetes', 'dokter']]).l : 'kosong', h ? band(+h.v, [[5.7, 'Normal'], [6.5, 'Prediabetes'], [99, 'Diabetes']]).t : '', '<5,7 normal · 5,7–6,4 prediabetes · ≥6,5 diabetes', 'PERKENI 2021 / PNPK DM', h && h.date));
    const g = L('gdp');
    rows.push(row('Gula darah puasa', g ? fmt(g.v, 0) + ' mg/dL' : null, g ? band(+g.v, [[70, 'Rendah', 'perhatian'], [100, 'Normal', 'baik'], [126, 'Prediabetes (GDPT)', 'perhatian'], [9999, 'Diabetes', 'dokter']]).l : 'kosong', g ? band(+g.v, [[70, 'Rendah'], [100, 'Normal'], [126, 'Prediabetes (GDPT)'], [9999, 'Diabetes']]).t : '', '<100 normal · 100–125 prediabetes · ≥126 diabetes', 'PERKENI 2021 / PNPK DM', g && g.date));
    const pp = L('gd2pp');
    rows.push(row('Gula 2 jam PP / TTGO', pp ? fmt(pp.v, 0) + ' mg/dL' : null, pp ? band(+pp.v, [[140, 'Normal', 'baik'], [200, 'Prediabetes (TGT)', 'perhatian'], [9999, 'Diabetes', 'dokter']]).l : 'kosong', pp ? band(+pp.v, [[140, 'Normal'], [200, 'Prediabetes (TGT)'], [9999, 'Diabetes']]).t : '', '<140 normal · 140–199 prediabetes · ≥200 diabetes', 'PERKENI 2021', pp && pp.date));
    const gs = latest([['health', 'gds'], ['dev', 'gds']]);
    rows.push(row('Gula darah sewaktu', gs ? fmt(gs.v, 0) + ' mg/dL' : null, gs ? (+gs.v >= 200 ? 'dokter' : +gs.v < 70 ? 'perhatian' : 'baik') : 'kosong', gs ? (+gs.v >= 200 ? 'Tinggi (≥200 + gejala = diabetes)' : +gs.v < 70 ? 'Rendah' : 'Wajar') : '', '≥200 dengan gejala klasik = diabetes', 'PERKENI 2021', gs && gs.date));
    sys('Gula darah', rows);
  }
  // 4 Lemak darah
  {
    const rows = [];
    const lv = (name, k, cuts, ref) => { const r = L(k); const b = r ? band(+r.v, cuts) : null; rows.push(row(name, r ? fmt(r.v, 0) + ' mg/dL' : null, b ? b.l : 'kosong', b ? b.t : '', ref, 'NCEP ATP III / PERKI 2022', r && r.date)); };
    lv('LDL', 'ldl', [[100, 'Optimal', 'baik'], [130, 'Mendekati optimal', 'baik'], [160, 'Batas tinggi', 'perhatian'], [190, 'Tinggi', 'dokter'], [9999, 'Sangat tinggi', 'dokter']], '<100 optimal · 130–159 batas · ≥160 tinggi');
    lv('Kolesterol total', 'kolTotal', [[200, 'Diinginkan', 'baik'], [240, 'Batas tinggi', 'perhatian'], [9999, 'Tinggi', 'dokter']], '<200 · 200–239 batas · ≥240 tinggi');
    const hdl = L('hdl');
    const lowH = male ? 40 : 50;
    rows.push(row('HDL', hdl ? fmt(hdl.v, 0) + ' mg/dL' : null, hdl ? (+hdl.v < lowH ? 'perhatian' : 'baik') : 'kosong', hdl ? (+hdl.v < lowH ? 'Rendah' : +hdl.v >= 60 ? 'Tinggi (melindungi)' : 'Cukup') : '', `≥${lowH} cukup · ≥60 melindungi`, 'NCEP ATP III', hdl && hdl.date));
    lv('Trigliserida', 'tg', [[150, 'Normal', 'baik'], [200, 'Batas tinggi', 'perhatian'], [500, 'Tinggi', 'perhatian'], [99999, 'Sangat tinggi', 'dokter']], '<150 · 150–199 batas · 200–499 tinggi · ≥500 sangat tinggi');
    sys('Lemak darah', rows);
  }
  // 5 Ginjal
  {
    const rows = [];
    const cr = latest([['mcu', 'kreatinin']]);
    const eg = cr && a ? calcEGFR(+cr.v, a, male) : (latest([['mcu', 'egfr']]) || {}).v;
    const egv = eg ? +eg : null;
    const g = egv === null ? null : band(egv, [[15, 'G5 gagal ginjal', 'dokter'], [30, 'G4 turun berat', 'dokter'], [45, 'G3b turun sedang-berat', 'dokter'], [60, 'G3a turun ringan-sedang', 'dokter'], [90, 'G2 turun ringan (normal bila tanpa tanda kerusakan)', 'baik'], [999, 'G1 normal', 'baik']]);
    rows.push(row('eGFR', egv ? fmt(egv, 0) + ' mL/mnt/1,73m²' : null, g ? g.l : 'kosong', g ? g.t : 'Isi kreatinin + tanggal lahir', '≥90 G1 · 60–89 G2 · <60 penyakit ginjal kronik', 'KDIGO 2024 · CKD-EPI 2021', cr && cr.date));
    rows.push(labRow('Kreatinin', 'kreatinin'));
    rows.push(labRow('Ureum', 'ureum'));
    const ua = L('asamUrat');
    const uaHi = male ? 7 : 6;
    rows.push(row('Asam urat', ua ? fmt(ua.v) + ' mg/dL' : null, ua ? (+ua.v > uaHi ? 'perhatian' : 'baik') : 'kosong', ua ? (+ua.v > uaHi ? 'Tinggi (hiperurisemia)' : 'Normal') : '', male ? 'Pria ≤ 7' : 'Wanita ≤ 6', 'Rekomendasi IRA 2018 [cek ulang]', ua && ua.date));
    const acr = latest([['mcu', 'acr']]);
    rows.push(row('Albumin urin (ACR)', acr ? fmt(acr.v, 0) + ' mg/g' : null, acr ? (+acr.v >= 30 ? 'dokter' : 'baik') : 'kosong', acr ? band(+acr.v, [[30, 'A1 normal'], [300, 'A2 naik sedang'], [1e9, 'A3 naik berat']]).t : '', '<30 A1 · 30–300 A2 · >300 A3', 'KDIGO 2024', acr && acr.date));
    const up = latest([['mcu', 'urinProtein']]);
    if (up) rows.push(row('Protein urin', up.v, /\+/.test(up.v) ? 'dokter' : 'baik', /\+/.test(up.v) ? 'Positif' : 'Negatif', 'Negatif', 'Urinalisis', up.date));
    sys('Ginjal', rows);
  }
  // 6 Hati
  sys('Hati', [labRow('SGOT / AST', 'sgot'), labRow('SGPT / ALT', 'sgpt'), labRow('Gamma GT', 'ggt'), labRow('Bilirubin total', 'bilTot'), labRow('Albumin', 'albumin'), textRow('USG hati', 'usgAbdomen', ['fatty', 'perlemakan', 'sirosis', 'massa', 'nodul', 'batu'])]);
  // 7 Darah
  {
    const hb = latest([['mcu', 'hb']]);
    const cut = male ? 13 : 12;
    const hbRow = row('Hemoglobin', hb ? fmt(hb.v) + ' g/dL' : null, hb ? (+hb.v < 11 ? 'dokter' : +hb.v < cut ? 'perhatian' : +hb.v > (male ? 18.5 : 16.5) ? 'perhatian' : 'baik') : 'kosong', hb ? (+hb.v < 8 ? 'Anemia berat' : +hb.v < 11 ? 'Anemia sedang' : +hb.v < cut ? 'Anemia ringan' : +hb.v > (male ? 18.5 : 16.5) ? 'Tinggi' : 'Normal') : '', male ? 'Pria ≥ 13 g/dL' : 'Wanita (tidak hamil) ≥ 12 g/dL', 'WHO 2024', hb && hb.date);
    sys('Darah', [hbRow, labRow('Leukosit', 'leuko', { dokterX: 2 }), labRow('Trombosit', 'trombo', { dokterX: 2 }), labRow('Hematokrit', 'ht'), labRow('LED', 'led'), labRow('Feritin', 'ferritin')]);
  }
  // 8 Tiroid
  sys('Tiroid', [labRow('TSH', 'tsh', { dokterX: 2.5 }), labRow('FT4', 'ft4', { dokterX: 1.5 })]);
  // 9 Paru
  {
    const rows = [];
    const r = latest([['mcu', 'fev1fvc']]);
    const v = r ? (+r.v > 1.5 ? +r.v / 100 : +r.v) : null;
    rows.push(row('FEV1/FVC', r ? fmt(v, 2) : null, r ? (v < 0.7 ? 'dokter' : 'baik') : 'kosong', r ? (v < 0.7 ? 'Obstruksi (perlu konfirmasi pascabronkodilator)' : 'Normal') : '', '≥ 0,70', 'GOLD 2024', r && r.date));
    rows.push(labRow('FEV1 (% prediksi)', 'fev1', { src: 'Spirometri' }));
    rows.push(textRow('Rontgen dada', 'rontgen', ['kelainan']));
    const s = latest(SRC.spo2);
    rows.push(row('SpO2', s ? fmt(s.v, 0) + ' %' : null, s ? (+s.v <= 90 ? 'dokter' : +s.v < 95 ? 'perhatian' : 'baik') : 'kosong', s ? (+s.v <= 90 ? 'Rendah' : +s.v < 95 ? 'Agak rendah' : 'Normal') : '', '≥ 95%', 'WHO pulse oximetry [cek ulang]', s && s.date));
    sys('Paru dan pernapasan', rows);
  }
  // 10 Mata
  {
    const vis = (k) => { const r = latest([['mcu', k]]); if (!r) return null; const m = String(r.v).match(/(\d+)\s*\/\s*(\d+)/); return m ? { s: r.v, d: +m[2] / +m[1], date: r.date } : { s: r.v, d: null, date: r.date }; };
    const ka = vis('visusKa'), ki = vis('visusKi');
    const worstD = Math.max(ka && ka.d ? ka.d : 0, ki && ki.d ? ki.d : 0);
    const rows = [row('Visus kanan / kiri', ka || ki ? `${ka ? ka.s : '–'} / ${ki ? ki.s : '–'}` : null, !(ka || ki) ? 'kosong' : worstD > 3 ? 'dokter' : worstD > 1.5 ? 'perhatian' : 'baik', !(ka || ki) ? '' : worstD > 3 ? 'Gangguan penglihatan sedang/berat' : worstD > 1.5 ? 'Penglihatan menurun' : 'Normal', '6/6–6/9 normal', 'WHO ICD-11 gangguan penglihatan', (ka || ki || {}).date)];
    const bw = latest([['mcu', 'butaWarna']]);
    rows.push(row('Buta warna (Ishihara)', bw ? bw.v : null, bw ? (bw.v === 'Normal' ? 'baik' : 'info') : 'kosong', bw ? (bw.v === 'Normal' ? 'Normal' : 'Bukan penyakit, perhatikan untuk pekerjaan tertentu') : '', 'Normal', 'Tes Ishihara', bw && bw.date));
    rows.push(labRow('Tekanan bola mata', 'tio', { dokterX: 1.2 }));
    sys('Mata', rows);
  }
  // 11 Pendengaran
  {
    const ear = (name, k) => { const r = latest([['mcu', k]]); const b = r ? band(+r.v, [[20, 'Normal', 'baik'], [35, 'Gangguan ringan', 'perhatian'], [50, 'Gangguan sedang', 'dokter'], [999, 'Gangguan berat', 'dokter']]) : null; return row(name, r ? fmt(r.v, 0) + ' dB' : null, b ? b.l : 'kosong', b ? b.t : '', '< 20 dB normal', 'WHO World Report on Hearing 2021', r && r.date); };
    sys('Pendengaran', [ear('Telinga kanan', 'audioKa'), ear('Telinga kiri', 'audioKi')]);
  }
  // 12 Otot, tulang, kebugaran
  {
    const rows = [];
    const gm = c.gripMax;
    rows.push(row('Kekuatan genggam', gm ? fmt(gm) + ' kg' : null, gm ? (gm < (male ? 28 : 18) ? 'perhatian' : 'baik') : 'kosong', gm ? (gm < (male ? 28 : 18) ? 'Lemah' : 'Cukup') : '', male ? 'Pria ≥ 28 kg' : 'Wanita ≥ 18 kg', 'AWGS 2019', c.grip && c.grip.date));
    const trend = (name, k, unit, higherBetter = true) => {
      const rs = listRecs('fitness').filter((r) => num(r.data[k]) !== null);
      if (!rs.length) return row(name, null, 'kosong', '', 'Dibanding tes sebelumnya', 'Tren pribadi');
      const now = +rs[0].data[k]; const prev = rs[1] ? +rs[1].data[k] : null;
      const diff = prev === null ? null : now - prev;
      const better = diff === null ? null : higherBetter ? diff > 0 : diff < 0;
      return row(name, fmt(now) + ' ' + unit, 'info', diff === null ? 'Tes pertama' : diff === 0 ? 'Sama dengan sebelumnya' : (better ? 'Membaik ' : 'Menurun ') + (diff > 0 ? '+' : '') + fmt(diff) + ' ' + unit, 'Dibanding tes sebelumnya', 'Tren pribadi', rs[0].date);
    };
    rows.push(trend('Push-up maksimal', 'pushup', 'kali'));
    rows.push(trend('Plank', 'plank', 'detik'));
    rows.push(trend('Sit and reach', 'sitReach', 'cm'));
    rows.push(trend('Lari 2 km', 'lari2km', 'menit', false));
    const kursi = listRecs('fitness').find((r) => num(r.data.kursi30) !== null);
    if (kursi && a >= 60) rows.push(row('Duduk-berdiri 30 detik', kursi.data.kursi30 + ' kali', +kursi.data.kursi30 < (male ? 12 : 11) ? 'perhatian' : 'baik', '', 'Lansia ≥ 12 (pria) / ≥ 11 (wanita)', 'Rikli & Jones [cek ulang]', kursi.date));
    const tl = latest([['scale', 'tulang']]);
    rows.push(row('Massa tulang', tl ? fmt(tl.v) + ' kg' : null, tl ? 'info' : 'kosong', tl ? 'Perkiraan timbangan, bukan tes kepadatan tulang' : '', 'Kepastian butuh DEXA', 'Timbangan', tl && tl.date));
    const lr = lrDiff();
    rows.push(row('Selisih kiri-kanan terbesar', lr ? `${fmt(lr.diff)} cm (${lr.name})` : null, lr ? (lr.pct >= 5 ? 'perhatian' : 'baik') : 'kosong', lr ? (lr.pct >= 5 ? 'Tidak seimbang, perlu latihan sisi yang kecil' : 'Seimbang') : '', 'Selisih < 5%', 'Patokan praktik pelatih [cek ulang]', lr && lr.date));
    sys('Otot, tulang, kebugaran', rows);
  }
  // 13 Tidur dan gaya hidup
  {
    const rows = [];
    const st = settings().targets || {};
    const t = avgDays('tidur', 7);
    rows.push(row('Durasi tidur', t ? fmt(t.v) + ' jam/malam' : null, t ? (t.v >= 7 && t.v <= 9 ? 'baik' : 'perhatian') : 'kosong', t ? (t.v < 7 ? 'Kurang' : t.v > 9 ? 'Berlebih' : 'Cukup') + ` (rata-rata ${t.n} hari)` : '', 'Dewasa 7–9 jam', 'AASM/SRS 2015 · NSF', null));
    const q = avgDays('kualitasTidur', 7);
    rows.push(row('Kualitas tidur', q ? fmt(q.v) + '/5' : null, q ? (q.v < 3 ? 'perhatian' : 'baik') : 'kosong', q ? (q.v < 3 ? 'Sering kurang nyenyak' : 'Baik') : '', 'Skor pribadi ≥ 3', 'Catatan pribadi'));
    const deep = avgDays('tidurDalam', 7);
    if (deep) rows.push(row('Tidur dalam', fmt(deep.v, 0) + ' mnt/malam', 'info', 'Dari perangkat, akurasi terbatas', 'Sekitar 13–23% dari tidur', 'Perangkat'));
    const w = weeklyActive();
    rows.push(row('Aktivitas fisik', w ? w.min + ' menit/minggu' : null, w ? (w.min >= 150 ? 'baik' : 'perhatian') : 'kosong', w ? (w.min >= 300 ? 'Sangat aktif' : w.min >= 150 ? 'Cukup' : 'Kurang') : '', '150–300 menit sedang atau 75–150 menit berat per minggu', 'WHO 2020'));
    rows.push(row('Latihan otot', w ? w.otot + ' hari/minggu' : null, w ? (w.otot >= 2 ? 'baik' : 'perhatian') : 'kosong', w ? (w.otot >= 2 ? 'Cukup' : 'Kurang') : '', '≥ 2 hari/minggu', 'WHO 2020'));
    const sp = avgDays('langkah', 7);
    const stepT = a && a >= 60 ? 6000 : 8000;
    rows.push(row('Langkah', sp ? fmt(sp.v, 0) + '/hari' : null, sp ? (sp.v >= stepT ? 'baik' : 'perhatian') : 'kosong', sp ? (sp.v >= stepT ? 'Tercapai' : 'Di bawah target') : '', a >= 60 ? '6.000–8.000 (≥60 th)' : '8.000–10.000 (<60 th)', 'Paluch dkk., Lancet Public Health 2022'));
    const aw = avgDays('air', 7); const at = st.air || 8;
    rows.push(row('Air minum', aw ? fmt(aw.v) + ' gelas/hari' : null, aw ? (aw.v >= at ? 'baik' : 'perhatian') : 'kosong', aw ? (aw.v >= at ? 'Cukup' : 'Kurang') : '', `Target ${at} gelas`, 'AKG 2019 (Permenkes 28/2019) [cek ulang]'));
    const md = avgDays('mood', 14);
    rows.push(row('Mood dan energi', md ? fmt(md.v) + '/5' : null, md ? (md.v < 2.5 ? 'perhatian' : 'baik') : 'kosong', md ? (md.v < 2.5 ? 'Sering rendah 2 minggu. Bila disertai hilang minat, bicarakan dengan tenaga kesehatan.' : 'Baik') : '', 'Rata-rata 14 hari', 'Catatan pribadi'));
    const rk = avgDays('rokok', 14);
    rows.push(row('Rokok', rk ? fmt(rk.v) + ' batang/hari' : p.rokokStatus || null, rk ? (rk.v > 0 ? 'perhatian' : 'baik') : p.rokokStatus === 'Perokok' ? 'perhatian' : p.rokokStatus ? 'baik' : 'kosong', rk && rk.v > 0 ? 'Berhenti merokok sangat dianjurkan' : '', 'Tidak merokok', 'WHO'));
    const al = avgDays('alkohol', 14);
    rows.push(row('Alkohol', al ? fmt(al.v) + ' unit/hari' : null, al ? (al.v > 0 ? 'perhatian' : 'baik') : 'kosong', al && al.v > 0 ? 'Tidak ada kadar yang aman' : '', 'Sebaiknya tidak', 'WHO 2023'));
    const kf = avgDays('kafein', 7);
    rows.push(row('Kafein', kf ? fmt(kf.v) + ' gelas/hari' : null, kf ? (kf.v > 4 ? 'perhatian' : 'baik') : 'kosong', kf ? (kf.v > 4 ? 'Mungkin > 400 mg/hari' : 'Wajar') : '', '≤ 400 mg/hari (± 4 gelas kopi)', 'EFSA 2015'));
    sys('Tidur dan gaya hidup', rows);
  }
  // 14 Infeksi dan skrining
  {
    const rows = [];
    const react = (name, k) => { const r = latest([['mcu', k]]); return row(name, r ? r.v : null, r ? (r.v === 'Reaktif' ? 'dokter' : 'baik') : 'kosong', r ? (r.v === 'Reaktif' ? 'Perlu pemeriksaan lanjutan' : 'Tidak terdeteksi') : '', 'Non-reaktif', 'Rujukan laboratorium', r && r.date); };
    rows.push(react('HBsAg', 'hbsag'));
    const ab = latest([['mcu', 'antiHbs']]);
    rows.push(row('Anti-HBs', ab ? fmt(ab.v, 0) + ' mIU/mL' : null, ab ? (+ab.v < 10 ? 'perhatian' : 'baik') : 'kosong', ab ? (+ab.v < 10 ? 'Belum kebal, tanyakan vaksin hepatitis B' : 'Kebal') : '', '≥ 10 mIU/mL kebal', 'CDC/Kemenkes', ab && ab.date));
    rows.push(react('Anti-HCV', 'antiHcv'));
    if (male) rows.push(labRow('PSA', 'psa', { dokterX: 1.0001, src: 'Rujukan laboratorium (bahas dengan dokter)' }));
    sys('Infeksi dan skrining', rows);
  }
  return out;
}

function hrvTrend() {
  const vals = lastDays(37).map((d) => ({ d, v: dayValue(d, 'hrv') })).filter((x) => x.v !== null);
  if (vals.length < 7) return row('HRV', vals.length ? fmt(vals[vals.length - 1].v, 0) + ' ms' : null, 'kosong', 'Butuh data perangkat ≥ 7 hari', 'Dibanding rata-rata pribadi 30 hari', 'Tren pribadi');
  const recent = vals.slice(-7); const base = vals.slice(0, -7);
  const r = recent.reduce((a, x) => a + x.v, 0) / recent.length;
  const b = base.length ? base.reduce((a, x) => a + x.v, 0) / base.length : r;
  const pct = ((r - b) / b) * 100;
  return row('HRV (7 hari)', fmt(r, 0) + ' ms', pct < -15 ? 'perhatian' : 'baik', (pct >= 0 ? '+' : '') + fmt(pct, 0) + '% dari rata-rata pribadi' + (pct < -15 ? ' (tanda lelah/stres/sakit)' : ''), 'Turun > 15% dari rata-rata pribadi = waspada', 'Tren pribadi');
}
function vo2Row(a, male) {
  const r = latest([['fitness', 'vo2max'], ['dev', 'vo2max']]);
  if (!r) return row('VO2max', null, 'kosong', '', 'Dibanding norma usia dan jenis kelamin', 'ACSM [cek ulang]');
  const lows = male ? [[30, 38], [40, 36], [50, 34], [60, 31], [200, 28]] : [[30, 33], [40, 31], [50, 29], [60, 26], [200, 24]];
  const low = (lows.find(([ag]) => (a || 30) < ag) || lows[4])[1];
  return row('VO2max', fmt(r.v) + ' ml/kg/mnt', +r.v < low ? 'perhatian' : 'baik', +r.v < low ? 'Di bawah rata-rata usia' : 'Rata-rata atau lebih', `Batas bawah ± ${low} untuk usia ini`, 'ACSM [cek ulang]', r.date);
}
export function lrDiff() {
  const t = listRecs('tape').find((r) => LR_PARTS.some(([k]) => num(r.data['lr_' + k + '_L']) !== null));
  if (!t) return null;
  let best = null;
  for (const [k, name] of LR_PARTS) {
    const l = num(t.data['lr_' + k + '_L']), r = num(t.data['lr_' + k + '_R']);
    if (l === null || r === null) continue;
    const diff = Math.abs(l - r); const pct = (diff / Math.max(l, r)) * 100;
    if (!best || pct > best.pct) best = { name, diff, pct, date: t.date };
  }
  return best;
}

// ---------- pengingat ----------
export function reminders() {
  const st = settings().reminders || {};
  const out = [];
  const chk = (type, label, days) => {
    if (!days) return;
    const r = listRecs(type)[0];
    const since = r ? Math.floor((Date.now() - new Date(r.date).getTime()) / 864e5) : null;
    if (since === null) out.push({ type, text: `${label}: belum pernah dicatat` });
    else if (since >= days) out.push({ type, text: `${label}: terakhir ${since} hari lalu (jadwal tiap ${days} hari)` });
  };
  chk('scale', 'Timbangan', st.scale); chk('tape', 'Ukuran pita', st.tape); chk('fitness', 'Tes kebugaran', st.fitness);
  chk('health', 'Cek tensi/gula/kolesterol', st.health); chk('mcu', 'Medical check-up', st.mcu); chk('photo', 'Foto progres', st.photo);
  return out;
}
