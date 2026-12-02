// Sambungan alat: Bluetooth langsung, impor file (Apple Health, CSV, GPX/TCX/FIT, Excel), akun merek lewat Cloudflare Worker.
import { S, putRec, getRec, uid } from './store.js';
import { isoDate } from './standards.js';
import { TAPE_FIELDS, LR_PARTS, DAILY, SCALE, HEALTH, FITNESS, DEVICE_FIELDS } from './schema.js';

// ================= Catatan dari perangkat =================
// dev:<sumber>:<tanggal> menampung angka harian dari satu sumber.
export async function addDev(src, date, data) {
  const id = `dev:${src}:${date}`;
  const old = getRec(id);
  const merged = { ...(old ? old.data : {}) };
  for (const [k, v] of Object.entries(data)) if (v !== null && v !== undefined && !Number.isNaN(v)) merged[k] = Math.round(v * 100) / 100;
  await putRec({ id, type: 'dev', src, date, data: merged });
}
export async function addWorkout(src, extId, date, data) {
  await putRec({ id: `wo:${src}:${extId}`, type: 'workout', src, date, data });
}
async function addHealthMeasure(src, date, data) {
  const id = `health:${src}:${date}`;
  const old = getRec(id);
  await putRec({ id, type: 'health', src, date, data: { ...(old ? old.data : {}), ...data, tempat: 'Dari ' + src } });
}
async function addScale(src, date, data) {
  const id = `scale:${date}:${src}`;
  const old = getRec(id);
  await putRec({ id, type: 'scale', src, date, data: { ...(old ? old.data : {}), ...data } });
}

// ================= Web Bluetooth (profil standar Bluetooth SIG) =================
export const BT_SUPPORTED = 'bluetooth' in navigator;
const sfloat = (dv, o) => { const raw = dv.getUint16(o, true); let m = raw & 0x0fff; let e = raw >> 12; if (m >= 0x0800) m -= 0x1000; if (e >= 8) e -= 16; return m * Math.pow(10, e); };
const btDate = (dv, o) => { const y = dv.getUint16(o, true), mo = dv.getUint8(o + 2), d = dv.getUint8(o + 3); return y > 2000 ? `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` : isoDate(new Date()); };

export const BT_DEVICES = {
  bp: { name: 'Tensimeter', service: 'blood_pressure', char: 'blood_pressure_measurement', mode: 'indicate',
    parse(dv) { const fl = dv.getUint8(0); const kpa = fl & 1; let s = sfloat(dv, 1), d = sfloat(dv, 3); if (kpa) { s *= 7.50062; d *= 7.50062; } let o = 7; let date = isoDate(new Date()); if (fl & 2) { date = btDate(dv, o); o += 7; } const out = { sbp: Math.round(s), dbp: Math.round(d) }; if (fl & 4) out.nadi = Math.round(sfloat(dv, o)); return { date, data: out, kind: 'health', text: `${out.sbp}/${out.dbp} mmHg${out.nadi ? ' · nadi ' + out.nadi : ''}` }; } },
  scale: { name: 'Timbangan', service: 'weight_scale', char: 'weight_measurement', mode: 'indicate',
    parse(dv) { const fl = dv.getUint8(0); const imp = fl & 1; let w = dv.getUint16(1, true) * (imp ? 0.01 : 0.005); if (imp) w *= 0.453592; let o = 3; let date = isoDate(new Date()); if (fl & 2) { date = btDate(dv, o); o += 7; } if (fl & 4) o += 1; const out = { berat: Math.round(w * 10) / 10 }; if (fl & 8) { out.imt = dv.getUint16(o, true) / 10; } return { date, data: out, kind: 'scale', text: `${out.berat} kg` }; } },
  body: { name: 'Timbangan komposisi', service: 'body_composition', char: 'body_composition_measurement', mode: 'indicate',
    parse(dv) { const fl = dv.getUint16(0, true); const imp = fl & 1; const out = { lemak: dv.getUint16(2, true) / 10 }; let o = 4; let date = isoDate(new Date()); if (fl & 2) { date = btDate(dv, o); o += 7; } if (fl & 4) o += 1; if (fl & 8) { out.bmr = Math.round(dv.getUint16(o, true) / 4.184); o += 2; } if (fl & 16) { out.ototRangka = dv.getUint16(o, true) / 10; o += 2; } if (fl & 32) { out.massaOtot = dv.getUint16(o, true) * (imp ? 0.01 * 0.453592 : 0.005); o += 2; } if (fl & 64) { out.bebasLemak = dv.getUint16(o, true) * (imp ? 0.01 * 0.453592 : 0.005); o += 2; } if (fl & 128) o += 2; if (fl & 256) { out.air = dv.getUint16(o, true) * (imp ? 0.01 * 0.453592 : 0.005); o += 2; } if (fl & 1024) { out.berat = dv.getUint16(o, true) * (imp ? 0.01 * 0.453592 : 0.005); o += 2; } return { date, data: out, kind: 'scale', text: `Lemak ${out.lemak}%${out.berat ? ' · ' + out.berat.toFixed(1) + ' kg' : ''}` }; } },
  hr: { name: 'Sabuk/sensor detak jantung', service: 'heart_rate', char: 'heart_rate_measurement', mode: 'notify',
    parse(dv) { const fl = dv.getUint8(0); const hr = fl & 1 ? dv.getUint16(1, true) : dv.getUint8(1); return { date: isoDate(new Date()), data: { hr }, kind: 'live', text: `${hr} bpm` }; } },
  spo2: { name: 'Oksimeter', service: 'pulse_oximeter', char: 'plx_continuous_measurement', mode: 'notify',
    parse(dv) { const spo2 = sfloat(dv, 1), pr = sfloat(dv, 3); return { date: isoDate(new Date()), data: { spo2: Math.round(spo2), nadi: Math.round(pr) }, kind: 'health', text: `SpO2 ${Math.round(spo2)}% · nadi ${Math.round(pr)}` }; } },
  glucose: { name: 'Glukometer', service: 'glucose', char: 'glucose_measurement', mode: 'notify', racp: true,
    parse(dv) { const fl = dv.getUint8(0); let o = 3; const date = btDate(dv, o); o += 7; if (fl & 1) o += 2; let g = null; if (fl & 2) { const v = sfloat(dv, o); g = fl & 4 ? v * 1000 * 18.016 : v * 100000; } return { date, data: { gds: g ? Math.round(g) : null }, kind: 'health', text: g ? `${Math.round(g)} mg/dL` : 'tanpa angka' }; } },
};

