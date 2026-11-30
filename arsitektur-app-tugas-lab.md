# Arsitektur Aplikasi "Kirim Tugas" Realtime — Lab TJKT (Localhost/LAN)

Dokumen ini rancangan awal dulu ya Pak, sebelum masuk ke coding. Biar kita samain visi dulu, baru saya eksekusi kalau sudah oke.

## 1\. Gambaran Kebutuhan

Dari yang dijelaskan: aplikasi mirip chat, jalan di jaringan lokal lab (tanpa internet), siswa \& guru bisa saling kirim tugas/pesan secara realtime, pakai React di frontend, dan butuh database yang update langsung tanpa refresh.

Asumsi saya (koreksi kalau salah):

* Satu PC (biasanya PC guru/server lab) jadi "server", PC/laptop siswa lain akses lewat browser via IP lokal (misal `192.168.1.10:3000`).
* Tidak perlu internet — semua harus jalan murni di LAN/WiFi lab.
* Fitur inti: kirim pesan teks + lampiran file (tugas), lihat siapa yang online, riwayat chat/tugas tersimpan.
* User: guru (1) dan siswa (banyak), mungkin per kelas/kelompok.

## 2\. Rekomendasi Stack (dengan alasan)

|Layer|Pilihan|Kenapa|
|-|-|-|
|Frontend|**React + Vite**|Ringan, build cepat, cocok buat laptop lab yang spek-nya pas-pasan|
|Realtime|**Socket.IO**|Paling gampang buat "kirim \& langsung muncul" tanpa refresh, dan tetap jalan walau tanpa internet (asal 1 jaringan)|
|Backend|**Node.js + Express**|Satu bahasa (JS) dari depan sampai belakang, gampang di-maintain sendiri|
|Database|**SQLite (better-sqlite3)**|File lokal, gak butuh install server DB terpisah, tetap "realtime" karena dipadu Socket.IO, data tugas tetap tersimpan walau server restart|
|Upload file tugas|**Multer** (simpan ke folder `/uploads`)|Standar buat handle upload file di Express|

**Kenapa bukan Firebase Realtime DB / Firestore?** Karena butuh internet buat sync ke cloud Google — tidak cocok untuk lab tanpa internet. SQLite + Socket.IO sudah cukup "terasa realtime" karena broadcast pesan terjadi instan di jaringan lokal, dan data tetap persisten di file `.db`.

**Alternatif kalau mau lebih simpel lagi:** ganti SQLite dengan **lowdb** (database berbasis file JSON). Lebih gampang dibaca isinya (tinggal buka file), tapi kurang cocok kalau data \& jumlah siswa makin banyak. SQLite tetap saya rekomendasikan sebagai pilihan utama.

## 3\. Arsitektur (alur singkat)

```
\[Browser Siswa 1] ─┐
\[Browser Siswa 2] ─┼─ WiFi/LAN Lab ─► \[Server Node.js + Express + Socket.IO]
\[Browser Guru]    ─┘                         │
                                              ├─► SQLite (chat\_history, tugas, users)
                                              └─► /uploads (file tugas siswa)
```

* Server jalan di 1 komputer (`node server.js`), dengar di `0.0.0.0:3000`.
* Semua siswa buka browser, ketik alamat IP komputer server (misal `http://192.168.1.10:3000`).
* Saat ada yang kirim pesan/tugas → Socket.IO broadcast ke semua yang online → otomatis muncul di layar semua orang tanpa refresh.
* Data tetap disimpan ke SQLite, jadi kalau ada yang baru buka browser, riwayat chat/tugas tetap kelihatan (load dari DB pas pertama connect).

## 4\. Struktur Data (kasar)

**Tabel `users`**

* id, nama, role (`guru` / `siswa`), kelas

**Tabel `messages`**

* id, sender\_id, isi\_pesan, file\_path (nullable), timestamp, kelas/grup

**Tabel `tugas`** (kalau mau dipisah dari chat biasa)

* id, siswa\_id, judul\_tugas, file\_path, status (`terkirim`/`dinilai`), nilai, timestamp

## 5\. Struktur Folder Project

```
lab-tugas-app/
├── server/
│   ├── server.js          # Express + Socket.IO
│   ├── db.js               # koneksi \& schema SQLite
│   ├── uploads/             # file tugas tersimpan
│   └── package.json
└── client/
    ├── src/
    │   ├── App.jsx
    │   ├── components/
    │   │   ├── ChatRoom.jsx
    │   │   ├── UploadTugas.jsx
    │   │   └── DaftarOnline.jsx
    │   └── socket.js       # koneksi ke server socket
    └── package.json
```

## 6\. Fitur Bertahap (biar gak overwhelming)

1. **Tahap 1 — MVP:** login sederhana (pilih nama + role), kirim/terima pesan teks realtime, tampil daftar user online.
2. **Tahap 2:** upload file tugas + notifikasi realtime "siswa X kirim tugas".
3. **Tahap 3:** guru bisa kasih status/nilai ke tugas yang masuk, riwayat tersimpan per kelas.
4. **Tahap 4 (opsional):** buat grup per kelas/kelompok praktikum, biar chat gak campur semua kelas.

## 7\. Cara Menjalankan di Lab (rencana)

1. Server dijalankan dari 1 PC/laptop (PC guru), pastikan semua PC 1 jaringan WiFi/LAN yang sama.
2. Cek IP lokal PC server (`ipconfig` di Windows), misal `192.168.1.10`.
3. Siswa buka browser → ketik `http://192.168.1.10:3000`.
4. (Opsional) share IP via QR code biar siswa gampang scan pakai HP, mengingat siswa dominan pakai smartphone.

## 8\. Pertanyaan Sebelum Saya Mulai Coding

Pertanyaan Sebelum Saya Mulai Coding

Perlu login pakai username/password, atau cukup pilih nama dari daftar kelas? Tah perlu login tapi harus registrasi

Chat-nya global 1 ruangan buat semua, atau dipisah per kelas/kelompok? Dipisah kan berdasarkan kelas 

Format tugas yang dikirim: bebas semua jenis file, atau dibatasi (misal cuma pdf/docx/gambar)? Semua tapi batas limit per file hanya 100 mb

Mau saya buatkan tampilannya seperti apa — sederhana ala WhatsApp Web, atau lebih ke gaya dashboard guru-siswa? Ya seperti wa tapi tema hijau tua dan orange

