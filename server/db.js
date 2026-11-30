const Database = require("better-sqlite3");
const path = require("path");

const db = new Database(path.join(__dirname, "lab-tugas.db"));

db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nama TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('guru', 'siswa')),
    kelas TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kelas TEXT NOT NULL,
    sender_id INTEGER NOT NULL,
    sender_nama TEXT NOT NULL,
    sender_role TEXT NOT NULL,
    isi_pesan TEXT,
    file_path TEXT,
    file_name TEXT,
    file_size INTEGER,
    timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (sender_id) REFERENCES users(id)
  );

  CREATE INDEX IF NOT EXISTS idx_messages_kelas ON messages(kelas);

  CREATE TABLE IF NOT EXISTS class_settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kelas TEXT NOT NULL UNIQUE,
    chat_paused INTEGER NOT NULL DEFAULT 0,
    guru_only_chat INTEGER NOT NULL DEFAULT 0,
    pinned_message_id INTEGER,
    updated_by INTEGER,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (updated_by) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS assignments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kelas TEXT NOT NULL,
    judul TEXT NOT NULL,
    required_tags TEXT DEFAULT '',
    created_by INTEGER NOT NULL,
    created_by_nama TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS password_reset_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    student_nama TEXT NOT NULL,
    username TEXT NOT NULL,
    kelas TEXT NOT NULL,
    otp_code TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending'
      CHECK(status IN ('pending', 'verified', 'used', 'rejected')),
    created_by INTEGER,
    verified_by INTEGER,
    verified_at TEXT,
    expires_at TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES users(id),
    FOREIGN KEY (verified_by) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS grades (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id INTEGER NOT NULL UNIQUE,
    assignment_id INTEGER,
    student_id INTEGER NOT NULL,
    student_nama TEXT NOT NULL,
    grader_id INTEGER NOT NULL,
    grader_nama TEXT NOT NULL,
    nilai INTEGER NOT NULL CHECK(nilai >= 0 AND nilai <= 100),
    kelas TEXT NOT NULL,
    timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (message_id) REFERENCES messages(id),
    FOREIGN KEY (assignment_id) REFERENCES assignments(id),
    FOREIGN KEY (student_id) REFERENCES users(id),
    FOREIGN KEY (grader_id) REFERENCES users(id)
  );

  CREATE INDEX IF NOT EXISTS idx_grades_kelas ON grades(kelas);
  CREATE INDEX IF NOT EXISTS idx_grades_assignment ON grades(assignment_id);
  CREATE INDEX IF NOT EXISTS idx_grades_student ON grades(student_id);

  -- =============================================
  -- QUIZ SYSTEM TABLES
  -- =============================================

  CREATE TABLE IF NOT EXISTS quizzes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kelas TEXT NOT NULL,
    judul TEXT NOT NULL,
    deskripsi TEXT,
    created_by INTEGER NOT NULL,
    created_by_nama TEXT NOT NULL,
    durasi_menit INTEGER,
    acak_soal INTEGER DEFAULT 0,
    boleh_ulang INTEGER DEFAULT 0,
    target_type TEXT NOT NULL DEFAULT 'semua'
      CHECK(target_type IN ('semua', 'individu')),
    target_ids TEXT,
    status TEXT DEFAULT 'draft'
      CHECK(status IN ('draft', 'published')),
    published_at TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES users(id)
  );

  CREATE INDEX IF NOT EXISTS idx_quizzes_kelas ON quizzes(kelas);

  CREATE TABLE IF NOT EXISTS quiz_questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quiz_id INTEGER NOT NULL,
    nomor INTEGER NOT NULL,
    tipe TEXT NOT NULL CHECK(tipe IN ('pg', 'essay')),
    pertanyaan TEXT NOT NULL,
    opsi_a TEXT,
    opsi_b TEXT,
    opsi_c TEXT,
    opsi_d TEXT,
    kunci_jawaban TEXT,
    poin INTEGER DEFAULT 10,
    FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_quiz_questions_quiz ON quiz_questions(quiz_id);

  CREATE TABLE IF NOT EXISTS quiz_answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quiz_id INTEGER NOT NULL,
    question_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    student_nama TEXT NOT NULL,
    jawaban TEXT NOT NULL,
    is_correct INTEGER,
    submitted_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (quiz_id) REFERENCES quizzes(id),
    FOREIGN KEY (question_id) REFERENCES quiz_questions(id),
    FOREIGN KEY (student_id) REFERENCES users(id)
  );

  CREATE INDEX IF NOT EXISTS idx_quiz_answers_quiz ON quiz_answers(quiz_id);
  CREATE INDEX IF NOT EXISTS idx_quiz_answers_student ON quiz_answers(student_id);

  CREATE TABLE IF NOT EXISTS quiz_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quiz_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    student_nama TEXT NOT NULL,
    skor_pg INTEGER DEFAULT 0,
    skor_essay INTEGER,
    total_skor INTEGER,
    max_skor INTEGER,
    submitted_at TEXT DEFAULT CURRENT_TIMESTAMP,
    graded_at TEXT,
    graded_by INTEGER,
    graded_by_nama TEXT,
    FOREIGN KEY (quiz_id) REFERENCES quizzes(id),
    FOREIGN KEY (student_id) REFERENCES users(id),
    UNIQUE(quiz_id, student_id)
  );

  CREATE INDEX IF NOT EXISTS idx_quiz_results_quiz ON quiz_results(quiz_id);

  -- =============================================
  -- PUSH NOTIFICATIONS
  -- =============================================

  CREATE TABLE IF NOT EXISTS push_subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    kelas TEXT NOT NULL,
    endpoint TEXT NOT NULL UNIQUE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE INDEX IF NOT EXISTS idx_push_subs_kelas ON push_subscriptions(kelas);

  -- =============================================
  -- GAME SYSTEM TABLES (Quiz Race)
  -- =============================================

  CREATE TABLE IF NOT EXISTS game_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kelas TEXT NOT NULL,
    judul TEXT NOT NULL,
    created_by INTEGER NOT NULL,
    created_by_nama TEXT NOT NULL,
    timer_per_soal INTEGER DEFAULT 15,
    penalty_quiz_id INTEGER,
    penalty_threshold INTEGER DEFAULT 50,
    status TEXT DEFAULT 'draft'
      CHECK(status IN ('draft', 'waiting', 'playing', 'finished', 'cancelled')),
    current_question INTEGER DEFAULT 0,
    started_at TEXT,
    finished_at TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES users(id),
    FOREIGN KEY (penalty_quiz_id) REFERENCES quizzes(id)
  );

  CREATE INDEX IF NOT EXISTS idx_game_sessions_kelas ON game_sessions(kelas);

  CREATE TABLE IF NOT EXISTS game_questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id INTEGER NOT NULL,
    nomor INTEGER NOT NULL,
    pertanyaan TEXT NOT NULL,
    opsi_a TEXT NOT NULL,
    opsi_b TEXT NOT NULL,
    opsi_c TEXT NOT NULL,
    opsi_d TEXT NOT NULL,
    kunci_jawaban TEXT NOT NULL,
    poin INTEGER DEFAULT 100,
    FOREIGN KEY (game_id) REFERENCES game_sessions(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_game_questions_game ON game_questions(game_id);

  CREATE TABLE IF NOT EXISTS game_players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    student_nama TEXT NOT NULL,
    total_skor INTEGER DEFAULT 0,
    jawaban_benar INTEGER DEFAULT 0,
    jawaban_salah INTEGER DEFAULT 0,
    streak INTEGER DEFAULT 0,
    max_streak INTEGER DEFAULT 0,
    is_loser INTEGER DEFAULT 0,
    penalty_completed INTEGER DEFAULT 0,
    joined_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (game_id) REFERENCES game_sessions(id),
    FOREIGN KEY (student_id) REFERENCES users(id),
    UNIQUE(game_id, student_id)
  );

  CREATE INDEX IF NOT EXISTS idx_game_players_game ON game_players(game_id);

  CREATE TABLE IF NOT EXISTS game_answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id INTEGER NOT NULL,
    question_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    jawaban TEXT NOT NULL,
    is_correct INTEGER NOT NULL,
    response_ms INTEGER NOT NULL,
    skor INTEGER DEFAULT 0,
    answered_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (game_id) REFERENCES game_sessions(id),
    FOREIGN KEY (question_id) REFERENCES game_questions(id),
    FOREIGN KEY (student_id) REFERENCES users(id)
  );

  CREATE INDEX IF NOT EXISTS idx_game_answers_game ON game_answers(game_id);

  -- =============================================
  -- VIDEO TUTORIAL GALLERY
  -- =============================================

  CREATE TABLE IF NOT EXISTS video_tutorials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kelas TEXT NOT NULL,
    judul TEXT NOT NULL,
    deskripsi TEXT,
    video_type TEXT NOT NULL CHECK(video_type IN ('file', 'youtube')),
    video_url TEXT NOT NULL,
    thumbnail_path TEXT,
    file_name TEXT,
    file_size INTEGER,
    uploaded_by INTEGER NOT NULL,
    uploaded_by_nama TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (uploaded_by) REFERENCES users(id)
  );

  CREATE INDEX IF NOT EXISTS idx_video_tutorials_kelas ON video_tutorials(kelas);
