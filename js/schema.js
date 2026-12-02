// Definisi semua isian. Satu tempat untuk form, grafik, impor, dan laporan.
import { TAPE } from './tape-data.js';

// f(key, label, unit, extra)
const f = (k, label, unit = '', x = {}) => ({ k, label, unit, type: 'number', ...x });
const sel = (k, label, opts, x = {}) => ({ k, label, type: 'select', opts, ...x });
const txt = (k, label, x = {}) => ({ k, label, type: 'text', ...x });
const area = (k, label, x = {}) => ({ k, label, type: 'textarea', ...x });
const chk = (k, label, x = {}) => ({ k, label, type: 'check', ...x });
const scale5 = (k, label, lo, hi) => ({ k, label, type: 'scale', min: 1, max: 5, lo, hi });

export const DAILY = [
  { group: 'Tubuh', fields: [f('berat', 'Berat badan', 'kg', { step: 0.1 })] },
  { group: 'Minum dan makan', fields: [
    f('air', 'Air minum', 'gelas', { step: 1, hint: '1 gelas = 250 ml' }),
    f('sayur', 'Sayur dan buah', 'porsi', { step: 1 }),
    f('kafein', 'Kopi/teh berkafein', 'gelas', { step: 1 }),
    f('gulaTambahan', 'Minuman/jajanan manis', 'kali', { step: 1 }),
    sel('makanTeratur', 'Pola makan', ['Teratur', 'Berlebih', 'Kurang', 'Puasa']),
  ]},
  { group: 'Gerak', fields: [
    f('langkah', 'Langkah', 'langkah', { step: 100 }),
    f('menitAktif', 'Olahraga sedang-berat', 'menit', { step: 5 }),
    chk('latihanOtot', 'Latihan kekuatan otot hari ini'),
    txt('olahraga', 'Jenis olahraga', { placeholder: 'Misalnya: jalan cepat, gym' }),
  ]},
  { group: 'Tidur', fields: [
    f('tidur', 'Lama tidur', 'jam', { step: 0.25 }),
    scale5('kualitasTidur', 'Kualitas tidur', 'Buruk', 'Nyenyak'),
  ]},
  { group: 'Perasaan', fields: [
    scale5('mood', 'Mood', 'Buruk', 'Sangat baik'),
    scale5('energi', 'Energi', 'Lemas', 'Bertenaga'),
    scale5('stres', 'Stres', 'Santai', 'Sangat stres'),
  ]},
  { group: 'Kebiasaan lain', fields: [
    f('rokok', 'Rokok', 'batang', { step: 1 }),
    f('alkohol', 'Alkohol', 'unit', { step: 1 }),
    area('catatan', 'Catatan hari ini'),
  ]},
];

// Data yang biasanya datang dari jam/cincin/gelang
export const DEVICE_FIELDS = [
  f('langkah', 'Langkah', 'langkah'), f('menitAktif', 'Menit aktif', 'menit'), f('kalori', 'Kalori aktif', 'kkal'),
  f('tidur', 'Lama tidur', 'jam'), f('tidurDalam', 'Tidur dalam', 'menit'), f('tidurREM', 'Tidur REM', 'menit'),
  f('nadiIstirahat', 'Nadi istirahat', 'bpm'), f('hrv', 'HRV', 'ms'), f('spo2', 'SpO2', '%'),
  f('suhuKulit', 'Suhu kulit (selisih)', '°C'), f('vo2max', 'VO2max', 'ml/kg/mnt'),
  f('berat', 'Berat badan', 'kg'), f('lemak', 'Lemak tubuh', '%'), f('sbp', 'Sistolik', 'mmHg'), f('dbp', 'Diastolik', 'mmHg'),
  f('gds', 'Gula darah', 'mg/dL'), f('air', 'Air minum', 'gelas'),
];