export async function connectBluetooth(kind, onReading) {
  const def = BT_DEVICES[kind];
  const device = await navigator.bluetooth.requestDevice({ filters: [{ services: [def.service] }] });
  const server = await device.gatt.connect();
  const svc = await server.getPrimaryService(def.service);
  const ch = await svc.getCharacteristic(def.char);
  ch.addEventListener('characteristicvaluechanged', async (e) => {
    try {
      const r = def.parse(e.target.value);
      if (r.kind === 'health') { const d = { ...r.data }; if (d.gds === null) delete d.gds; await addHealthMeasure('Bluetooth', r.date, d); }
      if (r.kind === 'scale') await addScale('bluetooth', r.date, r.data);
      onReading(r);
    } catch (err) { console.warn(err); }
  });
  await ch.startNotifications();
  if (def.racp) { // minta semua catatan tersimpan dari glukometer
    try { const racp = await svc.getCharacteristic('record_access_control_point'); await racp.startNotifications(); await racp.writeValue(new Uint8Array([1, 1])); } catch (e) { console.warn('RACP', e); }
  }
  return device;
}

// ================= Unzip kecil (tanpa library) =================
async function readZipEntries(file) {
  const tailLen = Math.min(file.size, 65557 + 20);
  const tail = new DataView(await file.slice(file.size - tailLen).arrayBuffer());
  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Bukan file ZIP');
  let count = tail.getUint16(eocd + 10, true), cdSize = tail.getUint32(eocd + 12, true), cdOff = tail.getUint32(eocd + 16, true);
  if (cdOff === 0xffffffff || count === 0xffff) { // ZIP64
    const loc = eocd - 20;
    if (tail.getUint32(loc, true) === 0x07064b50) {
      const z64off = Number(tail.getBigUint64(loc + 8, true));
      const z = new DataView(await file.slice(z64off, z64off + 56).arrayBuffer());
      count = Number(z.getBigUint64(32, true)); cdSize = Number(z.getBigUint64(40, true)); cdOff = Number(z.getBigUint64(48, true));
    }
  }
  const cd = new DataView(await file.slice(cdOff, cdOff + cdSize).arrayBuffer());
  const out = []; let p = 0; const dec = new TextDecoder();
  for (let i = 0; i < count && p < cd.byteLength; i++) {
    const method = cd.getUint16(p + 10, true);
    let comp = cd.getUint32(p + 20, true), size = cd.getUint32(p + 24, true);
    const nl = cd.getUint16(p + 28, true), xl = cd.getUint16(p + 30, true), cl = cd.getUint16(p + 32, true);
    let off = cd.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(cd.buffer, p + 46, nl));
    let x = p + 46 + nl; const xe = x + xl;
    while (x < xe) { const id = cd.getUint16(x, true), len = cd.getUint16(x + 2, true); if (id === 1) { let q = x + 4; if (size === 0xffffffff) { size = Number(cd.getBigUint64(q, true)); q += 8; } if (comp === 0xffffffff) { comp = Number(cd.getBigUint64(q, true)); q += 8; } if (off === 0xffffffff) { off = Number(cd.getBigUint64(q, true)); } } x += 4 + len; }
    out.push({ name, method, comp, size, off });
    p = xe + cl;
  }
  return out;
}
async function zipEntryStream(file, e) {
  const lh = new DataView(await file.slice(e.off, e.off + 30).arrayBuffer());
  const start = e.off + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
  const raw = file.slice(start, start + e.comp).stream();
  return e.method === 8 ? raw.pipeThrough(new DecompressionStream('deflate-raw')) : raw;
}

// ================= Apple Health (export.zip / export.xml) =================
const AH = {
  HKQuantityTypeIdentifierStepCount: ['langkah', 'sum'],
  HKQuantityTypeIdentifierAppleExerciseTime: ['menitAktif', 'sum'],
  HKQuantityTypeIdentifierActiveEnergyBurned: ['kalori', 'sum'],
  HKQuantityTypeIdentifierRestingHeartRate: ['nadiIstirahat', 'avg'],
  HKQuantityTypeIdentifierHeartRateVariabilitySDNN: ['hrv', 'avg'],
  HKQuantityTypeIdentifierOxygenSaturation: ['spo2', 'avg', 100],
  HKQuantityTypeIdentifierVO2Max: ['vo2max', 'last'],
  HKQuantityTypeIdentifierBodyMass: ['berat', 'last'],
  HKQuantityTypeIdentifierBodyFatPercentage: ['lemak', 'last', 100],
  HKQuantityTypeIdentifierBloodPressureSystolic: ['sbp', 'last'],
  HKQuantityTypeIdentifierBloodPressureDiastolic: ['dbp', 'last'],
  HKQuantityTypeIdentifierBloodGlucose: ['gds', 'last'],
  HKQuantityTypeIdentifierDietaryWater: ['air', 'sum'],
  HKQuantityTypeIdentifierAppleSleepingWristTemperature: ['suhuKulitAbs', 'avg'],
};
const attrs = (s) => { const o = {}; s.replace(/(\w+)="([^"]*)"/g, (_, k, v) => { o[k] = v; }); return o; };