`);

// Safe ALTER TABLE migrations — add columns if not exist
const messageColumns = db.pragma("table_info(messages)").map((c) => c.name);
const classSettingsColumns = db.pragma("table_info(class_settings)").map((c) => c.name);

if (!messageColumns.includes("is_private")) {
  db.exec("ALTER TABLE messages ADD COLUMN is_private INTEGER DEFAULT 0");
}
if (!messageColumns.includes("private_to")) {
  db.exec("ALTER TABLE messages ADD COLUMN private_to INTEGER");
}
if (!messageColumns.includes("quiz_id")) {
  db.exec("ALTER TABLE messages ADD COLUMN quiz_id INTEGER");
}
if (!messageColumns.includes("message_type")) {
  db.exec("ALTER TABLE messages ADD COLUMN message_type TEXT DEFAULT 'chat'");
}
if (!messageColumns.includes("reply_to_id")) {
  db.exec("ALTER TABLE messages ADD COLUMN reply_to_id INTEGER");
}
if (!messageColumns.includes("game_id")) {
  db.exec("ALTER TABLE messages ADD COLUMN game_id INTEGER");
}

if (!classSettingsColumns.includes("guru_only_chat")) {
  db.exec("ALTER TABLE class_settings ADD COLUMN guru_only_chat INTEGER NOT NULL DEFAULT 0");
}
if (!classSettingsColumns.includes("pinned_message_id")) {
  db.exec("ALTER TABLE class_settings ADD COLUMN pinned_message_id INTEGER");
}
if (!classSettingsColumns.includes("updated_by")) {
  db.exec("ALTER TABLE class_settings ADD COLUMN updated_by INTEGER");
}
if (!classSettingsColumns.includes("updated_at")) {
  db.exec("ALTER TABLE class_settings ADD COLUMN updated_at TEXT DEFAULT CURRENT_TIMESTAMP");
}

module.exports = db;