export const SCALE = [
  { group: '19 angka timbangan', fields: [
    f('berat', 'Berat badan', 'kg', { step: 0.1 }),
    f('imt', 'IMT (dari timbangan)', 'kg/m²', { step: 0.1, hint: 'Boleh kosong, dihitung otomatis dari tinggi' }),
    f('lemak', 'Lemak tubuh', '%', { step: 0.1 }),
    f('massaLemak', 'Massa lemak', 'kg', { step: 0.1 }),
    f('lemakSubkutan', 'Lemak subkutan', '%', { step: 0.1 }),
    f('visceral', 'Lemak visceral', 'indeks', { step: 0.5 }),
    f('air', 'Air tubuh', '%', { step: 0.1 }),
    f('massaOtot', 'Massa otot', 'kg', { step: 0.1 }),
    f('ototRangka', 'Otot rangka', '%', { step: 0.1 }),
    f('massaOtotRangka', 'Massa otot rangka', 'kg', { step: 0.1 }),
    f('bebasLemak', 'Massa bebas lemak', 'kg', { step: 0.1 }),
    f('tulang', 'Massa tulang', 'kg', { step: 0.1 }),
    f('protein', 'Protein', '%', { step: 0.1 }),
    f('bmr', 'BMR', 'kkal', { step: 1 }),
    f('usiaTubuh', 'Usia tubuh', 'tahun', { step: 1 }),
    f('beratStandar', 'Berat standar', 'kg', { step: 0.1 }),
    f('kontrolBerat', 'Kontrol berat', 'kg', { step: 0.1 }),
    f('kontrolLemak', 'Kontrol lemak', 'kg', { step: 0.1 }),
    f('skorTubuh', 'Skor tubuh', 'poin', { step: 1 }),
  ]},
  { group: 'Per segmen (jika ada)', collapsed: true, fields: [
    f('segOtotLenKa', 'Otot lengan kanan', 'kg', { step: 0.01 }), f('segOtotLenKi', 'Otot lengan kiri', 'kg', { step: 0.01 }),
    f('segOtotKakKa', 'Otot kaki kanan', 'kg', { step: 0.01 }), f('segOtotKakKi', 'Otot kaki kiri', 'kg', { step: 0.01 }),
    f('segOtotBadan', 'Otot batang tubuh', 'kg', { step: 0.01 }),
    f('segLemLenKa', 'Lemak lengan kanan', 'kg', { step: 0.01 }), f('segLemLenKi', 'Lemak lengan kiri', 'kg', { step: 0.01 }),
    f('segLemKakKa', 'Lemak kaki kanan', 'kg', { step: 0.01 }), f('segLemKakKi', 'Lemak kaki kiri', 'kg', { step: 0.01 }),
    f('segLemBadan', 'Lemak batang tubuh', 'kg', { step: 0.01 }),
  ]},
  { group: 'Kondisi saat menimbang', fields: [
    { k: 'jam', label: 'Jam', type: 'time' },
    sel('makan', 'Makan/minum', ['Belum makan/minum', 'Sudah minum', 'Sudah makan']),
    sel('setelahOlahraga', 'Olahraga', ['Belum olahraga', 'Sesudah olahraga']),
    sel('bak', 'Buang air kecil', ['Sudah', 'Belum']),
  ]},
];

// Kiri-kanan: 13 bagian
export const LR_PARTS = [
  ['lenganAtas', 'Lengan atas'], ['bisepSantai', 'Bisep santai'], ['bisepKencang', 'Bisep kencang'], ['atasSiku', 'Atas siku'],
  ['lenganBawah', 'Lengan bawah'], ['pergTangan', 'Pergelangan tangan'], ['pahaAtas', 'Paha atas'], ['pahaTengah', 'Paha tengah'],
  ['pahaBawah', 'Paha bawah'], ['lutut', 'Lutut'], ['betis', 'Betis'], ['bawahBetis', 'Bawah betis'], ['pergKaki', 'Pergelangan kaki'],
];

export const TAPE_FIELDS = TAPE.map(([k, group, label, how, unit]) => ({ k, group, label, how, unit, type: 'number', step: unit === 'mm' ? 1 : 0.1 }));
export const TAPE_GROUPS = [...new Set(TAPE.map((t) => t[1]))];

