const express = require("express");
const http = require("http");
const path = require("path");
const fs = require("fs");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const multer = require("multer");
const { Server } = require("socket.io");
const webpush = require("web-push");

const db = require("./db");
const KELAS_LIST = require("./kelas.config");

// Setup Web Push
const publicVapidKey = "BIWIkB0NOxDwGdG1hdDQDB0O5gY4voi7zDzNz2w6-aLNJKJnhNlRIWmjNWAZgz2VleCDutRBlhlXSEmE0hq3XEw";
const privateVapidKey = "XcU693mODFL4b4DY8c_FVu8elrQcFpBD0lFanDqsb0g";
webpush.setVapidDetails("mailto:admin@wa-lab.local", publicVapidKey, privateVapidKey);

// Helper for sending Web Push (Broadcast)
const sendWebPush = (kelas, payload, excludeUserId) => {
  let query = "SELECT * FROM push_subscriptions WHERE kelas = ?";
  const params = [kelas];
  if (excludeUserId) {
    query += " AND user_id != ?";
    params.push(excludeUserId);
  }
  const subscriptions = db.prepare(query).all(...params);
  
  const promises = subscriptions.map((sub) => {
    const pushConfig = {
      endpoint: sub.endpoint,
      keys: { p256dh: sub.p256dh, auth: sub.auth },
    };
    return webpush.sendNotification(pushConfig, JSON.stringify(payload)).catch((err) => {
      if (err.statusCode === 404 || err.statusCode === 410) {
        db.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").run(sub.endpoint);
      }
    });
  });
  Promise.all(promises).catch(() => {});
};

// Helper for sending Web Push to a single user
const sendWebPushToUser = (userId, payload) => {
  const subscriptions = db.prepare("SELECT * FROM push_subscriptions WHERE user_id = ?").all(userId);
  const promises = subscriptions.map((sub) => {
    const pushConfig = {
      endpoint: sub.endpoint,
      keys: { p256dh: sub.p256dh, auth: sub.auth },
    };
    return webpush.sendNotification(pushConfig, JSON.stringify(payload)).catch((err) => {
      if (err.statusCode === 404 || err.statusCode === 410) {
        db.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").run(sub.endpoint);
      }
    });
  });
  Promise.all(promises).catch(() => {});
};

const getClassSettings = (kelas) => {
  const existing = db.prepare("SELECT * FROM class_settings WHERE kelas = ?").get(kelas);
  if (existing) return existing;
  const info = db.prepare("INSERT INTO class_settings (kelas, chat_paused, guru_only_chat, pinned_message_id) VALUES (?, 0, 0, NULL)").run(kelas);
  return db.prepare("SELECT * FROM class_settings WHERE id = ?").get(info.lastInsertRowid);
};

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" },
  maxHttpBufferSize: 1e8, // 100 MB, jaga-jaga kalau ada payload lewat socket
});

const PORT = process.env.PORT || 3000;
const UPLOAD_DIR = path.join(__dirname, "uploads");
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR);

app.use(cors());
app.use(express.json());
app.use("/uploads", express.static(UPLOAD_DIR));

// ---------- Upload tugas (tanpa batasan ukuran) ----------
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const unique = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, `${unique}${ext}`);
  },
});

const upload = multer({ storage });

app.post("/api/upload", (req, res) => {
  upload.single("file")(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: "Gagal upload file." });
    }
    if (!req.file) return res.status(400).json({ error: "Tidak ada file." });
    res.json({
      file_path: `/uploads/${req.file.filename}`,
      file_name: req.file.originalname,
      file_size: req.file.size,
    });
  });
});

// ---------- Daftar kelas ----------
app.get("/api/kelas", (req, res) => {
  res.json(KELAS_LIST);
});

app.get("/api/class-settings/:kelas", (req, res) => {
  const { kelas } = req.params;
  const settings = getClassSettings(kelas);
  res.json({
    kelas: settings.kelas,
    chat_paused: !!Number(settings.chat_paused),
    guru_only_chat: !!Number(settings.guru_only_chat),
    pinned_message_id: settings.pinned_message_id ? Number(settings.pinned_message_id) : null,
    updated_at: settings.updated_at,
  });
});

app.post("/api/class-settings/:kelas", (req, res) => {
  const { kelas } = req.params;
  const { chat_paused, guru_only_chat, pinned_message_id, user_id } = req.body || {};
  const user = db.prepare("SELECT role FROM users WHERE id = ?").get(Number(user_id));

  if (!user || user.role !== "guru") {
    return res.status(403).json({ error: "Hanya guru yang bisa mengatur chat kelas." });
  }

  const currentSettings = getClassSettings(kelas);
  const pausedValue = chat_paused === undefined
    ? Number(currentSettings.chat_paused)
    : Number(chat_paused) === 1 ? 1 : 0;
  const guruOnlyValue = guru_only_chat === undefined
    ? Number(currentSettings.guru_only_chat)
    : Number(guru_only_chat) === 1 ? 1 : 0;
  const pinnedValue = pinned_message_id === undefined || pinned_message_id === null
    ? (currentSettings.pinned_message_id ? Number(currentSettings.pinned_message_id) : null)
    : Number(pinned_message_id);

  db.prepare(`
    UPDATE class_settings
    SET chat_paused = ?, guru_only_chat = ?, pinned_message_id = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP
    WHERE kelas = ?
  `).run(pausedValue, guruOnlyValue, pinnedValue, Number(user_id), kelas);

  const settings = getClassSettings(kelas);
  const payload = {
    kelas: settings.kelas,
    chat_paused: !!Number(settings.chat_paused),
    guru_only_chat: !!Number(settings.guru_only_chat),
    pinned_message_id: settings.pinned_message_id ? Number(settings.pinned_message_id) : null,
    updated_at: settings.updated_at,
  };

  io.to(kelas).emit("class_settings_updated", payload);
  res.json(payload);
});

// ---------- Registrasi ----------
app.post("/api/register", (req, res) => {
  const { nama, username, password, role, kelas } = req.body;

  if (!nama || !username || !password || !role || !kelas) {
    return res.status(400).json({ error: "Semua field wajib diisi." });
  }
  if (!["guru", "siswa"].includes(role)) {
    return res.status(400).json({ error: "Role tidak valid." });
  }
  if (!KELAS_LIST.includes(kelas)) {
    return res.status(400).json({ error: "Kelas tidak valid." });
  }

  const existing = db.prepare("SELECT id FROM users WHERE username = ?").get(username);
  if (existing) {
    return res.status(400).json({ error: "Username sudah dipakai, pilih yang lain." });
  }

  const hashed = bcrypt.hashSync(password, 10);
  const stmt = db.prepare(
    "INSERT INTO users (nama, username, password, role, kelas) VALUES (?, ?, ?, ?, ?)"
  );
  const info = stmt.run(nama, username, hashed, role, kelas);

  res.json({
    id: info.lastInsertRowid,
    nama,
    username,
    role,
    kelas,
  });
});

// ---------- Login ----------
app.post("/api/login", (req, res) => {
  const { username, password } = req.body;
  const user = db.prepare("SELECT * FROM users WHERE username = ?").get(username);

  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: "Username atau password salah." });
  }

  res.json({
    id: user.id,
    nama: user.nama,
    username: user.username,
    role: user.role,
    kelas: user.kelas,
  });
});