export async function importAppleHealth(file, onProgress = () => {}, sinceDate = '') {
  let stream, total = file.size;
  if (/\.zip$/i.test(file.name)) {
    const ents = await readZipEntries(file);
    const xml = ents.filter((e) => /\.xml$/i.test(e.name) && !/cda/i.test(e.name)).sort((a, b) => b.size - a.size)[0];
    if (!xml) throw new Error('export.xml tidak ditemukan di dalam ZIP');
    stream = await zipEntryStream(file, xml); total = xml.size;
  } else stream = file.stream();
  const reader = stream.pipeThrough(new TextDecoderStream()).getReader();
  const days = {}; // date -> key -> {sum, n, last, lastT}
  const sleep = {}; // date -> {asleep, deep, rem}
  const workouts = [];
  let buf = '', read = 0, recCount = 0;
  const add = (date, k, mode, v, t) => { const d = (days[date] ||= {}); const x = (d[k] ||= { sum: 0, n: 0, last: null, lastT: '' }); x.sum += v; x.n++; if (t >= x.lastT) { x.last = v; x.lastT = t; } };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    read += value.length; buf += value;
    const re = /<(Record|Workout)\s([^>]*?)\/?>/g;
    let m, lastEnd = 0;
    while ((m = re.exec(buf))) {
      lastEnd = re.lastIndex;
      const a = attrs(m[2]);
      const date = (a.endDate || a.startDate || '').slice(0, 10);
      if (!date || (sinceDate && date < sinceDate)) continue;
      recCount++;
      if (m[1] === 'Workout') {
        const durMin = a.durationUnit === 'min' ? +a.duration : a.durationUnit === 'hr' ? +a.duration * 60 : +a.duration / 60;
        workouts.push({ date: a.startDate.slice(0, 10), id: a.startDate, data: { sport: (a.workoutActivityType || '').replace('HKWorkoutActivityType', ''), durMin: Math.round(durMin), distKm: a.totalDistance ? +(a.totalDistanceUnit === 'mi' ? a.totalDistance * 1.609 : a.totalDistance).toFixed(2) : null, kcal: a.totalEnergyBurned ? Math.round(+a.totalEnergyBurned) : null, src: a.sourceName } });
        continue;
      }
      if (a.type === 'HKCategoryTypeIdentifierSleepAnalysis') {
        const mins = (new Date(a.endDate.replace(' ', 'T').replace(' ', '')) - new Date(a.startDate.replace(' ', 'T').replace(' ', ''))) / 60000;
        const s = (sleep[date] ||= { asleep: 0, deep: 0, rem: 0 });
        if (/Asleep/.test(a.value)) s.asleep += mins;
        if (/AsleepDeep/.test(a.value)) s.deep += mins;
        if (/AsleepREM/.test(a.value)) s.rem += mins;
        continue;
      }
      const map = AH[a.type];
      if (!map) continue;
      let v = +a.value; if (Number.isNaN(v)) continue;
      if (map[2]) v *= map[2];
      if (map[0] === 'berat' && a.unit === 'lb') v *= 0.453592;
      if (map[0] === 'gds' && /mmol/.test(a.unit)) v *= 18.016;
      if (map[0] === 'air') v = a.unit === 'mL' ? v / 250 : a.unit === 'L' ? v * 4 : v / 8.45;
      add(date, map[0], map[1], v, a.endDate || '');
    }
    buf = buf.slice(lastEnd > 0 ? lastEnd : Math.max(0, buf.length - 20000));
    onProgress(Math.min(99, Math.round((read / total) * 100)), recCount);
  }
  // simpan
  let n = 0;
  const allDates = new Set([...Object.keys(days), ...Object.keys(sleep)]);
  for (const date of allDates) {
    const d = days[date] || {}; const out = {};
    for (const [type, [k, mode]] of Object.entries(AH)) { const x = d[k]; if (!x) continue; out[k] = mode === 'sum' ? x.sum : mode === 'avg' ? x.sum / x.n : x.last; }
    if (sleep[date] && sleep[date].asleep) { out.tidur = sleep[date].asleep / 60; if (sleep[date].deep) out.tidurDalam = sleep[date].deep; if (sleep[date].rem) out.tidurREM = sleep[date].rem; }
    delete out.suhuKulitAbs;
    if (Object.keys(out).length) { await addDev('apple', date, out); n++; }
  }
  for (const w of workouts) await addWorkout('apple', w.id, w.date, w.data);
  onProgress(100, recCount);
  return { days: n, workouts: workouts.length };
}