export const HEALTH = [
  { group: 'Tekanan darah dan nadi', fields: [
    f('sbp', 'Sistolik', 'mmHg', { step: 1 }), f('dbp', 'Diastolik', 'mmHg', { step: 1 }), f('nadi', 'Nadi istirahat', 'bpm', { step: 1 }),
    sel('lengan', 'Lengan', ['Kiri', 'Kanan']), sel('posisi', 'Posisi', ['Duduk', 'Berbaring', 'Berdiri']),
  ]},
  { group: 'Gula darah', fields: [
    f('gdp', 'Gula darah puasa', 'mg/dL', { step: 1 }), f('gd2pp', 'Gula 2 jam setelah makan / TTGO', 'mg/dL', { step: 1 }),
    f('gds', 'Gula darah sewaktu', 'mg/dL', { step: 1 }), f('hba1c', 'HbA1c', '%', { step: 0.1 }),
  ]},
  { group: 'Lemak darah dan asam urat', fields: [
    f('kolTotal', 'Kolesterol total', 'mg/dL', { step: 1 }), f('ldl', 'LDL', 'mg/dL', { step: 1 }), f('hdl', 'HDL', 'mg/dL', { step: 1 }),
    f('tg', 'Trigliserida', 'mg/dL', { step: 1 }), f('asamUrat', 'Asam urat', 'mg/dL', { step: 0.1 }),
  ]},
  { group: 'Lainnya', fields: [
    f('spo2', 'Saturasi oksigen (SpO2)', '%', { step: 1 }), f('suhu', 'Suhu badan', '°C', { step: 0.1 }),
    txt('tempat', 'Tempat cek', { placeholder: 'Rumah, apotek, klinik' }), area('catatan', 'Catatan'),
  ]},
];