app.post("/api/password-reset/request", (req, res) => {
  const { username } = req.body || {};
  const student = db.prepare("SELECT * FROM users WHERE username = ? AND role = 'siswa'").get(username);

  if (!student) {
    return res.status(404).json({ error: "Username siswa tidak ditemukan." });
  }

  const otp = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const existing = db.prepare(`
    SELECT * FROM password_reset_requests
    WHERE student_id = ? AND status IN ('pending', 'verified')
    ORDER BY created_at DESC LIMIT 1
  `).get(student.id);

  if (existing) {
    db.prepare(`
      UPDATE password_reset_requests
      SET otp_code = ?, expires_at = ?, status = 'pending', verified_by = NULL, verified_at = NULL, created_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(otp, expiresAt, existing.id);

    return res.json({ ok: true, message: "Permintaan reset password dikirim ke guru untuk dikonfirmasi.", request_id: existing.id, otp_code: otp });
  }

  const info = db.prepare(`
    INSERT INTO password_reset_requests (student_id, student_nama, username, kelas, otp_code, status, expires_at)
    VALUES (?, ?, ?, ?, ?, 'pending', ?)
  `).run(student.id, student.nama, student.username, student.kelas, otp, expiresAt);

  res.json({ ok: true, message: "Permintaan reset password dikirim ke guru untuk dikonfirmasi.", request_id: info.lastInsertRowid });
});

app.get("/api/password-reset/requests/:kelas", (req, res) => {
  const { kelas } = req.params;
  const rows = db.prepare(`
    SELECT * FROM password_reset_requests
    WHERE kelas = ? AND status IN ('pending', 'verified')
    ORDER BY created_at DESC
  `).all(kelas);

  res.json(rows.map((row) => ({
    id: row.id,
    student_id: row.student_id,
    student_nama: row.student_nama,
    username: row.username,
    kelas: row.kelas,
    otp_code: row.otp_code,
    status: row.status,
    created_at: row.created_at,
    expires_at: row.expires_at,
  })));
});

app.post("/api/password-reset/confirm", (req, res) => {
  const { request_id, teacher_id } = req.body || {};
  const teacher = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'guru'").get(Number(teacher_id));
  if (!teacher) return res.status(403).json({ error: "Hanya guru yang bisa mengonfirmasi reset password." });

  const request = db.prepare("SELECT * FROM password_reset_requests WHERE id = ?").get(Number(request_id));
  if (!request) return res.status(404).json({ error: "Permintaan reset tidak ditemukan." });

  if (request.kelas !== teacher.kelas && teacher.role === "guru") {
    // allow any teacher to confirm if same class; otherwise reject for safety
    if (request.kelas !== teacher.kelas) {
      return res.status(403).json({ error: "Guru hanya bisa memverifikasi siswa dari kelas yang sama." });
    }
  }

  db.prepare(`
    UPDATE password_reset_requests
    SET status = 'verified', verified_by = ?, verified_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(teacher.id, request.id);

  const updated = db.prepare("SELECT * FROM password_reset_requests WHERE id = ?").get(request.id);
  res.json({ ok: true, message: "Permintaan reset telah dikonfirmasi oleh guru.", otp_code: updated.otp_code, student_nama: updated.student_nama });
});

app.post("/api/password-reset/reset", (req, res) => {
  const { username, otp_code, new_password } = req.body || {};
  if (!username || !otp_code || !new_password) {
    return res.status(400).json({ error: "Username, kode verifikasi, dan password baru wajib diisi." });
  }

  const student = db.prepare("SELECT * FROM users WHERE username = ? AND role = 'siswa'").get(username);
  if (!student) return res.status(404).json({ error: "Siswa tidak ditemukan." });

  const request = db.prepare(`
    SELECT * FROM password_reset_requests
    WHERE student_id = ? AND status = 'verified' AND otp_code = ?
    ORDER BY created_at DESC LIMIT 1
  `).get(student.id, String(otp_code));

  if (!request) {
    return res.status(400).json({ error: "Kode verifikasi tidak valid atau sudah tidak aktif." });
  }

  if (new Date(request.expires_at).getTime() < Date.now()) {
    db.prepare("UPDATE password_reset_requests SET status = 'rejected' WHERE id = ?").run(request.id);
    return res.status(400).json({ error: "Kode verifikasi sudah kadaluarsa. Ajukan permintaan baru." });
  }

  const hashed = bcrypt.hashSync(new_password, 10);
  db.prepare("UPDATE users SET password = ? WHERE id = ?").run(hashed, student.id);
  db.prepare("UPDATE password_reset_requests SET status = 'used' WHERE id = ?").run(request.id);

  res.json({ ok: true, message: "Password berhasil diubah." });
});

// ---------- Push Subscription ----------
app.post("/api/push/subscribe", (req, res) => {
  const { user_id, kelas, subscription } = req.body;
  if (!user_id || !kelas || !subscription) return res.status(400).json({ error: "Missing data" });

  const { endpoint, keys } = subscription;
  
  // Insert or update subscription based on endpoint
  db.prepare(`
    INSERT INTO push_subscriptions (user_id, kelas, endpoint, p256dh, auth)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(endpoint) DO UPDATE SET 
      user_id = excluded.user_id,
      kelas = excluded.kelas,
      p256dh = excluded.p256dh,
      auth = excluded.auth
  `).run(user_id, kelas, endpoint, keys.p256dh, keys.auth);

  res.json({ ok: true });
});

// ---------- Daftar siswa per kelas ----------
app.get("/api/students/:kelas", (req, res) => {
  const { kelas } = req.params;
  const rows = db
    .prepare("SELECT id, nama, username, role, kelas FROM users WHERE kelas = ? AND role = 'siswa' ORDER BY nama ASC")
    .all(kelas);
  res.json(rows);
});

// ---------- Riwayat pesan per kelas ----------
app.get("/api/messages/:kelas", (req, res) => {
  const { kelas } = req.params;
  const rows = db
    .prepare("SELECT * FROM messages WHERE kelas = ? ORDER BY id ASC LIMIT 500")
    .all(kelas);
  res.json(rows);
});

// ---------- Grades per kelas ----------
app.get("/api/grades/:kelas", (req, res) => {
  const { kelas } = req.params;
  const rows = db
    .prepare("SELECT * FROM grades WHERE kelas = ? ORDER BY timestamp DESC")
    .all(kelas);
  res.json(rows);
});

// ---------- Assignments per kelas ----------
app.get("/api/assignments/:kelas", (req, res) => {
  const { kelas } = req.params;
  const rows = db
    .prepare("SELECT * FROM assignments WHERE kelas = ? ORDER BY created_at DESC")
    .all(kelas);
  res.json(rows);
});

// Buat assignment baru
app.post("/api/assignments", (req, res) => {
  const { kelas, judul, required_tags, created_by, created_by_nama } = req.body;
  if (!kelas || !judul || !created_by || !created_by_nama) {
    return res.status(400).json({ error: "Field wajib: kelas, judul, created_by, created_by_nama." });
  }

  const normalizedTags = Array.isArray(required_tags)
    ? required_tags
    : String(required_tags || "")
        .split(/[\s,]+/)
        .map((tag) => tag.trim())
        .filter(Boolean)
        .map((tag) => tag.startsWith("#") ? tag : `#${tag}`);

  const stmt = db.prepare(
    "INSERT INTO assignments (kelas, judul, required_tags, created_by, created_by_nama) VALUES (?, ?, ?, ?, ?)"
  );
  const info = stmt.run(kelas, judul, normalizedTags.join(" "), created_by, created_by_nama);
  const saved = db.prepare("SELECT * FROM assignments WHERE id = ?").get(info.lastInsertRowid);
  res.json(saved);
});

// Kelompokkan grades ke assignment
app.put("/api/assignments/:id/assign", (req, res) => {
  const { id } = req.params;
  const { grade_ids } = req.body; // array of grade ids
  if (!Array.isArray(grade_ids) || grade_ids.length === 0) {
    return res.status(400).json({ error: "grade_ids harus berupa array." });
  }
  const assignment = db.prepare("SELECT * FROM assignments WHERE id = ?").get(id);
  if (!assignment) {
    return res.status(404).json({ error: "Assignment tidak ditemukan." });
  }
  const placeholders = grade_ids.map(() => "?").join(",");
  db.prepare(`UPDATE grades SET assignment_id = ? WHERE id IN (${placeholders})`).run(id, ...grade_ids);
  const updated = db.prepare(`SELECT * FROM grades WHERE assignment_id = ?`).all(id);
  res.json(updated);
});

// Hapus assignment
app.delete("/api/assignments/:id", (req, res) => {
  const { id } = req.params;
  // Un-assign grades first
  db.prepare("UPDATE grades SET assignment_id = NULL WHERE assignment_id = ?").run(id);
  db.prepare("DELETE FROM assignments WHERE id = ?").run(id);
  res.json({ ok: true });
});

// ---------- Daftar nilai lengkap siswa (grades + quiz results) ----------
app.get("/api/student-grades/:kelas/:studentId", (req, res) => {
  const { kelas, studentId } = req.params;

  // Grades from task/file grading
  const grades = db
    .prepare(`
      SELECT g.*, a.judul AS assignment_judul
      FROM grades g
      LEFT JOIN assignments a ON g.assignment_id = a.id
      WHERE g.kelas = ? AND g.student_id = ?
      ORDER BY g.timestamp DESC
    `)
    .all(kelas, studentId);

  // Quiz results
  const quizResults = db
    .prepare(`
      SELECT qr.*, q.judul AS quiz_judul, q.deskripsi AS quiz_deskripsi
      FROM quiz_results qr
      JOIN quizzes q ON qr.quiz_id = q.id
      WHERE q.kelas = ? AND qr.student_id = ?
      ORDER BY qr.submitted_at DESC
    `)
    .all(kelas, studentId);

  res.json({ grades, quizResults });
});

// ================================================
// QUIZ SYSTEM API
// ================================================

// ---------- Buat quiz baru (draft) ----------
app.post("/api/quizzes", (req, res) => {
  const { kelas, judul, deskripsi, created_by, created_by_nama, durasi_menit, acak_soal, boleh_ulang, target_type, target_ids } = req.body;

  if (!kelas || !judul || !created_by || !created_by_nama) {
    return res.status(400).json({ error: "Field wajib: kelas, judul, created_by, created_by_nama." });
  }

  const stmt = db.prepare(`
    INSERT INTO quizzes (kelas, judul, deskripsi, created_by, created_by_nama, durasi_menit, acak_soal, boleh_ulang, target_type, target_ids)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(
    kelas, judul, deskripsi || null, created_by, created_by_nama,
    durasi_menit || null, acak_soal ? 1 : 0, boleh_ulang ? 1 : 0,
    target_type || "semua", target_ids ? JSON.stringify(target_ids) : null
  );

  const saved = db.prepare("SELECT * FROM quizzes WHERE id = ?").get(info.lastInsertRowid);
  res.json(saved);
});

// ---------- Daftar quiz per kelas ----------
app.get("/api/quizzes/:kelas", (req, res) => {
  const { kelas } = req.params;
  const rows = db
    .prepare("SELECT * FROM quizzes WHERE kelas = ? ORDER BY created_at DESC")
    .all(kelas);

  // Attach question count per quiz
  const countStmt = db.prepare("SELECT COUNT(*) as cnt FROM quiz_questions WHERE quiz_id = ?");
  for (const quiz of rows) {
    quiz.question_count = countStmt.get(quiz.id).cnt;
  }

  res.json(rows);
});

// ---------- Detail quiz + soal ----------
app.get("/api/quizzes/:id/detail", (req, res) => {
  const { id } = req.params;
  const quiz = db.prepare("SELECT * FROM quizzes WHERE id = ?").get(id);
  if (!quiz) return res.status(404).json({ error: "Quiz tidak ditemukan." });

  const questions = db
    .prepare("SELECT * FROM quiz_questions WHERE quiz_id = ? ORDER BY nomor ASC")
    .all(id);

  res.json({ ...quiz, questions });
});

// ---------- Update quiz config ----------
app.put("/api/quizzes/:id", (req, res) => {
  const { id } = req.params;
  const quiz = db.prepare("SELECT * FROM quizzes WHERE id = ?").get(id);
  if (!quiz) return res.status(404).json({ error: "Quiz tidak ditemukan." });
  if (quiz.status === "published") {
    return res.status(400).json({ error: "Quiz yang sudah dipublish tidak bisa diubah." });
  }

  const { judul, deskripsi, durasi_menit, acak_soal, boleh_ulang, target_type, target_ids } = req.body;

  db.prepare(`
    UPDATE quizzes SET judul = ?, deskripsi = ?, durasi_menit = ?, acak_soal = ?, boleh_ulang = ?, target_type = ?, target_ids = ?
    WHERE id = ?
  `).run(
    judul || quiz.judul,
    deskripsi !== undefined ? deskripsi : quiz.deskripsi,
    durasi_menit !== undefined ? durasi_menit : quiz.durasi_menit,
    acak_soal !== undefined ? (acak_soal ? 1 : 0) : quiz.acak_soal,
    boleh_ulang !== undefined ? (boleh_ulang ? 1 : 0) : quiz.boleh_ulang,
    target_type || quiz.target_type,
    target_ids ? JSON.stringify(target_ids) : quiz.target_ids,
    id
  );

  const updated = db.prepare("SELECT * FROM quizzes WHERE id = ?").get(id);
  res.json(updated);
});

// ---------- Publish quiz ----------
app.put("/api/quizzes/:id/publish", (req, res) => {
  const { id } = req.params;
  const quiz = db.prepare("SELECT * FROM quizzes WHERE id = ?").get(id);
  if (!quiz) return res.status(404).json({ error: "Quiz tidak ditemukan." });
  if (quiz.status === "published") {
    return res.status(400).json({ error: "Quiz sudah dipublish." });
  }

  const questionCount = db.prepare("SELECT COUNT(*) as cnt FROM quiz_questions WHERE quiz_id = ?").get(id).cnt;
  if (questionCount === 0) {
    return res.status(400).json({ error: "Tambahkan minimal 1 soal sebelum publish." });
  }

  db.prepare("UPDATE quizzes SET status = 'published', published_at = CURRENT_TIMESTAMP WHERE id = ?").run(id);

  const published = db.prepare("SELECT * FROM quizzes WHERE id = ?").get(id);
  published.question_count = questionCount;

  // Insert quiz announcement message into chat
  const msgStmt = db.prepare(`
    INSERT INTO messages (kelas, sender_id, sender_nama, sender_role, isi_pesan, message_type, quiz_id)
    VALUES (?, ?, ?, ?, ?, 'quiz', ?)
  `);
  const msgInfo = msgStmt.run(
    quiz.kelas, quiz.created_by, quiz.created_by_nama, "guru",
    `📝 Soal baru: ${quiz.judul}`, id
  );
  const savedMsg = db.prepare("SELECT * FROM messages WHERE id = ?").get(msgInfo.lastInsertRowid);

  // Broadcast to kelas
  io.to(quiz.kelas).emit("new_message", savedMsg);
  io.to(quiz.kelas).emit("quiz_published", { quiz: published, kelas: quiz.kelas });
  
  // Broadcast notification (Web Push)
  sendWebPush(quiz.kelas, {
    title: `📝 Soal Baru: ${quiz.judul}`,
    body: `Dari: ${quiz.created_by_nama}`,
    url: "/"
  });

  res.json(published);
});

// ---------- Hapus quiz (draft only) ----------
app.delete("/api/quizzes/:id", (req, res) => {
  const { id } = req.params;
  const quiz = db.prepare("SELECT * FROM quizzes WHERE id = ?").get(id);
  if (!quiz) return res.status(404).json({ error: "Quiz tidak ditemukan." });
  if (quiz.status === "published") {
    return res.status(400).json({ error: "Quiz yang sudah dipublish tidak bisa dihapus." });
  }

  db.prepare("DELETE FROM quiz_questions WHERE quiz_id = ?").run(id);
  db.prepare("DELETE FROM quizzes WHERE id = ?").run(id);
  res.json({ ok: true });
});

// ---------- Tambah soal ke quiz ----------
app.post("/api/quizzes/:id/questions", (req, res) => {
  const { id } = req.params;
  const quiz = db.prepare("SELECT * FROM quizzes WHERE id = ?").get(id);
  if (!quiz) return res.status(404).json({ error: "Quiz tidak ditemukan." });
  if (quiz.status === "published") {
    return res.status(400).json({ error: "Quiz yang sudah dipublish tidak bisa ditambah soal." });
  }

  const { tipe, pertanyaan, opsi_a, opsi_b, opsi_c, opsi_d, kunci_jawaban, poin } = req.body;

  if (!tipe || !pertanyaan) {
    return res.status(400).json({ error: "Tipe dan pertanyaan wajib diisi." });
  }
  if (!["pg", "essay"].includes(tipe)) {
    return res.status(400).json({ error: "Tipe harus 'pg' atau 'essay'." });
  }
  if (tipe === "pg" && (!opsi_a || !opsi_b || !kunci_jawaban)) {
    return res.status(400).json({ error: "Soal PG harus punya minimal opsi A, B, dan kunci jawaban." });
  }

  // Get next nomor
  const lastNomor = db.prepare("SELECT MAX(nomor) as maxn FROM quiz_questions WHERE quiz_id = ?").get(id);
  const nomor = (lastNomor.maxn || 0) + 1;

  const stmt = db.prepare(`
    INSERT INTO quiz_questions (quiz_id, nomor, tipe, pertanyaan, opsi_a, opsi_b, opsi_c, opsi_d, kunci_jawaban, poin)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(
    id, nomor, tipe, pertanyaan,
    opsi_a || null, opsi_b || null, opsi_c || null, opsi_d || null,
    kunci_jawaban || null, poin || 10
  );

  const saved = db.prepare("SELECT * FROM quiz_questions WHERE id = ?").get(info.lastInsertRowid);
  res.json(saved);
});

// ---------- Edit soal ----------
app.put("/api/quiz-questions/:id", (req, res) => {
  const { id } = req.params;
  const question = db.prepare("SELECT * FROM quiz_questions WHERE id = ?").get(id);
  if (!question) return res.status(404).json({ error: "Soal tidak ditemukan." });

  const quiz = db.prepare("SELECT * FROM quizzes WHERE id = ?").get(question.quiz_id);
  if (quiz && quiz.status === "published") {
    return res.status(400).json({ error: "Soal quiz yang sudah dipublish tidak bisa diedit." });
  }

  const { pertanyaan, opsi_a, opsi_b, opsi_c, opsi_d, kunci_jawaban, poin } = req.body;

  db.prepare(`
    UPDATE quiz_questions SET pertanyaan = ?, opsi_a = ?, opsi_b = ?, opsi_c = ?, opsi_d = ?, kunci_jawaban = ?, poin = ?
    WHERE id = ?
  `).run(
    pertanyaan || question.pertanyaan,
    opsi_a !== undefined ? opsi_a : question.opsi_a,
    opsi_b !== undefined ? opsi_b : question.opsi_b,
    opsi_c !== undefined ? opsi_c : question.opsi_c,
    opsi_d !== undefined ? opsi_d : question.opsi_d,
    kunci_jawaban !== undefined ? kunci_jawaban : question.kunci_jawaban,
    poin !== undefined ? poin : question.poin,
    id
  );

  const updated = db.prepare("SELECT * FROM quiz_questions WHERE id = ?").get(id);
  res.json(updated);
});

// ---------- Hapus soal ----------
app.delete("/api/quiz-questions/:id", (req, res) => {
  const { id } = req.params;
  const question = db.prepare("SELECT * FROM quiz_questions WHERE id = ?").get(id);
  if (!question) return res.status(404).json({ error: "Soal tidak ditemukan." });

  const quiz = db.prepare("SELECT * FROM quizzes WHERE id = ?").get(question.quiz_id);
  if (quiz && quiz.status === "published") {
    return res.status(400).json({ error: "Soal quiz yang sudah dipublish tidak bisa dihapus." });
  }

  db.prepare("DELETE FROM quiz_questions WHERE id = ?").run(id);

  // Renumber remaining questions
  const remaining = db.prepare("SELECT id FROM quiz_questions WHERE quiz_id = ? ORDER BY nomor ASC").all(question.quiz_id);
  remaining.forEach((q, i) => {
    db.prepare("UPDATE quiz_questions SET nomor = ? WHERE id = ?").run(i + 1, q.id);
  });

  res.json({ ok: true });
});

// ---------- Submit jawaban siswa ----------
app.post("/api/quizzes/:id/submit", (req, res) => {
  const { id } = req.params;
  const { student_id, student_nama, answers } = req.body;
  // answers: [{ question_id, jawaban }]

  if (!student_id || !student_nama || !Array.isArray(answers)) {
    return res.status(400).json({ error: "student_id, student_nama, dan answers wajib diisi." });
  }

  const quiz = db.prepare("SELECT * FROM quizzes WHERE id = ?").get(id);
  if (!quiz) return res.status(404).json({ error: "Quiz tidak ditemukan." });
  if (quiz.status !== "published") {
    return res.status(400).json({ error: "Quiz belum dipublish." });
  }

  // Check if already submitted and retry not allowed
  const existing = db.prepare("SELECT * FROM quiz_results WHERE quiz_id = ? AND student_id = ?").get(id, student_id);
  if (existing && !quiz.boleh_ulang) {
    return res.status(400).json({ error: "Kamu sudah mengerjakan quiz ini dan tidak boleh mengulang." });
  }

  // If retrying, delete old answers
  if (existing) {
    db.prepare("DELETE FROM quiz_answers WHERE quiz_id = ? AND student_id = ?").run(id, student_id);
    db.prepare("DELETE FROM quiz_results WHERE quiz_id = ? AND student_id = ?").run(id, student_id);
  }

  const questions = db.prepare("SELECT * FROM quiz_questions WHERE quiz_id = ?").all(id);
  const questionMap = {};
  for (const q of questions) questionMap[q.id] = q;

  let skorPg = 0;
  let maxSkor = 0;
  let hasEssay = false;

  const insertAnswer = db.prepare(`
    INSERT INTO quiz_answers (quiz_id, question_id, student_id, student_nama, jawaban, is_correct)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertMany = db.transaction(() => {
    for (const ans of answers) {
      const q = questionMap[ans.question_id];
      if (!q) continue;

      maxSkor += q.poin;
      let isCorrect = null;

      if (q.tipe === "pg") {
        isCorrect = (ans.jawaban || "").toLowerCase() === (q.kunci_jawaban || "").toLowerCase() ? 1 : 0;
        if (isCorrect) skorPg += q.poin;
      } else {
        hasEssay = true;
      }

      insertAnswer.run(id, ans.question_id, student_id, student_nama, ans.jawaban || "", isCorrect);
    }
  });

  insertMany();

  // Calculate total — if no essay, total = skorPg. If has essay, total is null until graded.
  const totalSkor = hasEssay ? null : skorPg;

  db.prepare(`
    INSERT INTO quiz_results (quiz_id, student_id, student_nama, skor_pg, total_skor, max_skor)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, student_id, student_nama, skorPg, totalSkor, maxSkor);

  const result = db.prepare("SELECT * FROM quiz_results WHERE quiz_id = ? AND student_id = ?").get(id, student_id);

  // Send private message to chat
  const msgStmt = db.prepare(`
    INSERT INTO messages (kelas, sender_id, sender_nama, sender_role, isi_pesan, message_type, quiz_id, is_private, private_to)
    VALUES (?, ?, ?, 'siswa', ?, 'quiz_answer', ?, 1, ?)
  `);
  const answerSummary = `📝 Jawaban quiz "${quiz.judul}" dari ${student_nama}\n` +
    `Skor PG: ${skorPg}/${maxSkor}` +
    (hasEssay ? `\nEssay: Menunggu penilaian guru` : `\nTotal: ${skorPg}/${maxSkor}`);

  const msgInfo = msgStmt.run(quiz.kelas, student_id, student_nama, answerSummary, id, quiz.created_by);
  const savedMsg = db.prepare("SELECT * FROM messages WHERE id = ?").get(msgInfo.lastInsertRowid);

  // Emit to kelas — client will filter based on is_private
  io.to(quiz.kelas).emit("new_message", savedMsg);
  io.to(quiz.kelas).emit("quiz_submitted", {
    quiz_id: parseInt(id),
    student_id,
    student_nama,
    kelas: quiz.kelas,
  });

  // Notifikasi Web Push ke Guru
  sendWebPush(quiz.kelas, {
    title: `✅ Jawaban dari ${student_nama}`,
    body: `Quiz "${quiz.judul}" telah disubmit.`,
    url: "/"
  }, student_id);

  res.json(result);
});

// ---------- Hasil quiz (guru) — semua siswa ----------
app.get("/api/quizzes/:id/results", (req, res) => {
  const { id } = req.params;
  const results = db.prepare("SELECT * FROM quiz_results WHERE quiz_id = ? ORDER BY submitted_at DESC").all(id);
  res.json(results);
});

// ---------- Hasil quiz (siswa) — hanya milik sendiri ----------
app.get("/api/quizzes/:id/my-result", (req, res) => {
  const { id } = req.params;
  const { student_id } = req.query;
  if (!student_id) return res.status(400).json({ error: "student_id required." });

  const result = db.prepare("SELECT * FROM quiz_results WHERE quiz_id = ? AND student_id = ?").get(id, student_id);
  if (!result) return res.json(null);

  // Include answers
  const answers = db.prepare("SELECT * FROM quiz_answers WHERE quiz_id = ? AND student_id = ?").all(id, student_id);
  res.json({ ...result, answers });
});

// ---------- Detail jawaban siswa (untuk guru review) ----------
app.get("/api/quizzes/:quizId/answers/:studentId", (req, res) => {
  const { quizId, studentId } = req.params;
  const answers = db
    .prepare("SELECT * FROM quiz_answers WHERE quiz_id = ? AND student_id = ? ORDER BY question_id ASC")
    .all(quizId, studentId);
  res.json(answers);
});

// ---------- Guru nilai essay ----------
app.put("/api/quiz-results/:id/grade-essay", (req, res) => {
  const { id } = req.params;
  const { skor_essay, graded_by, graded_by_nama } = req.body;

  if (skor_essay === undefined || !graded_by || !graded_by_nama) {
    return res.status(400).json({ error: "skor_essay, graded_by, graded_by_nama wajib." });
  }

  const result = db.prepare("SELECT * FROM quiz_results WHERE id = ?").get(id);
  if (!result) return res.status(404).json({ error: "Result tidak ditemukan." });

  const quiz = db.prepare("SELECT * FROM quizzes WHERE id = ?").get(result.quiz_id);

  const totalSkor = result.skor_pg + skor_essay;

  db.prepare(`
    UPDATE quiz_results SET skor_essay = ?, total_skor = ?, graded_at = CURRENT_TIMESTAMP, graded_by = ?, graded_by_nama = ?
    WHERE id = ?
  `).run(skor_essay, totalSkor, graded_by, graded_by_nama, id);

  const updated = db.prepare("SELECT * FROM quiz_results WHERE id = ?").get(id);

  // Send private message to chat for realtime UI update
  const msgStmt = db.prepare(`
    INSERT INTO messages (kelas, sender_id, sender_nama, sender_role, isi_pesan, message_type, quiz_id, is_private, private_to)
    VALUES (?, ?, ?, 'guru', ?, 'quiz_answer', ?, 1, ?)
  `);
  const isi_pesan = `✅ Nilai Essay quiz "${quiz.judul}" telah diberikan oleh ${graded_by_nama}\nSkor Akhir: ${totalSkor}/${updated.max_skor}`;
  const msgInfo = msgStmt.run(quiz.kelas, graded_by, graded_by_nama, isi_pesan, quiz.id, result.student_id);
  const savedMsg = db.prepare("SELECT * FROM messages WHERE id = ?").get(msgInfo.lastInsertRowid);

  io.to(quiz.kelas).emit("new_message", savedMsg);
  io.to(quiz.kelas).emit("quiz_graded", updated);

  // Web Push khusus ke siswa yang bersangkutan
  sendWebPushToUser(result.student_id, {
    title: "✅ Nilai Quiz Keluar",
    body: `Nilai essay quiz "${quiz.judul}" sudah keluar! Skor akhir: ${totalSkor}/${updated.max_skor}`,
    url: "/"
  });

  res.json(updated);
});

// ================================================
// GAME SYSTEM API (Quiz Race)
// ================================================

// Score calculation
function calculateGameScore(isCorrect, responseMs, timerSec, streak) {
  if (!isCorrect) return 0;
  const base = 100;
  const timerMs = timerSec * 1000;
  const speedRatio = Math.max(0, 1 - (responseMs / timerMs));
  const speedBonus = Math.round(speedRatio * 100);
  const streakBonus = Math.min(streak * 10, 50);
  return base + speedBonus + streakBonus;
}

// In-memory game state for active games
const activeGames = new Map();
// game_id -> { questionTimer, questionStartTime, answeredPlayers: Set, totalPlayers: number }

// ---------- Buat game baru ----------
app.post("/api/games", (req, res) => {
  const { kelas, judul, created_by, created_by_nama, timer_per_soal, penalty_quiz_id, penalty_threshold } = req.body;
  if (!kelas || !judul || !created_by || !created_by_nama) {
    return res.status(400).json({ error: "kelas, judul, created_by, created_by_nama wajib." });
  }

  const grader = db.prepare("SELECT role FROM users WHERE id = ?").get(created_by);
  if (!grader || grader.role !== "guru") {
    return res.status(403).json({ error: "Hanya guru yang bisa membuat game." });
  }

  const stmt = db.prepare(`
    INSERT INTO game_sessions (kelas, judul, created_by, created_by_nama, timer_per_soal, penalty_quiz_id, penalty_threshold)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(kelas, judul, created_by, created_by_nama, timer_per_soal || 15, penalty_quiz_id || null, penalty_threshold || 50);
  const saved = db.prepare("SELECT * FROM game_sessions WHERE id = ?").get(info.lastInsertRowid);
  res.json(saved);
});

// ---------- Daftar game per kelas ----------
app.get("/api/games/:kelas", (req, res) => {
  const { kelas } = req.params;
  const rows = db.prepare("SELECT * FROM game_sessions WHERE kelas = ? ORDER BY created_at DESC").all(kelas);
  const countStmt = db.prepare("SELECT COUNT(*) as cnt FROM game_questions WHERE game_id = ?");
  const playerStmt = db.prepare("SELECT COUNT(*) as cnt FROM game_players WHERE game_id = ?");
  for (const g of rows) {
    g.question_count = countStmt.get(g.id).cnt;
    g.player_count = playerStmt.get(g.id).cnt;
  }
  res.json(rows);
});

// ---------- Detail game ----------
app.get("/api/games/:id/detail", (req, res) => {
  const { id } = req.params;
  const game = db.prepare("SELECT * FROM game_sessions WHERE id = ?").get(id);
  if (!game) return res.status(404).json({ error: "Game tidak ditemukan." });

  const questions = db.prepare("SELECT * FROM game_questions WHERE game_id = ? ORDER BY nomor ASC").all(id);
  const players = db.prepare("SELECT * FROM game_players WHERE game_id = ? ORDER BY total_skor DESC").all(id);
  
  let penaltyQuiz = null;
  if (game.penalty_quiz_id) {
    penaltyQuiz = db.prepare("SELECT id, judul, deskripsi FROM quizzes WHERE id = ?").get(game.penalty_quiz_id);
  }

  res.json({ ...game, questions, players, penaltyQuiz });
});

// ---------- Tambah soal ke game ----------
app.post("/api/games/:id/questions", (req, res) => {
  const { id } = req.params;
  const game = db.prepare("SELECT * FROM game_sessions WHERE id = ?").get(id);
  if (!game) return res.status(404).json({ error: "Game tidak ditemukan." });
  if (game.status !== "draft") return res.status(400).json({ error: "Hanya game draft yang bisa ditambah soal." });

  const { pertanyaan, opsi_a, opsi_b, opsi_c, opsi_d, kunci_jawaban } = req.body;
  if (!pertanyaan || !opsi_a || !opsi_b || !opsi_c || !opsi_d || !kunci_jawaban) {
    return res.status(400).json({ error: "Semua field soal wajib diisi." });
  }

  const lastNomor = db.prepare("SELECT MAX(nomor) as maxn FROM game_questions WHERE game_id = ?").get(id);
  const nomor = (lastNomor.maxn || 0) + 1;

  const stmt = db.prepare(`
    INSERT INTO game_questions (game_id, nomor, pertanyaan, opsi_a, opsi_b, opsi_c, opsi_d, kunci_jawaban)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(id, nomor, pertanyaan, opsi_a, opsi_b, opsi_c, opsi_d, kunci_jawaban.toLowerCase());
  const saved = db.prepare("SELECT * FROM game_questions WHERE id = ?").get(info.lastInsertRowid);
  res.json(saved);
});

// ---------- Hapus soal ----------
app.delete("/api/games/:id/questions/:qid", (req, res) => {
  const { id, qid } = req.params;
  const game = db.prepare("SELECT * FROM game_sessions WHERE id = ?").get(id);
  if (!game) return res.status(404).json({ error: "Game tidak ditemukan." });
  if (game.status !== "draft") return res.status(400).json({ error: "Hanya game draft yang bisa diedit." });

  db.prepare("DELETE FROM game_questions WHERE id = ? AND game_id = ?").run(qid, id);

  // Renumber
  const remaining = db.prepare("SELECT id FROM game_questions WHERE game_id = ? ORDER BY nomor ASC").all(id);
  remaining.forEach((q, i) => {
    db.prepare("UPDATE game_questions SET nomor = ? WHERE id = ?").run(i + 1, q.id);
  });

  res.json({ ok: true });
});

// ---------- Publish game (draft -> waiting) ----------
app.put("/api/games/:id/publish", (req, res) => {
  const { id } = req.params;
  const game = db.prepare("SELECT * FROM game_sessions WHERE id = ?").get(id);
  if (!game) return res.status(404).json({ error: "Game tidak ditemukan." });
  if (game.status !== "draft") return res.status(400).json({ error: "Game sudah dipublish atau dimulai." });

  const qCount = db.prepare("SELECT COUNT(*) as cnt FROM game_questions WHERE game_id = ?").get(id).cnt;
  if (qCount < 3) return res.status(400).json({ error: "Minimal 3 soal untuk publish game." });

  db.prepare("UPDATE game_sessions SET status = 'waiting' WHERE id = ?").run(id);
  const published = db.prepare("SELECT * FROM game_sessions WHERE id = ?").get(id);
  published.question_count = qCount;
  published.player_count = 0;

  // Chat announcement
  const msgStmt = db.prepare(`
    INSERT INTO messages (kelas, sender_id, sender_nama, sender_role, isi_pesan, message_type, game_id)
    VALUES (?, ?, ?, 'guru', ?, 'game', ?)
  `);
  const msgInfo = msgStmt.run(game.kelas, game.created_by, game.created_by_nama, `🎮 Quiz Race: ${game.judul}`, id);
  const savedMsg = db.prepare("SELECT * FROM messages WHERE id = ?").get(msgInfo.lastInsertRowid);

  io.to(game.kelas).emit("new_message", savedMsg);
  io.to(game.kelas).emit("game_invitation", published);

  sendWebPush(game.kelas, {
    title: `🎮 Quiz Race Baru!`,
    body: `${game.created_by_nama} mengundang ke game "${game.judul}"`,
    url: "/"
  }, game.created_by);

  res.json(published);
});

// ---------- Hapus game (draft only) ----------
app.delete("/api/games/:id", (req, res) => {
  const { id } = req.params;
  const game = db.prepare("SELECT * FROM game_sessions WHERE id = ?").get(id);
  if (!game) return res.status(404).json({ error: "Game tidak ditemukan." });
  if (game.status !== "draft") return res.status(400).json({ error: "Hanya game draft yang bisa dihapus." });

  db.prepare("DELETE FROM game_questions WHERE game_id = ?").run(id);
  db.prepare("DELETE FROM game_sessions WHERE id = ?").run(id);
  res.json({ ok: true });
});

// ---------- Leaderboard game ----------
app.get("/api/games/:id/leaderboard", (req, res) => {
  const { id } = req.params;
  const players = db.prepare("SELECT * FROM game_players WHERE game_id = ? ORDER BY total_skor DESC").all(id);
  res.json(players);
});

// ================================================
// VIDEO TUTORIAL GALLERY API
// ================================================

// ---------- Daftar video tutorial per kelas ----------
app.get("/api/tutorials/:kelas", (req, res) => {
  const { kelas } = req.params;
  const rows = db
    .prepare("SELECT * FROM video_tutorials WHERE kelas = ? ORDER BY created_at DESC")
    .all(kelas);
  res.json(rows);
});

// ---------- Tambah video tutorial (guru only) ----------
app.post("/api/tutorials", (req, res) => {
  const { kelas, judul, deskripsi, video_type, video_url, thumbnail_path, file_name, file_size, uploaded_by, uploaded_by_nama } = req.body;

  if (!kelas || !judul || !video_type || !video_url || !uploaded_by || !uploaded_by_nama) {
    return res.status(400).json({ error: "Field wajib: kelas, judul, video_type, video_url, uploaded_by, uploaded_by_nama." });
  }

  // Verify guru role
  const user = db.prepare("SELECT role FROM users WHERE id = ?").get(uploaded_by);
  if (!user || user.role !== "guru") {
    return res.status(403).json({ error: "Hanya guru yang bisa mengupload video tutorial." });
  }

  if (!["file", "youtube"].includes(video_type)) {
    return res.status(400).json({ error: "video_type harus 'file' atau 'youtube'." });
  }

  const stmt = db.prepare(`
    INSERT INTO video_tutorials (kelas, judul, deskripsi, video_type, video_url, thumbnail_path, file_name, file_size, uploaded_by, uploaded_by_nama)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(
    kelas, judul, deskripsi || null, video_type, video_url,
    thumbnail_path || null, file_name || null, file_size || null,
    uploaded_by, uploaded_by_nama
  );

  const saved = db.prepare("SELECT * FROM video_tutorials WHERE id = ?").get(info.lastInsertRowid);

  // Broadcast to kelas that a new tutorial is available
  io.to(kelas).emit("tutorial_added", saved);

  // Send notification
  sendWebPush(kelas, {
    title: `📹 Video Tutorial Baru`,
    body: `${uploaded_by_nama} mengupload: ${judul}`,
    url: "/"
  }, uploaded_by);

  res.json(saved);
});

// ---------- Hapus video tutorial (guru only) ----------
app.delete("/api/tutorials/:id", (req, res) => {
  const { id } = req.params;
  const tutorial = db.prepare("SELECT * FROM video_tutorials WHERE id = ?").get(id);
  if (!tutorial) return res.status(404).json({ error: "Video tutorial tidak ditemukan." });

  // Delete physical file if it's a local file
  if (tutorial.video_type === "file" && tutorial.video_url) {
    const filePath = path.join(__dirname, tutorial.video_url);
    if (fs.existsSync(filePath)) {
      try { fs.unlinkSync(filePath); } catch (e) { /* ignore */ }
    }
  }
  // Delete thumbnail if exists
  if (tutorial.thumbnail_path) {
    const thumbPath = path.join(__dirname, tutorial.thumbnail_path);
    if (fs.existsSync(thumbPath)) {
      try { fs.unlinkSync(thumbPath); } catch (e) { /* ignore */ }
    }
  }

  db.prepare("DELETE FROM video_tutorials WHERE id = ?").run(id);

  // Broadcast removal
  io.to(tutorial.kelas).emit("tutorial_deleted", { id: parseInt(id) });

  res.json({ ok: true });
});

// ---------- Socket.IO realtime ----------
const onlineUsers = new Map(); // socket.id -> { id, nama, role, kelas }

function canAccessKelas(user, targetKelas) {
  if (!user) return false;
  if (user.role === "guru") return true;
  return user.kelas === targetKelas;
}

// Helper: send next question or finish game
function sendNextQuestion(gameId) {
  const game = db.prepare("SELECT * FROM game_sessions WHERE id = ?").get(gameId);
  if (!game || game.status !== "playing") return;

  const questions = db.prepare("SELECT * FROM game_questions WHERE game_id = ? ORDER BY nomor ASC").all(gameId);
  const nextIdx = game.current_question; // 0-indexed into questions array (current_question starts at 0, incremented after each)

  if (nextIdx >= questions.length) {
    // Game finished
    finishGame(gameId);
    return;
  }

  const q = questions[nextIdx];
  db.prepare("UPDATE game_sessions SET current_question = ? WHERE id = ?").run(nextIdx + 1, gameId);

  const playerCount = db.prepare("SELECT COUNT(*) as cnt FROM game_players WHERE game_id = ?").get(gameId).cnt;

  // Set up in-memory state
  const gameState = activeGames.get(gameId) || {};
  gameState.answeredPlayers = new Set();
  gameState.totalPlayers = playerCount;
  gameState.questionStartTime = Date.now();
  gameState.currentQuestionId = q.id;

  // Clear old timer
  if (gameState.questionTimer) clearTimeout(gameState.questionTimer);

  // Send question to all players (without correct answer)
  io.to(game.kelas).emit("game_question", {
    game_id: gameId,
    question: {
      id: q.id,
      nomor: q.nomor,
      pertanyaan: q.pertanyaan,
      opsi_a: q.opsi_a,
      opsi_b: q.opsi_b,
      opsi_c: q.opsi_c,
      opsi_d: q.opsi_d,
    },
    nomor: nextIdx + 1,
    total: questions.length,
    timeLeft: game.timer_per_soal,
  });

  // Timer — when time runs out, reveal answer
  gameState.questionTimer = setTimeout(() => {
    revealAnswer(gameId, q);
  }, game.timer_per_soal * 1000);

  activeGames.set(gameId, gameState);
}

function revealAnswer(gameId, question) {
  const game = db.prepare("SELECT * FROM game_sessions WHERE id = ?").get(gameId);
  if (!game) return;

  const gameState = activeGames.get(gameId);
  if (gameState && gameState.questionTimer) {
    clearTimeout(gameState.questionTimer);
    gameState.questionTimer = null;
  }

  // Get all player results for this question
  const answers = db.prepare("SELECT * FROM game_answers WHERE game_id = ? AND question_id = ?").all(gameId, question.id);
  const playerResults = answers.map(a => ({
    student_id: a.student_id,
    jawaban: a.jawaban,
    is_correct: a.is_correct,
    skor: a.skor,
    response_ms: a.response_ms,
  }));

  // Current leaderboard
  const leaderboard = db.prepare("SELECT student_id, student_nama, total_skor, jawaban_benar, jawaban_salah, streak FROM game_players WHERE game_id = ? ORDER BY total_skor DESC").all(gameId);

  io.to(game.kelas).emit("game_question_result", {
    game_id: gameId,
    question_id: question.id,
    correctAnswer: question.kunci_jawaban,
    playerResults,
    leaderboard,
  });

  // Wait 4 seconds then send next question
  setTimeout(() => {
    sendNextQuestion(gameId);
  }, 4000);
}

function finishGame(gameId) {
  const game = db.prepare("SELECT * FROM game_sessions WHERE id = ?").get(gameId);
  if (!game) return;

  db.prepare("UPDATE game_sessions SET status = 'finished', finished_at = CURRENT_TIMESTAMP WHERE id = ?").run(gameId);

  // Determine losers
  const players = db.prepare("SELECT * FROM game_players WHERE game_id = ? ORDER BY total_skor DESC").all(gameId);
  const topScore = players.length > 0 ? players[0].total_skor : 0;
  const threshold = (game.penalty_threshold / 100) * topScore;

  const losers = [];
  for (const p of players) {
    if (p.total_skor < threshold && topScore > 0) {
      db.prepare("UPDATE game_players SET is_loser = 1 WHERE id = ?").run(p.id);
      p.is_loser = 1;
      losers.push(p);
    }
  }

  // Emit results
  io.to(game.kelas).emit("game_finished", {
    game_id: gameId,
    finalLeaderboard: players,
    losers: losers.map(l => ({ student_id: l.student_id, student_nama: l.student_nama })),
    penaltyQuizId: game.penalty_quiz_id,
  });

  // Send penalty notifications to losers
  if (game.penalty_quiz_id && losers.length > 0) {
    const penaltyQuiz = db.prepare("SELECT judul FROM quizzes WHERE id = ?").get(game.penalty_quiz_id);
    for (const loser of losers) {
      // Private message
      const msgStmt = db.prepare(`
        INSERT INTO messages (kelas, sender_id, sender_nama, sender_role, isi_pesan, message_type, quiz_id, is_private, private_to)
        VALUES (?, ?, ?, 'guru', ?, 'quiz', ?, 1, ?)
      `);
      const penaltyMsg = `📝 Soal Penalti dari game "${game.judul}": Kerjakan quiz "${penaltyQuiz ? penaltyQuiz.judul : ''}"`;
      const msgInfo = msgStmt.run(game.kelas, game.created_by, game.created_by_nama, penaltyMsg, game.penalty_quiz_id, loser.student_id);
      const savedMsg = db.prepare("SELECT * FROM messages WHERE id = ?").get(msgInfo.lastInsertRowid);
      io.to(game.kelas).emit("new_message", savedMsg);

      sendWebPushToUser(loser.student_id, {
        title: "📝 Soal Penalti",
        body: `Kamu mendapat soal penalti dari game "${game.judul}". Kerjakan sekarang!`,
        url: "/"
      });
    }
  }

  // Chat summary message
  const winner = players.length > 0 ? players[0] : null;
  const summaryMsg = `🏆 Quiz Race "${game.judul}" selesai!\n` +
    (winner ? `🥇 Pemenang: ${winner.student_nama} (${winner.total_skor} poin)` : "Tidak ada pemenang") +
    (losers.length > 0 ? `\n📝 ${losers.length} siswa mendapat soal penalti` : "");

  const summaryStmt = db.prepare(`
    INSERT INTO messages (kelas, sender_id, sender_nama, sender_role, isi_pesan, message_type, game_id)
    VALUES (?, ?, ?, 'guru', ?, 'chat', ?)
  `);
  const summaryInfo = summaryStmt.run(game.kelas, game.created_by, game.created_by_nama, summaryMsg, gameId);
  const savedSummary = db.prepare("SELECT * FROM messages WHERE id = ?").get(summaryInfo.lastInsertRowid);
  io.to(game.kelas).emit("new_message", savedSummary);

  // Cleanup
  const gs = activeGames.get(gameId);
  if (gs && gs.questionTimer) clearTimeout(gs.questionTimer);
  activeGames.delete(gameId);
}

io.on("connection", (socket) => {
  socket.on("join_kelas", (user) => {
    const dbUser = db.prepare("SELECT id, role, kelas FROM users WHERE id = ?").get(user.id);
    const allowedUser = dbUser || user;
    if (allowedUser.role === "siswa" && !canAccessKelas(allowedUser, user.kelas)) {
      socket.emit("access_denied", {
        message: "Anda hanya bisa masuk ke kelas Anda sendiri."
      });
      return;
    }

    socket.join(user.kelas);
    onlineUsers.set(socket.id, { ...user, role: allowedUser.role || user.role, kelas: user.kelas });
    io.to(user.kelas).emit(
      "online_list",
      [...onlineUsers.values()].filter((u) => u.kelas === user.kelas)
    );
  });

  socket.on("switch_kelas", ({ oldKelas, user }) => {
    const dbUser = db.prepare("SELECT id, role, kelas FROM users WHERE id = ?").get(user.id);
    const allowedUser = dbUser || user;
    if (allowedUser.role === "siswa" && !canAccessKelas(allowedUser, user.kelas)) {
      socket.emit("access_denied", {
        message: "Anda hanya bisa masuk ke kelas Anda sendiri."
      });
      return;
    }

    if (oldKelas) socket.leave(oldKelas);
    socket.join(user.kelas);
    onlineUsers.set(socket.id, { ...user, role: allowedUser.role || user.role, kelas: user.kelas });
    if (oldKelas) {
      io.to(oldKelas).emit(
        "online_list",
        [...onlineUsers.values()].filter((u) => u.kelas === oldKelas)
      );
    }
    io.to(user.kelas).emit(
      "online_list",
      [...onlineUsers.values()].filter((u) => u.kelas === user.kelas)
    );
  });

  socket.on("send_message", (msg) => {
    const senderUser = db.prepare("SELECT id, role, kelas FROM users WHERE id = ?").get(msg.sender_id);
    const effectiveRole = senderUser ? senderUser.role : msg.sender_role;
    const effectiveKelas = senderUser ? senderUser.kelas : msg.kelas;

    if (effectiveRole === "siswa" && !canAccessKelas({ role: effectiveRole, kelas: effectiveKelas }, msg.kelas)) {
      socket.emit("access_denied", {
        message: "Anda tidak memiliki akses ke kelas ini."
      });
      return;
    }

    const classSettings = getClassSettings(msg.kelas);
    if (effectiveRole === "siswa" && Number(classSettings.guru_only_chat) === 1) {
      socket.emit("chat_paused", {
        kelas: msg.kelas,
        message: "Mode chat hanya guru aktif. Siswa tidak bisa mengirim pesan."
      });
      return;
    }

    if (effectiveRole === "siswa" && Number(classSettings.chat_paused) === 1) {
      socket.emit("chat_paused", {
        kelas: msg.kelas,
        message: "Chat kelas sedang dijeda oleh guru. Tidak bisa mengirim pesan atau file."
      });
      return;
    }

    if (effectiveRole === "siswa" && msg.file_path) {
      const allRequiredTags = db.prepare("SELECT required_tags FROM assignments WHERE kelas = ?").all(msg.kelas)
        .flatMap((row) => String(row.required_tags || "").split(/\s+/))
        .map((tag) => tag.trim())
        .filter(Boolean)
        .map((tag) => tag.startsWith("#") ? tag.toLowerCase() : `#${tag.toLowerCase()}`);

      if (allRequiredTags.length > 0) {
        const lowerText = String(msg.isi_pesan || "").toLowerCase();
        const missing = [...new Set(allRequiredTags)].filter((tag) => !lowerText.includes(tag.toLowerCase()));
        if (missing.length > 0) {
          socket.emit("chat_paused", {
            kelas: msg.kelas,
            message: `Tag tugas wajib dicantumkan: ${missing.join(" ")}`
          });
          return;
        }
      }
    }

    const stmt = db.prepare(`
      INSERT INTO messages (kelas, sender_id, sender_nama, sender_role, isi_pesan, file_path, file_name, file_size, message_type, reply_to_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'chat', ?)
    `);
    const info = stmt.run(
      msg.kelas,
      msg.sender_id,
      msg.sender_nama,
      msg.sender_role,
      msg.isi_pesan || null,
      msg.file_path || null,
      msg.file_name || null,
      msg.file_size || null,
      msg.reply_to_id || null
    );

    const saved = db.prepare("SELECT * FROM messages WHERE id = ?").get(info.lastInsertRowid);
    io.to(msg.kelas).emit("new_message", saved);
    
    // Notifikasi Web Push ke yang lain
    sendWebPush(msg.kelas, {
      title: `Pesan dari ${msg.sender_nama}`,
      body: msg.isi_pesan || (msg.file_name ? `📁 Mengirim file: ${msg.file_name}` : "Terdapat pesan baru."),
      url: "/"
    }, msg.sender_id);
  });

  // ---------- Grading via socket ----------
  socket.on("give_grade", (data) => {
    // data: { message_id, student_id, student_nama, grader_id, grader_nama, nilai, kelas }
    const { message_id, student_id, student_nama, grader_id, grader_nama, nilai, kelas } = data;

    if (nilai < 0 || nilai > 100) {
      socket.emit("grade_error", { error: "Nilai harus antara 0 dan 100." });
      return;
    }

    // Verify grader is a guru
    const grader = db.prepare("SELECT role FROM users WHERE id = ?").get(grader_id);
    if (!grader || grader.role !== "guru") {
      socket.emit("grade_error", { error: "Hanya guru yang bisa memberi nilai." });
      return;
    }

    // UPSERT: insert or update if already graded
    const existing = db.prepare("SELECT id FROM grades WHERE message_id = ?").get(message_id);
    if (existing) {
      db.prepare(
        "UPDATE grades SET nilai = ?, grader_id = ?, grader_nama = ?, timestamp = CURRENT_TIMESTAMP WHERE message_id = ?"
      ).run(nilai, grader_id, grader_nama, message_id);
    } else {
      db.prepare(
        "INSERT INTO grades (message_id, student_id, student_nama, grader_id, grader_nama, nilai, kelas) VALUES (?, ?, ?, ?, ?, ?, ?)"
      ).run(message_id, student_id, student_nama, grader_id, grader_nama, nilai, kelas);
    }

    const saved = db.prepare("SELECT * FROM grades WHERE message_id = ?").get(message_id);
    io.to(kelas).emit("grade_updated", saved);
  });

  socket.on("delete_grade", (data) => {
    const { message_id, grader_id, kelas } = data;

    const grader = db.prepare("SELECT role FROM users WHERE id = ?").get(grader_id);
    if (!grader || grader.role !== "guru") {
      socket.emit("grade_error", { error: "Hanya guru yang bisa menghapus nilai." });
      return;
    }

    db.prepare("DELETE FROM grades WHERE message_id = ?").run(message_id);
    io.to(kelas).emit("grade_deleted", { message_id });
  });

  socket.on("delete_message", (data, callback) => {
    const { message_id, user_id, kelas } = data;
    
    // Pastikan pesan ada
    const msg = db.prepare("SELECT * FROM messages WHERE id = ?").get(parseInt(message_id));
    if (!msg) {
      if (typeof callback === "function") callback({ ok: false, error: "Pesan tidak ditemukan." });
      return;
    }

    // Cek apakah user adalah pengirim pesan ATAU guru
    const requestingUser = db.prepare("SELECT role FROM users WHERE id = ?").get(parseInt(user_id));
    const isOwner = parseInt(msg.sender_id) === parseInt(user_id);
    const isGuru = requestingUser && requestingUser.role === "guru";

    if (!isOwner && !isGuru) {
      if (typeof callback === "function") callback({ ok: false, error: "Anda tidak memiliki izin untuk menghapus pesan ini." });
      return;
    }

    // Hapus nilai yang terkait dengan pesan ini (jika ada)
    db.prepare("DELETE FROM grades WHERE message_id = ?").run(parseInt(message_id));
    
    // Hapus file fisik jika ada
    if (msg.file_path) {
      const filePath = path.join(__dirname, msg.file_path);
      if (fs.existsSync(filePath)) {
        try { fs.unlinkSync(filePath); } catch (e) { /* ignore */ }
      }
    }

    // Hapus pesan dari database
    db.prepare("DELETE FROM messages WHERE id = ?").run(parseInt(message_id));
    
    io.to(kelas).emit("message_deleted", { message_id: parseInt(message_id) });
    if (typeof callback === "function") callback({ ok: true });
  });

  // ========================================
  // GAME SOCKET EVENTS
  // ========================================

  socket.on("game_join", (data) => {
    const { game_id, student_id, student_nama } = data;
    const game = db.prepare("SELECT * FROM game_sessions WHERE id = ?").get(game_id);
    if (!game || game.status !== "waiting") {
      socket.emit("game_error", { error: "Game tidak tersedia untuk di-join." });
      return;
    }

    // Check if student role
    const user = db.prepare("SELECT role FROM users WHERE id = ?").get(student_id);
    if (!user || user.role !== "siswa") {
      socket.emit("game_error", { error: "Hanya siswa yang bisa join game." });
      return;
    }

    // Check if already joined
    const existing = db.prepare("SELECT id FROM game_players WHERE game_id = ? AND student_id = ?").get(game_id, student_id);
    if (existing) {
      socket.emit("game_error", { error: "Kamu sudah bergabung." });
      return;
    }

    db.prepare("INSERT INTO game_players (game_id, student_id, student_nama) VALUES (?, ?, ?)").run(game_id, student_id, student_nama);
    const playerCount = db.prepare("SELECT COUNT(*) as cnt FROM game_players WHERE game_id = ?").get(game_id).cnt;

    io.to(game.kelas).emit("game_player_joined", {
      game_id,
      player: { student_id, student_nama },
      playerCount,
    });
  });

  socket.on("game_start", (data) => {
    const { game_id } = data;
    const socketUser = onlineUsers.get(socket.id);
    if (!socketUser || socketUser.role !== "guru") {
      socket.emit("game_error", { error: "Hanya guru yang bisa memulai game." });
      return;
    }

    const game = db.prepare("SELECT * FROM game_sessions WHERE id = ?").get(game_id);
    if (!game || game.status !== "waiting") {
      socket.emit("game_error", { error: "Game tidak bisa dimulai." });
      return;
    }

    const playerCount = db.prepare("SELECT COUNT(*) as cnt FROM game_players WHERE game_id = ?").get(game_id).cnt;
    if (playerCount < 2) {
      socket.emit("game_error", { error: "Minimal 2 pemain untuk memulai game." });
      return;
    }

    db.prepare("UPDATE game_sessions SET status = 'playing', started_at = CURRENT_TIMESTAMP, current_question = 0 WHERE id = ?").run(game_id);

    io.to(game.kelas).emit("game_started", { game_id });

    // Start first question after 3 second countdown
    setTimeout(() => {
      sendNextQuestion(game_id);
    }, 3000);
  });

  socket.on("game_answer", (data) => {
    const { game_id, question_id, jawaban, response_ms } = data;
    const socketUser = onlineUsers.get(socket.id);
    if (!socketUser) return;

    const game = db.prepare("SELECT * FROM game_sessions WHERE id = ?").get(game_id);
    if (!game || game.status !== "playing") return;

    const gameState = activeGames.get(game_id);
    if (!gameState || gameState.currentQuestionId !== question_id) return;

    // Check if already answered this question
    if (gameState.answeredPlayers.has(socketUser.id)) return;

    const question = db.prepare("SELECT * FROM game_questions WHERE id = ?").get(question_id);
    if (!question) return;

    const isCorrect = jawaban.toLowerCase() === question.kunci_jawaban.toLowerCase() ? 1 : 0;

    // Get player streak
    const player = db.prepare("SELECT * FROM game_players WHERE game_id = ? AND student_id = ?").get(game_id, socketUser.id);
    if (!player) return;

    const newStreak = isCorrect ? player.streak + 1 : 0;
    const skor = calculateGameScore(isCorrect, response_ms, game.timer_per_soal, newStreak);
    const newMaxStreak = Math.max(player.max_streak, newStreak);

    // Save answer
    db.prepare(`
      INSERT INTO game_answers (game_id, question_id, student_id, jawaban, is_correct, response_ms, skor)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(game_id, question_id, socketUser.id, jawaban, isCorrect, response_ms, skor);

    // Update player stats
    db.prepare(`
      UPDATE game_players SET 
        total_skor = total_skor + ?,
        jawaban_benar = jawaban_benar + ?,
        jawaban_salah = jawaban_salah + ?,
        streak = ?,
        max_streak = ?
      WHERE game_id = ? AND student_id = ?
    `).run(skor, isCorrect, isCorrect ? 0 : 1, newStreak, newMaxStreak, game_id, socketUser.id);

    gameState.answeredPlayers.add(socketUser.id);

    // Notify others that someone answered
    io.to(game.kelas).emit("game_answer_received", {
      game_id,
      student_id: socketUser.id,
      student_nama: socketUser.nama,
      answeredCount: gameState.answeredPlayers.size,
      totalPlayers: gameState.totalPlayers,
    });

    // If all players answered, skip timer and reveal immediately
    if (gameState.answeredPlayers.size >= gameState.totalPlayers) {
      if (gameState.questionTimer) {
        clearTimeout(gameState.questionTimer);
        gameState.questionTimer = null;
      }
      revealAnswer(game_id, question);
    }
  });

  socket.on("game_cancel", (data) => {
    const { game_id } = data;
    const socketUser = onlineUsers.get(socket.id);
    if (!socketUser || socketUser.role !== "guru") {
      socket.emit("game_error", { error: "Hanya guru yang bisa membatalkan game." });
      return;
    }

    const game = db.prepare("SELECT * FROM game_sessions WHERE id = ?").get(game_id);
    if (!game || (game.status !== "waiting" && game.status !== "playing")) {
      socket.emit("game_error", { error: "Game tidak bisa dibatalkan." });
      return;
    }

    db.prepare("UPDATE game_sessions SET status = 'cancelled' WHERE id = ?").run(game_id);

    const gs = activeGames.get(game_id);
    if (gs && gs.questionTimer) clearTimeout(gs.questionTimer);
    activeGames.delete(game_id);

    io.to(game.kelas).emit("game_cancelled", { game_id });
  });

  socket.on("disconnect", () => {
    const user = onlineUsers.get(socket.id);
    onlineUsers.delete(socket.id);
    if (user) {
      io.to(user.kelas).emit(
        "online_list",
        [...onlineUsers.values()].filter((u) => u.kelas === user.kelas)
      );
    }
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server jalan di http://0.0.0.0:${PORT}`);
  console.log("Akses dari komputer lain di lab pakai IP lokal server ini.");
});