// Kiriman Pintasan iPhone (inbox/*.json di repo). Format: { "source": "apple-shortcut", "date": "YYYY-MM-DD", "data": { ...DEVICE_FIELDS } }
export async function importInbox(j) {
  const items = Array.isArray(j) ? j : [j];
  for (const it of items) {
    if (!it || !it.date || !it.data) continue;
    const clean = {};
    for (const f of DEVICE_FIELDS) { const v = parseFloat(String(it.data[f.k] ?? '').replace(',', '.')); if (!Number.isNaN(v)) clean[f.k] = v; }
    if (clean.spo2 && clean.spo2 <= 1) clean.spo2 *= 100;
    if (clean.lemak && clean.lemak <= 1) clean.lemak *= 100;
    await addDev(it.source === 'apple-shortcut' ? 'apple' : (it.source || 'inbox'), it.date.slice(0, 10), clean);
  }
}

// ================= CSV umum (Samsung Health, aplikasi timbangan, Google Takeout, Garmin, dll.) =================
export function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const firstLine = text.split(/\r?\n/)[0];
  const delim = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : (firstLine.match(/\t/g) || []).length > (firstLine.match(/,/g) || []).length ? '\t' : ',';
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  // Samsung Health: baris 1 berisi nama tipe data, baris 2 kepala kolom
  if (rows.length > 2 && rows[0].length < 4 && rows[1].length > rows[0].length) rows.shift();
  const head = rows.shift() || [];
  return { head: head.map((h) => h.trim()), rows: rows.filter((r) => r.some((c) => c.trim() !== '')) };
}