// MCU: 23 kelompok. [key, nama, satuan, rujukanBawah, rujukanAtas, tipe]
const L = (k, label, unit, lo, hi, x = {}) => ({ k, label, unit, lo, hi, type: 'lab', ...x });
const T = (k, label, opts) => ({ k, label, type: opts ? 'select' : 'text', opts });
export const MCU = [
  { group: 'Tanda vital', items: [L('sbp', 'Sistolik', 'mmHg', 90, 129), L('dbp', 'Diastolik', 'mmHg', 60, 84), L('nadi', 'Nadi', 'bpm', 60, 100), L('suhu', 'Suhu', '°C', 36.1, 37.2), L('rr', 'Napas', 'x/menit', 12, 20), L('spo2', 'SpO2', '%', 95, 100)] },
  { group: 'Antropometri', items: [L('tb', 'Tinggi badan', 'cm'), L('bb', 'Berat badan', 'kg'), L('lp', 'Lingkar perut', 'cm')] },
  { group: 'Hematologi', items: [L('hb', 'Hemoglobin', 'g/dL', 13, 17), L('ht', 'Hematokrit', '%', 40, 52), L('leuko', 'Leukosit', 'ribu/µL', 4, 11), L('trombo', 'Trombosit', 'ribu/µL', 150, 450), L('eritro', 'Eritrosit', 'juta/µL', 4.5, 5.9), L('led', 'LED', 'mm/jam', 0, 15), L('mcv', 'MCV', 'fL', 80, 100), L('mch', 'MCH', 'pg', 27, 33), L('mchc', 'MCHC', 'g/dL', 32, 36), L('eos', 'Eosinofil', '%', 1, 4), L('baso', 'Basofil', '%', 0, 1), L('neu', 'Neutrofil', '%', 50, 70), L('lim', 'Limfosit', '%', 20, 40), L('mono', 'Monosit', '%', 2, 8)] },
  { group: 'Gula darah', items: [L('gdp', 'Gula darah puasa', 'mg/dL', 70, 99), L('gd2pp', 'Gula 2 jam PP', 'mg/dL', 70, 139), L('hba1c', 'HbA1c', '%', 4, 5.6)] },
  { group: 'Lemak darah', items: [L('kolTotal', 'Kolesterol total', 'mg/dL', 0, 199), L('ldl', 'LDL', 'mg/dL', 0, 99), L('hdl', 'HDL', 'mg/dL', 40, 200), L('tg', 'Trigliserida', 'mg/dL', 0, 149)] },
  { group: 'Fungsi hati', items: [L('sgot', 'SGOT / AST', 'U/L', 0, 40), L('sgpt', 'SGPT / ALT', 'U/L', 0, 41), L('ggt', 'Gamma GT', 'U/L', 0, 61), L('alp', 'Alkali fosfatase', 'U/L', 40, 129), L('bilTot', 'Bilirubin total', 'mg/dL', 0.1, 1.2), L('bilDir', 'Bilirubin direk', 'mg/dL', 0, 0.3), L('albumin', 'Albumin', 'g/dL', 3.5, 5.2)] },
  { group: 'Fungsi ginjal', items: [L('ureum', 'Ureum', 'mg/dL', 15, 40), L('bun', 'BUN', 'mg/dL', 7, 20), L('kreatinin', 'Kreatinin', 'mg/dL', 0.7, 1.3), L('egfr', 'eGFR (dari lab)', 'mL/mnt/1,73m²', 90, 200), L('asamUrat', 'Asam urat', 'mg/dL', 3.4, 7)] },
  { group: 'Urin', items: [T('urinWarna', 'Warna'), T('urinProtein', 'Protein', ['Negatif', 'Trace', '+1', '+2', '+3']), T('urinGlukosa', 'Glukosa', ['Negatif', 'Trace', '+1', '+2', '+3']), T('urinLeuko', 'Leukosit', ['Negatif', '+1', '+2', '+3']), T('urinEri', 'Eritrosit/darah', ['Negatif', '+1', '+2', '+3']), L('urinBJ', 'Berat jenis', '', 1.005, 1.03), L('urinPH', 'pH', '', 4.5, 8), L('acr', 'Albumin/kreatinin urin (ACR)', 'mg/g', 0, 29)] },
  { group: 'Tiroid', items: [L('tsh', 'TSH', 'µIU/mL', 0.27, 4.2), L('ft4', 'FT4', 'ng/dL', 0.93, 1.7)] },
  { group: 'Elektrolit', items: [L('na', 'Natrium', 'mmol/L', 135, 145), L('k', 'Kalium', 'mmol/L', 3.5, 5.1), L('cl', 'Klorida', 'mmol/L', 98, 107)] },
  { group: 'Hepatitis dan infeksi', items: [T('hbsag', 'HBsAg', ['Non-reaktif', 'Reaktif']), L('antiHbs', 'Anti-HBs', 'mIU/mL', 10, 1000), T('antiHcv', 'Anti-HCV', ['Non-reaktif', 'Reaktif']), T('vdrl', 'VDRL/TPHA', ['Non-reaktif', 'Reaktif'])] },
  { group: 'Penanda tumor', items: [L('psa', 'PSA', 'ng/mL', 0, 4), L('cea', 'CEA', 'ng/mL', 0, 5), L('afp', 'AFP', 'ng/mL', 0, 8)] },
  { group: 'Vitamin dan mineral', items: [L('vitD', 'Vitamin D (25-OH)', 'ng/mL', 30, 100), L('ferritin', 'Feritin', 'ng/mL', 30, 400), L('b12', 'Vitamin B12', 'pg/mL', 200, 900)] },
  { group: 'Jantung', items: [T('ekg', 'EKG', ['Normal', 'Tidak normal ringan', 'Tidak normal']), T('treadmill', 'Treadmill test', ['Negatif (normal)', 'Positif', 'Tidak dilakukan']), T('echo', 'Ekokardiografi')] },
  { group: 'Paru', items: [L('fev1', 'FEV1 (% prediksi)', '%', 80, 150), L('fvc', 'FVC (% prediksi)', '%', 80, 150), L('fev1fvc', 'FEV1/FVC', 'rasio', 0.7, 1), T('rontgen', 'Rontgen dada', ['Normal', 'Ada kelainan'])] },
  { group: 'Mata', items: [T('visusKa', 'Visus kanan (mis. 6/6)'), T('visusKi', 'Visus kiri'), T('butaWarna', 'Buta warna (Ishihara)', ['Normal', 'Parsial', 'Total']), L('tio', 'Tekanan bola mata', 'mmHg', 10, 21)] },
  { group: 'Pendengaran', items: [L('audioKa', 'Ambang dengar kanan', 'dB', 0, 19), L('audioKi', 'Ambang dengar kiri', 'dB', 0, 19)] },
  { group: 'Gigi dan mulut', items: [T('gigi', 'Hasil pemeriksaan gigi')] },
  { group: 'USG', items: [T('usgAbdomen', 'USG abdomen/hati'), T('usgLain', 'USG lain')] },
  { group: 'Feses', items: [T('feses', 'Hasil feses rutin')] },
  { group: 'Pemeriksaan fisik dokter', items: [T('fisik', 'Temuan pemeriksaan fisik')] },
  { group: 'Kesimpulan dan saran dokter', items: [T('kesimpulan', 'Kesimpulan', ['Fit', 'Fit dengan catatan', 'Unfit sementara', 'Unfit']), T('saran', 'Saran dokter')] },
  { group: 'Pemeriksaan lain', custom: true, items: [] },
];
export const MCU_ITEMS = MCU.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group })));

