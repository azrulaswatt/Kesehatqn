# Catatan Tubuhku

Catatan tubuh dan kesehatan pribadi. Gratis di GitHub: tampilan di **GitHub Pages**, data di **repo privat** (terenkripsi). Bisa diinstal di HP/laptop, dipakai offline, dikunci PIN.

## Pasang (±10 menit)
1. **Repo tampilan (publik):** buat repo `catatan-tubuhku`, unggah semua isi folder ini (kecuali `worker/` boleh ikut). Settings → Pages → Deploy from branch → `main` / root. Alamat: `https://NAMAANDA.github.io/catatan-tubuhku/`.
   Repo ini tidak berisi data apa pun.
2. **Repo data (PRIVAT):** buat repo baru, mis. `catatan-tubuhku-data`, pilih **Private**, kosong.
3. **Token:** GitHub → Settings → Developer settings → Fine-grained tokens → Generate. Repository access: *Only select repositories* → repo data saja. Permissions: **Contents: Read and write**. Atur masa berlaku (maks. 1 tahun) dan catat tanggalnya.
4. Buka alamat Pages di HP → **Mulai baru** → buat PIN 6 angka → **simpan kode pemulihan** → isi `namaanda/catatan-tubuhku-data` dan token.
5. Pasang ke layar utama: Android/Chrome menu ⋮ → Instal aplikasi; iPhone/Safari Bagikan → Tambahkan ke Layar Utama.
6. Perangkat lain: Saya → Perangkat & sinkron → Tambah perangkat baru (QR), atau di perangkat baru pilih "Sambungkan" lalu tempel kode. Tetap perlu PIN.

## Keamanan
- Semua data dienkripsi AES-256-GCM di perangkat sebelum disimpan atau dikirim. Kunci dibungkus PIN (PBKDF2-SHA256, 600.000 putaran) dan kode pemulihan. Repo bocor pun isinya tidak terbaca tanpa PIN/kode.
- **Token GitHub tersimpan terenkripsi di perangkat**, tapi siapa pun yang memegang token bisa merusak/menghapus data repo (riwayat git menyimpan versi lama). Kode QR berisi token: jangan dibagikan.
- PIN 6 angka bisa ditebak bila perangkat dibobol dan dicoba offline. Kunci layar HP tetap penting. Untuk keamanan lebih, ganti PIN dan simpan kode pemulihan di tempat aman.
- HP hilang: cabut token di GitHub, buat token baru, sambungkan ulang perangkat lain, ganti PIN.
- Kode pemulihan hilang + PIN lupa = data tidak bisa dibuka siapa pun.

## Offline
Semua fitur jalan tanpa internet; catatan menunggu di perangkat dan dikirim saat online (Android: juga di latar belakang bila didukung; iPhone: saat aplikasi dibuka). Konflik digabung per catatan, yang terbaru dipakai, versi lama ada di riwayat git.

## Sambungan alat
- **Impor file** (paling pasti jalan): Apple Health export.zip, CSV (Samsung Health, timbangan, Takeout/Fitbit, Garmin, Huawei, Zepp), FIT/GPX/TCX, Excel Lembar Ukuran Badan.
- **Bluetooth langsung**: tensimeter, timbangan, timbangan komposisi, sabuk detak jantung, oksimeter, glukometer berstandar Bluetooth SIG. Chrome/Edge di Android/Windows/Mac. Tidak di iPhone. Belum diuji dengan alat nyata.
- **iPhone otomatis (Pintasan):** buat Pintasan: *Cari Sampel Kesehatan* (langkah, tidur, detak jantung istirahat, berat, dll., grup per hari) → susun *Kamus* `{"source":"apple-shortcut","date":"2026-12-02","data":{"langkah":8000,"tidur":7.2,"nadiIstirahat":58,"berat":70.1}}` → *Dapatkan Isi URL* `PUT https://api.github.com/repos/NAMAANDA/catatan-tubuhku-data/contents/inbox/NAMAFILE.json` dengan header `Authorization: Bearer TOKEN`, body JSON `{"message":"inbox","content":"<base64 dari kamus>"}`. Jadwalkan di Otomatisasi tiap malam. Aplikasi mengambil file inbox saat sinkron lalu menghapusnya. Catatan: isi inbox tidak terenkripsi selama menunggu; hanya angka kesehatan harian.
- **Akun merek (Fitbit, Oura, WHOOP, Withings, Polar, Strava):** butuh Worker gratis. `cd worker`, `npx wrangler deploy`, lalu `npx wrangler secret put FITBIT_ID` dst. untuk tiap merek yang dipakai. Ubah `ALLOWED_ORIGIN` di wrangler.toml. Daftarkan aplikasi developer di tiap merek dengan Redirect URI = alamat Pages. Isi alamat Worker dan Client ID di aplikasi. **Endpoint dan izin tiap merek belum diuji dan bisa berubah; cek dokumentasi resmi masing-masing.** Garmin, Coros, Amazfit, Huawei, Suunto: sambungkan jam ke Strava.

## Catatan penting
- Status adalah skrining berdasarkan patokan yang disebut di tiap baris, bukan diagnosis. Angka bertanda **[cek ulang]** belum diverifikasi ulang ke sumber primer (ambang lemak tubuh, FFMI, nadi, SpO2, asam urat, air tubuh, VO2max, dll.). Sebelum dipakai serius, cocokkan dengan dokter.
- Pembaca Excel dan pembuat QR dimuat dari cdnjs saat pertama dipakai (butuh internet sekali).
- Laporan PDF: tombol Buat PDF membuka dialog cetak; pilih "Simpan sebagai PDF".
- File ekspor Excel/CSV tidak terenkripsi.