// target impor: [type, key, label]
export function importTargets() {
  const t = [];
  DAILY.forEach((g) => g.fields.filter((x) => x.type === 'number' || x.type === 'scale').forEach((x) => t.push(['daily', x.k, 'Harian · ' + x.label])));
  DEVICE_FIELDS.forEach((x) => t.push(['dev', x.k, 'Perangkat · ' + x.label]));
  SCALE.forEach((g) => g.fields.filter((x) => x.type === 'number').forEach((x) => t.push(['scale', x.k, 'Timbangan · ' + x.label])));
  HEALTH.forEach((g) => g.fields.filter((x) => x.type === 'number').forEach((x) => t.push(['health', x.k, 'Cek kesehatan · ' + x.label])));
  FITNESS.forEach((g) => g.fields.filter((x) => x.type === 'number').forEach((x) => t.push(['fitness', x.k, 'Kebugaran · ' + x.label])));
  TAPE_FIELDS.forEach((x) => t.push(['tape', x.k, 'Pita · ' + x.label]));
  return t;
}
const SYN = [
  [/^(berat|weight|body ?weight|bobot|massa tubuh)/i, 'scale', 'berat'], [/(body ?fat|lemak tubuh|fat ?%|fat rate|body_fat)/i, 'scale', 'lemak'],
  [/(visceral)/i, 'scale', 'visceral'], [/(muscle mass|massa otot|skeletal muscle)/i, 'scale', 'massaOtot'], [/(water|air tubuh|total_body_water)/i, 'scale', 'air'],
  [/(bone|tulang)/i, 'scale', 'tulang'], [/(bmr|basal)/i, 'scale', 'bmr'], [/(bmi|imt)/i, 'scale', 'imt'], [/(protein)/i, 'scale', 'protein'],
  [/(metabolic age|usia tubuh|body age)/i, 'scale', 'usiaTubuh'], [/(subcutaneous|subkutan)/i, 'scale', 'lemakSubkutan'],
  [/^(steps?|step_count|langkah|count)$/i, 'dev', 'langkah'], [/(resting heart|nadi istirahat|rhr)/i, 'dev', 'nadiIstirahat'], [/(hrv|rmssd|sdnn)/i, 'dev', 'hrv'],
  [/(spo2|oxygen|saturasi)/i, 'dev', 'spo2'], [/(sleep|tidur).*(min|duration|durasi|hour|jam)?/i, 'dev', 'tidur'], [/(calorie|kalori)/i, 'dev', 'kalori'],
  [/(systolic|sistolik|sys)/i, 'health', 'sbp'], [/(diastolic|diastolik|dia)\b/i, 'health', 'dbp'], [/(pulse|nadi|heart_rate)/i, 'health', 'nadi'], [/(glucose|gula)/i, 'health', 'gds'],
];
export function guessMapping(head) {
  const dateIdx = head.findIndex((h) => /(date|tanggal|time|waktu|day|start)/i.test(h));
  const map = head.map((h, i) => { if (i === dateIdx) return ''; const s = SYN.find(([re]) => re.test(h)); return s ? s[1] + '.' + s[2] : ''; });
  return { dateIdx, map };
}
export function parseDateLoose(s) {
  if (!s) return null; s = String(s).trim();
  if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/.test(s)) { const [y, m, d] = s.split(/[-/. T]/); return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`; }
  let m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  if (/^\d{10,13}$/.test(s)) return isoDate(new Date(+s * (s.length === 10 ? 1000 : 1)));
  const d = new Date(s); return isNaN(d) ? null : isoDate(d);
}
export async function importCSVRows(parsed, dateIdx, map, srcName) {
  const byKey = {};
  for (const r of parsed.rows) {
    const date = parseDateLoose(r[dateIdx]); if (!date) continue;
    map.forEach((target, i) => {
      if (!target) return;
      const [type, k] = target.split('.');
      let v = parseFloat(String(r[i]).replace(/\s/g, '').replace(',', '.')); if (Number.isNaN(v)) return;
      if (k === 'tidur' && v > 24) v = v > 1440 ? v / 3600000 : v / 60; // menit/ms -> jam
      const key = type + '|' + date; (byKey[key] ||= {})[k] = type === 'dev' && k === 'langkah' ? ((byKey[key][k] || 0) + v) : v;
    });
  }
  let n = 0;
  for (const [key, data] of Object.entries(byKey)) {
    const [type, date] = key.split('|');
    if (type === 'dev') await addDev(srcName || 'csv', date, data);
    else if (type === 'scale') await addScale(srcName || 'csv', date, data);
    else { const id = type === 'daily' ? 'daily:' + date : type === 'tape' ? 'tape:' + date : `${type}:${date}:${srcName || 'csv'}`; const old = getRec(id); await putRec({ id, type, date, src: srcName, data: { ...(old ? old.data : {}), ...data } }); }
    n++;
  }
  return n;
}

// ================= GPX / TCX / FIT =================
export async function importActivityFile(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.fit')) return importFIT(await file.arrayBuffer(), file.name);
  const xml = new DOMParser().parseFromString(await file.text(), 'application/xml');
  if (name.endsWith('.gpx')) {
    const pts = [...xml.getElementsByTagName('trkpt')];
    if (!pts.length) throw new Error('GPX tanpa titik rute');
    let dist = 0; const R = 6371;
    for (let i = 1; i < pts.length; i++) {
      const [a1, o1, a2, o2] = [pts[i - 1].getAttribute('lat'), pts[i - 1].getAttribute('lon'), pts[i].getAttribute('lat'), pts[i].getAttribute('lon')].map((x) => (+x * Math.PI) / 180);
      dist += 2 * R * Math.asin(Math.sqrt(Math.sin((a2 - a1) / 2) ** 2 + Math.cos(a1) * Math.cos(a2) * Math.sin((o2 - o1) / 2) ** 2));
    }
    const times = pts.map((p) => p.getElementsByTagName('time')[0]?.textContent).filter(Boolean);
    const hrs = [...xml.getElementsByTagNameNS('*', 'hr')].map((h) => +h.textContent).filter(Boolean);
    const start = times[0] ? new Date(times[0]) : new Date();
    const dur = times.length > 1 ? (new Date(times[times.length - 1]) - start) / 60000 : null;
    const sport = xml.getElementsByTagName('type')[0]?.textContent || xml.getElementsByTagName('name')[0]?.textContent || 'Aktivitas';
    await addWorkout('file', start.toISOString(), isoDate(start), { sport, durMin: dur ? Math.round(dur) : null, distKm: +dist.toFixed(2), avgHr: hrs.length ? Math.round(hrs.reduce((a, b) => a + b) / hrs.length) : null });
    return 1;
  }
  if (name.endsWith('.tcx')) {
    const acts = [...xml.getElementsByTagName('Activity')];
    for (const a of acts) {
      const laps = [...a.getElementsByTagName('Lap')];
      const id = a.getElementsByTagName('Id')[0]?.textContent || laps[0]?.getAttribute('StartTime');
      const sum = (tag) => laps.reduce((s, l) => s + (+l.getElementsByTagName(tag)[0]?.textContent || 0), 0);
      const hrs = [...a.getElementsByTagName('AverageHeartRateBpm')].map((h) => +h.textContent.trim()).filter(Boolean);
      await addWorkout('file', id, isoDate(new Date(id)), { sport: a.getAttribute('Sport') || 'Aktivitas', durMin: Math.round(sum('TotalTimeSeconds') / 60), distKm: +(sum('DistanceMeters') / 1000).toFixed(2), kcal: sum('Calories') || null, avgHr: hrs.length ? Math.round(hrs.reduce((x, y) => x + y) / hrs.length) : null });
    }
    return acts.length;
  }
  throw new Error('Format belum didukung');
}
// FIT: ambil pesan "session" (global 18)
async function importFIT(buf, fname) {
  const dv = new DataView(buf);
  const hs = dv.getUint8(0); const dataSize = dv.getUint32(4, true);
  if (String.fromCharCode(dv.getUint8(8), dv.getUint8(9), dv.getUint8(10), dv.getUint8(11)) !== '.FIT') throw new Error('Bukan file FIT');
  let p = hs; const end = hs + dataSize; const defs = {}; const sessions = [];
  const SPORT = { 0: 'Umum', 1: 'Lari', 2: 'Sepeda', 4: 'Fitness', 5: 'Renang', 10: 'Latihan', 11: 'Jalan', 17: 'Mendaki' };
  while (p < end) {
    const h = dv.getUint8(p++);
    if (h & 0x80) { // compressed timestamp
      const def = defs[(h >> 5) & 3]; if (!def) break; p += def.size; continue;
    }
    const local = h & 0x0f;
    if (h & 0x40) {
      const little = dv.getUint8(p + 1) === 0; const gnum = dv.getUint16(p + 2, little); const nf = dv.getUint8(p + 4); p += 5;
      const fields = []; let size = 0;
      for (let i = 0; i < nf; i++) { fields.push({ num: dv.getUint8(p), size: dv.getUint8(p + 1), base: dv.getUint8(p + 2) }); size += dv.getUint8(p + 1); p += 3; }
      if (h & 0x20) { const nd = dv.getUint8(p++); for (let i = 0; i < nd; i++) { size += dv.getUint8(p + 1); p += 3; } }
      defs[local] = { gnum, fields, size, little };
    } else {
      const def = defs[local]; if (!def) break;
      if (def.gnum === 18) {
        const o = {}; let q = p;
        for (const f of def.fields) {
          const rd = f.size === 1 ? dv.getUint8(q) : f.size === 2 ? dv.getUint16(q, def.little) : f.size === 4 ? dv.getUint32(q, def.little) : null;
          o[f.num] = rd; q += f.size;
        }
        sessions.push(o);
      }
      p += def.size;
    }
  }
  for (const s of sessions) {
    const start = new Date((s[2] + 631065600) * 1000);
    await addWorkout('fit', fname + ':' + s[2], isoDate(start), { sport: SPORT[s[5]] || 'Aktivitas', durMin: s[7] != null && s[7] !== 0xffffffff ? Math.round(s[7] / 60000) : null, distKm: s[9] != null && s[9] !== 0xffffffff ? +(s[9] / 100000).toFixed(2) : null, kcal: s[11] !== 0xffff ? s[11] : null, avgHr: s[16] !== 0xff ? s[16] : null });
  }
  return sessions.length;
}

// ================= Excel (Lembar Ukuran Badan) =================
let XLSXlib = null;
export async function loadXLSX() {
  if (XLSXlib) return XLSXlib;
  await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = res; s.onerror = () => rej(new Error('Butuh internet untuk memuat pembaca Excel pertama kali')); document.head.appendChild(s); });
  XLSXlib = window.XLSX; return XLSXlib;
}
const xlDate = (v) => { if (v instanceof Date) return isoDate(v); if (typeof v === 'number') return isoDate(new Date(Math.round((v - 25569) * 864e5))); return parseDateLoose(v); };
// Mengembalikan daftar kolom pengukuran agar tanggal yang kosong bisa diisi dulu
export async function readSheetFile(file) {
  const X = await loadXLSX();
  const wb = X.read(await file.arrayBuffer(), { cellDates: true });
  const ws = wb.Sheets['Ukuran Badan'];
  if (!ws) throw new Error('Sheet "Ukuran Badan" tidak ditemukan');
  const rows = X.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
  const cols = [5, 6, 7, 8].map((c, i) => ({ idx: c, label: 'Pengukuran ' + (i + 1), date: xlDate(rows[3] && rows[3][c]), values: {} }));
  for (let r = 5; r < rows.length; r++) {
    const no = rows[r][0]; if (typeof no !== 'number') continue;
    for (const c of cols) { const v = rows[r][c.idx]; if (typeof v === 'number') c.values['t' + no] = Math.round(v * 100) / 100; }
  }
  let lr = null;
  const ws2 = wb.Sheets['Kiri-Kanan'];
  if (ws2) {
    const r2 = X.utils.sheet_to_json(ws2, { header: 1, raw: true, defval: null });
    const names = Object.fromEntries(LR_PARTS.map(([k, n]) => [n.toLowerCase(), k]));
    const vals = {};
    for (const rr of r2.slice(5)) { const k = rr && names[String(rr[0] || '').toLowerCase()]; if (!k) continue; if (typeof rr[1] === 'number') vals['lr_' + k + '_L'] = rr[1]; if (typeof rr[2] === 'number') vals['lr_' + k + '_R'] = rr[2]; }
    if (Object.keys(vals).length) lr = { date: xlDate(r2[2] && r2[2][1]), values: vals };
  }
  return { cols: cols.filter((c) => Object.keys(c.values).length), lr };
}
export async function saveSheetImport(cols, lr) {
  let n = 0;
  for (const c of cols) { const id = 'tape:' + c.date; const old = getRec(id); await putRec({ id, type: 'tape', date: c.date, data: { ...(old ? old.data : {}), ...c.values } }); n++; }
  if (lr && lr.date) { const id = 'tape:' + lr.date; const old = getRec(id); await putRec({ id, type: 'tape', date: lr.date, data: { ...(old ? old.data : {}), ...lr.values } }); n++; }
  return n;
}
export async function exportExcel(recsByType, tapeFieldsOrder) {
  const X = await loadXLSX();
  const wb = X.utils.book_new();
  for (const [name, rows] of Object.entries(recsByType)) { if (rows.length) X.utils.book_append_sheet(wb, X.utils.json_to_sheet(rows), name.slice(0, 31)); }
  X.writeFile(wb, `catatan-tubuhku-${isoDate(new Date())}.xlsx`);
}

// ================= Akun merek (OAuth lewat Cloudflare Worker) =================
export const PROVIDERS = {
  fitbit: { name: 'Fitbit / Google Pixel Watch', data: 'Langkah, tidur, nadi istirahat, HRV, SpO2, berat', auth: 'https://www.fitbit.com/oauth2/authorize', scope: 'activity heartrate sleep weight oxygen_saturation cardio_fitness profile', pkce: true },
  oura: { name: 'Oura', data: 'Tidur, HRV, suhu kulit, nadi istirahat, langkah', auth: 'https://cloud.ouraring.com/oauth/authorize', scope: 'daily heartrate personal workout spo2' },
  whoop: { name: 'WHOOP', data: 'Pemulihan, tidur, HRV, SpO2, suhu kulit', auth: 'https://api.prod.whoop.com/oauth/oauth2/auth', scope: 'read:recovery read:sleep read:cycles read:workout read:body_measurement offline' },
  withings: { name: 'Withings', data: 'Timbangan, tensimeter, jam, termometer', auth: 'https://account.withings.com/oauth2_user/authorize2', scope: 'user.metrics,user.activity' },
  polar: { name: 'Polar', data: 'Olahraga, nadi, kalori', auth: 'https://flow.polar.com/oauth2/authorization', scope: 'accesslink.read_all' },
  strava: { name: 'Strava (Garmin, Coros, Amazfit, Huawei, Suunto, dll.)', data: 'Olahraga: jenis, durasi, jarak, nadi', auth: 'https://www.strava.com/oauth/authorize', scope: 'read,activity:read_all' },
};
const redirectUri = () => location.origin + location.pathname;
async function pkcePair() {
  const v = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' }[c]));
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v));
  const c = btoa(String.fromCharCode(...new Uint8Array(h))).replace(/[+/=]/g, (x) => ({ '+': '-', '/': '_', '=': '' }[x]));
  return { v, c };
}
export async function startOAuth(provider, clientId) {
  const p = PROVIDERS[provider];
  const state = provider + '.' + uid();
  const u = new URL(p.auth);
  u.searchParams.set('response_type', 'code'); u.searchParams.set('client_id', clientId); u.searchParams.set('redirect_uri', redirectUri());
  u.searchParams.set('scope', p.scope); u.searchParams.set('state', state);
  if (provider === 'strava') u.searchParams.set('approval_prompt', 'auto');
  const pend = { state, provider };
  if (p.pkce) { const { v, c } = await pkcePair(); pend.verifier = v; u.searchParams.set('code_challenge', c); u.searchParams.set('code_challenge_method', 'S256'); }
  sessionStorage.setItem('oauthPending', JSON.stringify(pend));
  location.href = u.toString();
}
async function workerCall(workerUrl, path, body) {
  const r = await fetch(workerUrl.replace(/\/$/, '') + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Worker menjawab ' + r.status);
  return j;
}
export async function finishOAuth(workerUrl, code, state) {
  const pend = JSON.parse(sessionStorage.getItem('oauthPending') || '{}');
  if (!pend.state || pend.state !== state) throw new Error('Status login tidak cocok, ulangi.');
  sessionStorage.removeItem('oauthPending');
  const tok = await workerCall(workerUrl, '/token', { provider: pend.provider, code, redirect_uri: redirectUri(), code_verifier: pend.verifier });
  return { provider: pend.provider, token: normalizeToken(tok) };
}
const normalizeToken = (t) => ({ access: t.access_token, refresh: t.refresh_token, exp: Date.now() + ((t.expires_in || 3600) - 60) * 1000, user: t.user_id || (t.athlete && t.athlete.id) || t.x_user_id || null });
async function ensureToken(workerUrl, provider, tok, save) {
  if (tok.exp > Date.now()) return tok;
  const t = normalizeToken(await workerCall(workerUrl, '/refresh', { provider, refresh_token: tok.refresh }));
  if (!t.refresh) t.refresh = tok.refresh;
  if (!t.user) t.user = tok.user;
  await save(t); return t;
}
async function api(workerUrl, provider, tok, url, opt = {}) {
  const j = await workerCall(workerUrl, '/proxy', { provider, url, method: opt.method || 'GET', body: opt.body || null, form: opt.form || null, access_token: tok.access });
  return j;
}
const ymd = (d) => isoDate(d);
const daysAgo = (n) => new Date(Date.now() - n * 864e5);

// Tarik data N hari terakhir dari satu merek. Endpoint perlu dicek ulang saat pemasangan karena API merek bisa berubah.
export async function pullProvider(workerUrl, provider, tok, save, days = 14) {
  tok = await ensureToken(workerUrl, provider, tok, save);
  const s = daysAgo(days), e = new Date();
  let n = 0;
  if (provider === 'fitbit') {
    const base = 'https://api.fitbit.com';
    const steps = await api(workerUrl, provider, tok, `${base}/1/user/-/activities/steps/date/${ymd(s)}/${ymd(e)}.json`);
    for (const x of steps['activities-steps'] || []) { await addDev('fitbit', x.dateTime, { langkah: +x.value }); n++; }
    const hr = await api(workerUrl, provider, tok, `${base}/1/user/-/activities/heart/date/${ymd(s)}/${ymd(e)}.json`);
    for (const x of hr['activities-heart'] || []) if (x.value && x.value.restingHeartRate) await addDev('fitbit', x.dateTime, { nadiIstirahat: x.value.restingHeartRate });
    const sl = await api(workerUrl, provider, tok, `${base}/1.2/user/-/sleep/date/${ymd(s)}/${ymd(e)}.json`);
    for (const x of (sl.sleep || []).filter((z) => z.isMainSleep)) { const sm = (x.levels && x.levels.summary) || {}; await addDev('fitbit', x.dateOfSleep, { tidur: x.minutesAsleep / 60, tidurDalam: sm.deep ? sm.deep.minutes : null, tidurREM: sm.rem ? sm.rem.minutes : null }); }
    const hrv = await api(workerUrl, provider, tok, `${base}/1/user/-/hrv/date/${ymd(s)}/${ymd(e)}.json`);
    for (const x of hrv.hrv || []) if (x.value) await addDev('fitbit', x.dateTime, { hrv: x.value.dailyRmssd });
    const sp = await api(workerUrl, provider, tok, `${base}/1/user/-/spo2/date/${ymd(s)}/${ymd(e)}.json`);
    for (const x of Array.isArray(sp) ? sp : []) if (x.value) await addDev('fitbit', x.dateTime, { spo2: x.value.avg });
    const wt = await api(workerUrl, provider, tok, `${base}/1/user/-/body/log/weight/date/${ymd(daysAgo(Math.min(days, 30)))}/${ymd(e)}.json`);
    for (const x of wt.weight || []) await addDev('fitbit', x.date, { berat: x.weight, lemak: x.fat || null });
  }
  if (provider === 'oura') {
    const q = `start_date=${ymd(s)}&end_date=${ymd(e)}`; const base = 'https://api.ouraring.com/v2/usercollection';
    const act = await api(workerUrl, provider, tok, `${base}/daily_activity?${q}`);
    for (const x of act.data || []) { await addDev('oura', x.day, { langkah: x.steps, kalori: x.active_calories, menitAktif: Math.round(((x.high_activity_time || 0) + (x.medium_activity_time || 0)) / 60) }); n++; }
    const sl = await api(workerUrl, provider, tok, `${base}/sleep?${q}`);
    for (const x of (sl.data || []).filter((z) => z.type === 'long_sleep')) await addDev('oura', x.day, { tidur: x.total_sleep_duration / 3600, tidurDalam: x.deep_sleep_duration / 60, tidurREM: x.rem_sleep_duration / 60, hrv: x.average_hrv, nadiIstirahat: x.lowest_heart_rate });
    const rd = await api(workerUrl, provider, tok, `${base}/daily_readiness?${q}`);
    for (const x of rd.data || []) if (x.temperature_deviation != null) await addDev('oura', x.day, { suhuKulit: x.temperature_deviation });
    const sp = await api(workerUrl, provider, tok, `${base}/daily_spo2?${q}`);
    for (const x of sp.data || []) if (x.spo2_percentage) await addDev('oura', x.day, { spo2: x.spo2_percentage.average });
  }
  if (provider === 'whoop') {
    const base = 'https://api.prod.whoop.com/developer/v2'; const q = `start=${s.toISOString()}&end=${e.toISOString()}&limit=25`;
    const rec = await api(workerUrl, provider, tok, `${base}/recovery?${q}`);
    for (const x of rec.records || []) if (x.score) { await addDev('whoop', x.created_at.slice(0, 10), { nadiIstirahat: x.score.resting_heart_rate, hrv: x.score.hrv_rmssd_milli, spo2: x.score.spo2_percentage, suhuKulitAbs: null }); n++; }
    const sl = await api(workerUrl, provider, tok, `${base}/activity/sleep?${q}`);
    for (const x of (sl.records || []).filter((z) => !z.nap && z.score)) { const st = x.score.stage_summary || {}; await addDev('whoop', x.end.slice(0, 10), { tidur: ((st.total_in_bed_time_milli || 0) - (st.total_awake_time_milli || 0)) / 3600000, tidurDalam: (st.total_slow_wave_sleep_time_milli || 0) / 60000, tidurREM: (st.total_rem_sleep_time_milli || 0) / 60000 }); }
  }
  if (provider === 'withings') {
    const j = await api(workerUrl, provider, tok, 'https://wbsapi.withings.net/measure', { method: 'POST', form: { action: 'getmeas', meastypes: '1,6,76,77,88,9,10,11,54', category: '1', startdate: Math.floor(s / 1000), enddate: Math.floor(e / 1000) } });
    for (const g of (j.body && j.body.measuregrps) || []) {
      const date = isoDate(new Date(g.date * 1000)); const m = {};
      for (const x of g.measures) m[x.type] = x.value * Math.pow(10, x.unit);
      if (m[1] || m[6]) await addScale('withings', date, { berat: m[1] ? +m[1].toFixed(2) : undefined, lemak: m[6] ? +m[6].toFixed(1) : undefined, massaOtot: m[76] ? +m[76].toFixed(1) : undefined, tulang: m[88] ? +m[88].toFixed(2) : undefined });
      if (m[10] && m[9]) await addHealthMeasure('Withings', date, { sbp: Math.round(m[10]), dbp: Math.round(m[9]), nadi: m[11] ? Math.round(m[11]) : '' });
      if (m[54]) await addDev('withings', date, { spo2: m[54] });
      n++;
    }
    const a = await api(workerUrl, provider, tok, 'https://wbsapi.withings.net/v2/measure', { method: 'POST', form: { action: 'getactivity', startdateymd: ymd(s), enddateymd: ymd(e) } });
    for (const x of (a.body && a.body.activities) || []) await addDev('withings', x.date, { langkah: x.steps, kalori: x.calories });
  }
  if (provider === 'polar') {
    const list = await api(workerUrl, provider, tok, 'https://www.polaraccesslink.com/v3/exercises');
    for (const x of Array.isArray(list) ? list : []) {
      const dm = /PT(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?/.exec(x.duration || '') || [];
      await addWorkout('polar', x.id, (x.start_time || '').slice(0, 10), { sport: x.sport || x.detailed_sport_info, durMin: (+dm[1] || 0) * 60 + (+dm[2] || 0), distKm: x.distance ? +(x.distance / 1000).toFixed(2) : null, kcal: x.calories, avgHr: x.heart_rate ? x.heart_rate.average : null });
      n++;
    }
  }
  if (provider === 'strava') {
    const list = await api(workerUrl, provider, tok, `https://www.strava.com/api/v3/athlete/activities?after=${Math.floor(s / 1000)}&per_page=100`);
    for (const x of Array.isArray(list) ? list : []) {
      await addWorkout('strava', x.id, (x.start_date_local || '').slice(0, 10), { sport: x.sport_type || x.type, durMin: Math.round((x.moving_time || 0) / 60), distKm: +(x.distance / 1000).toFixed(2), avgHr: x.average_heartrate ? Math.round(x.average_heartrate) : null, kcal: x.kilojoules ? Math.round(x.kilojoules / 4.184) : null, name: x.name });
      n++;
    }
  }
  return n;
}
