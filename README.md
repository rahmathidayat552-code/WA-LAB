# Aplikasi Kirim Tugas Realtime — Lab TJKT

Chat realtime ala WhatsApp buat lab, dipisah per kelas, bisa kirim tugas (file apa saja, maks 100MB). Jalan 100% lokal, tidak butuh internet.

## Struktur

```
lab-tugas-app/
├── server/     # Backend: Express + Socket.IO + SQLite
└── client/     # Frontend: React + Vite
```

## Cara Menjalankan (di komputer server, misal PC guru)

### 1. Install backend
```bash
cd server
npm install
npm start
```
Server jalan di `http://0.0.0.0:3000`. Biarkan terminal ini tetap terbuka.

### 2. Install frontend (buka terminal baru)
```bash
cd client
npm install
npm run dev
```
Frontend jalan di `http://0.0.0.0:5173`.

### 3. Cek IP lokal komputer server
- Windows: buka CMD, ketik `ipconfig`, lihat "IPv4 Address" (misal `192.168.1.10`)
- Linux/Mac: `ifconfig` atau `ip a`

### 4. Akses dari komputer/HP siswa
Buka browser, ketik:
```
http://192.168.1.10:5173
```
(ganti dengan IP komputer server tadi)

> Pastikan semua PC/HP terhubung ke WiFi/LAN yang sama dengan komputer server.

## Alur Pakai

1. Siswa & guru **daftar** dulu (nama, username, password, role, kelas).
2. **Login**, otomatis masuk ke ruang chat kelasnya.
3. Guru bisa **pindah-pindah kelas** lewat sidebar kiri. Siswa tetap di kelasnya sendiri.
4. Ketik pesan atau klip 📎 untuk kirim tugas (semua jenis file, maks 100MB).
5. Semua yang online di kelas yang sama langsung lihat pesan/tugas baru tanpa refresh.

## Kustomisasi Cepat

- **Ubah daftar kelas:** edit `server/kelas.config.js`
- **Ubah batas ukuran file:** cari `100 * 1024 * 1024` di `server/server.js` dan `client/src/components/UploadTugas.jsx`, ganti angkanya (dalam byte)
- **Ubah warna tema:** edit variabel di paling atas `client/src/index.css` (`--hijau-tua`, `--oranye`, dst)
- **Data tersimpan di:** `server/lab-tugas.db` (SQLite) dan file tugas di `server/uploads/`

## Catatan Teknis

- Kalau mau server nyala terus tanpa harus buka terminal terus, bisa pakai `pm2` (`npm install -g pm2` lalu `pm2 start server.js`).
- Kalau mau akses tanpa port `:5173` (misal langsung `http://192.168.1.10`), bisa build frontend (`npm run build` di folder client) lalu serve hasil `dist/`-nya lewat Express — tinggal bilang kalau mau saya bantu setup ini juga.
- Firewall Windows kadang blokir koneksi masuk pertama kali — kalau muncul notifikasi izin akses, pilih "Allow" untuk jaringan privat/lab.