export const FITNESS = [
  { group: 'Kekuatan', fields: [
    f('gripKa', 'Kekuatan genggam kanan', 'kg', { step: 0.5 }), f('gripKi', 'Kekuatan genggam kiri', 'kg', { step: 0.5 }),
    f('pushup', 'Push-up maksimal', 'kali', { step: 1 }), f('situp', 'Sit-up 1 menit', 'kali', { step: 1 }),
    f('squat', 'Squat 1 menit', 'kali', { step: 1 }), f('plank', 'Plank', 'detik', { step: 5 }),
    f('kursi30', 'Duduk-berdiri 30 detik', 'kali', { step: 1 }),
  ]},
  { group: 'Kelenturan dan keseimbangan', fields: [
    f('sitReach', 'Sit and reach', 'cm', { step: 0.5 }), f('satuKaki', 'Berdiri satu kaki (mata terbuka)', 'detik', { step: 1 }),
  ]},
  { group: 'Daya tahan jantung-paru', fields: [
    f('lari2km', 'Lari 2 km', 'menit', { step: 0.1 }), f('cooper', 'Tes Cooper 12 menit', 'meter', { step: 10 }),
    f('nadiPulih', 'Nadi 1 menit setelah tes', 'bpm', { step: 1 }), f('vo2max', 'VO2max', 'ml/kg/mnt', { step: 0.1 }),
  ]},
  { group: 'Catatan', fields: [area('catatan', 'Catatan tes')] },
];

export const SICK = [
  { group: 'Keluhan', fields: [
    sel('jenis', 'Jenis', ['Sakit', 'Cedera']), txt('nama', 'Nama sakit/cedera', { placeholder: 'Misalnya: flu, keseleo lutut kanan' }),
    txt('bagian', 'Bagian tubuh'), { k: 'selesai', label: 'Tanggal sembuh', type: 'date' },
    { k: 'tingkat', label: 'Tingkat nyeri/berat', type: 'range', min: 0, max: 10 },
    txt('gejala', 'Gejala'), txt('obat', 'Obat/penanganan'), sel('dokter', 'Ke dokter?', ['Tidak', 'Ya']),
    sel('status', 'Status', ['Masih sakit', 'Membaik', 'Sembuh']), area('catatan', 'Catatan'),
  ]},
];

export const PROFILE = [
  { group: 'Profil', fields: [
    txt('nama', 'Nama'), { k: 'lahir', label: 'Tanggal lahir', type: 'date' }, sel('jk', 'Jenis kelamin', ['Pria', 'Wanita']),
    f('tinggi', 'Tinggi badan', 'cm', { step: 0.1 }),
    sel('aktivitas', 'Tingkat aktivitas', ['Jarang bergerak', 'Ringan (olahraga 1–3x/minggu)', 'Sedang (3–5x/minggu)', 'Berat (6–7x/minggu)', 'Atlet']),
  ]},
  { group: 'Profil medis', fields: [
    sel('golDarah', 'Golongan darah', ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Belum tahu']),
    txt('alergi', 'Alergi'), area('riwayat', 'Riwayat penyakit dan operasi'), area('keluarga', 'Riwayat penyakit keluarga'),
    txt('obatRutin', 'Obat rutin dari dokter'), txt('vaksin', 'Vaksinasi'), sel('rokokStatus', 'Status merokok', ['Tidak pernah', 'Mantan perokok', 'Perokok']),
    txt('dokter', 'Dokter/faskes langganan'), txt('kontak', 'Kontak darurat (nama · nomor)'),
  ]},
];

export const TYPE_LABEL = { daily: 'Harian', scale: 'Timbangan', tape: 'Ukuran pita', health: 'Cek kesehatan', mcu: 'MCU', fitness: 'Kebugaran', photo: 'Foto', sick: 'Sakit/cedera', dev: 'Perangkat', workout: 'Olahraga' };

// Semua metrik angka yang bisa digambar di grafik
export function chartMetrics() {
  const out = [];
  const add = (type, k, label, unit, group) => out.push({ id: type + '.' + k, type, k, label, unit, group });
  DAILY.forEach((g) => g.fields.filter((x) => x.type === 'number' || x.type === 'scale').forEach((x) => add('daily', x.k, x.label, x.unit || 'skor', 'Harian')));
  DEVICE_FIELDS.forEach((x) => add('dev', x.k, x.label, x.unit, 'Dari perangkat'));
  SCALE.forEach((g) => g.fields.filter((x) => x.type === 'number').forEach((x) => add('scale', x.k, x.label, x.unit, 'Timbangan')));
  TAPE_FIELDS.forEach((x) => add('tape', x.k, x.label, x.unit, 'Ukuran pita · ' + x.group));
  HEALTH.forEach((g) => g.fields.filter((x) => x.type === 'number').forEach((x) => add('health', x.k, x.label, x.unit, 'Cek kesehatan')));
  MCU_ITEMS.filter((x) => x.type === 'lab').forEach((x) => add('mcu', x.k, x.label, x.unit, 'MCU · ' + x.group));
  FITNESS.forEach((g) => g.fields.filter((x) => x.type === 'number').forEach((x) => add('fitness', x.k, x.label, x.unit, 'Kebugaran')));
  out.push({ id: 'calc.imt', type: 'calc', k: 'imt', label: 'IMT', unit: 'kg/m²', group: 'Hitungan' });
  out.push({ id: 'calc.whtr', type: 'calc', k: 'whtr', label: 'Rasio pinggang-tinggi', unit: '', group: 'Hitungan' });
  out.push({ id: 'calc.whr', type: 'calc', k: 'whr', label: 'Rasio pinggang-pinggul', unit: '', group: 'Hitungan' });
  out.push({ id: 'calc.navy', type: 'calc', k: 'navy', label: 'Lemak tubuh (rumus pita)', unit: '%', group: 'Hitungan' });
  return out;
}

export const DEFAULT_SETTINGS = {
  targets: { berat: null, air: 8, tidur: 7, langkah: 8000, menitMinggu: 150, ototHari: 2 },
  reminders: { scale: 7, tape: 28, fitness: 30, health: 90, mcu: 365, photo: 28 },
  hiddenTape: [],
  priority: {},
  autolock: 5,
  workerUrl: '',
  clients: {},
  oauth: {},
  devices: {},
};
