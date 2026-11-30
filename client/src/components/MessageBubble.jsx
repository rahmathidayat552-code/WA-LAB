import { useState } from "react";
import GradePopup, { getGradeEmoji } from "./GradePopup.jsx";
import QuizCard from "./QuizCard.jsx";
import GameCard from "./GameCard.jsx";

function formatSize(bytes) {
  if (!bytes) return "";
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${(bytes / 1024).toFixed(0)} KB`;
}

function formatTime(ts) {
  const d = new Date(ts + "Z");
  return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

const IMAGE_EXTS = [".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg"];

function isImage(fileName) {
  if (!fileName) return false;
  const lower = fileName.toLowerCase();
  return IMAGE_EXTS.some((ext) => lower.endsWith(ext));
}

export default function MessageBubble({ msg, isMine, user, grade, onGiveGrade, onDeleteGrade, onDeleteMessage, onReply, onPinMessage, replyToMsg, onScrollToMessage, isHighlighted, isPinned, quizData, onOpenHasilQuiz, quizRefreshTrigger, gameData, onJoinGame, onOpenGame }) {
  const [showGradePopup, setShowGradePopup] = useState(false);
  const fileIsImage = isImage(msg.file_name);

  const isGuru = user?.role === "guru";
  const isSiswaMessage = msg.sender_role === "siswa";
  const hasFile = !!msg.file_path;
  const isQuizAnswer = msg.message_type === "quiz_answer";
  
  // Guru can grade student messages that contain files or are quiz answers
  const canGrade = isGuru && isSiswaMessage && (hasFile || isQuizAnswer);

  const handleSaveGrade = (nilai) => {
    onGiveGrade({
      message_id: msg.id,
      student_id: msg.sender_id,
      student_nama: msg.sender_nama,
      grader_id: user.id,
      grader_nama: user.nama,
      nilai,
      kelas: msg.kelas,
    });
    setShowGradePopup(false);
  };

  const handleDeleteGrade = () => {
    if (!confirm("Hapus nilai ini?")) return;
    onDeleteGrade({
      message_id: msg.id,
      grader_id: user.id,
      kelas: msg.kelas,
    });
  };

  const gradeInfo = grade ? getGradeEmoji(grade.nilai) : null;
  const canDeleteMessage = isMine || user?.role === "guru";

  return (
    <div className={`${isMine ? "bubble-row mine" : "bubble-row"}${isHighlighted ? " bubble-highlighted" : ""}`} data-msg-id={msg.id}>
      <div className={isMine ? "bubble mine" : "bubble"}>
        {!isMine && <p className="bubble-sender">{msg.sender_nama}</p>}

        {isPinned && <div className="pinned-badge">📌 Pesan disematkan</div>}

        {/* Preview pesan yang di-reply — klik untuk scroll ke pesan asli */}
        {replyToMsg && (
          <div
            className="reply-preview"
            onClick={() => onScrollToMessage && onScrollToMessage(replyToMsg.id)}
          >
            <div className="reply-preview-bar" />
            <div className="reply-preview-content">
              <span className="reply-preview-sender">{replyToMsg.sender_nama}</span>
              <span className="reply-preview-text">
                {replyToMsg.isi_pesan
                  ? (replyToMsg.isi_pesan.length > 80 ? replyToMsg.isi_pesan.slice(0, 80) + "…" : replyToMsg.isi_pesan)
                  : replyToMsg.file_name
                    ? `📎 ${replyToMsg.file_name}`
                    : "Pesan"}
              </span>
            </div>
          </div>
        )}

        {msg.message_type === "quiz" ? (
          <QuizCard msg={msg} user={user} quizData={quizData} onOpenHasil={onOpenHasilQuiz} refreshTrigger={quizRefreshTrigger} />
        ) : msg.message_type === "game" ? (
          <GameCard msg={msg} user={user} gameData={gameData} onJoinGame={onJoinGame} onOpenGame={onOpenGame} />
        ) : (
          <>
            {msg.isi_pesan && <p className="bubble-text">{msg.isi_pesan}</p>}

        {/* Tampilkan gambar inline jika file adalah gambar */}
        {msg.file_path && fileIsImage && (
          <a
            className="bubble-image-link"
            href={msg.file_path}
            target="_blank"
            rel="noreferrer"
          >
            <img
              src={msg.file_path}
              alt={msg.file_name}
              className="bubble-image"
              loading="lazy"
            />
          </a>
        )}

        {/* Tampilkan attachment biasa untuk non-gambar */}
        {msg.file_path && !fileIsImage && (
          <a
            className="bubble-file"
            href={msg.file_path}
            target="_blank"
            rel="noreferrer"
            download={msg.file_name}
          >
            <span className="file-icon">📎</span>
            <span>
              <span className="file-name">{msg.file_name}</span>
              <span className="file-size">{formatSize(msg.file_size)}</span>
            </span>
          </a>
        )}
        </>
        )}

        {/* Badge Nilai — tampil jika pesan sudah dinilai */}
        {grade && (
          <div className="grade-badge">
            <div className="grade-badge-content">
              <span className="grade-badge-emoji">{gradeInfo.emoji}</span>
              <span className="grade-badge-nilai">{grade.nilai}</span>
              <span className="grade-badge-label">/ 100</span>
              <span className="grade-badge-grade">Grade {gradeInfo.label}</span>
            </div>
            <div className="grade-badge-meta">
              <span className="grade-badge-desc">{gradeInfo.desc}</span>
              <span className="grade-badge-grader">— {grade.grader_nama}</span>
            </div>
            {isGuru && (
              <div className="grade-badge-actions">
                <button
                  className="grade-badge-edit"
                  onClick={() => setShowGradePopup(true)}
                  title="Edit nilai"
                >
                  ✏️
                </button>
                <button
                  className="grade-badge-delete"
                  onClick={handleDeleteGrade}
                  title="Hapus nilai"
                >
                  🗑
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tombol Beri Nilai — hanya untuk guru, pada pesan siswa yang ada file / quiz */}
        {canGrade && !grade && (
          <button
            className="grade-btn"
            onClick={() => {
              if (isQuizAnswer && onOpenHasilQuiz) {
                onOpenHasilQuiz(msg.quiz_id, quizData?.judul || "Hasil Quiz", msg.sender_id);
              } else {
                setShowGradePopup(true);
              }
            }}
            title="Beri nilai"
          >
            📊 Beri Nilai
          </button>
        )}

        <div className="bubble-meta">
          <span className="bubble-time">{formatTime(msg.timestamp)}</span>
          <div className="bubble-actions">
            {msg.message_type === "chat" && (
              <button
                className="bubble-action-btn"
                onClick={() => onReply(msg)}
                title="Balas pesan"
              >
                ↩️
              </button>
            )}
            {user?.role === "guru" && (
              <button
                className="bubble-action-btn"
                onClick={() => onPinMessage?.(msg.id)}
                title={isPinned ? "Batalkan semat" : "Sematkan pesan"}
              >
                {isPinned ? "📍" : "📌"}
              </button>
            )}
            {canDeleteMessage && (
              <button 
                className="bubble-delete-btn" 
                onClick={() => onDeleteMessage(msg.id)}
                title={isMine ? "Hapus pesan" : "Hapus pesan siswa"}
              >
                🗑️
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Grade Popup */}
      {showGradePopup && (
        <GradePopup
          msg={msg}
          existingGrade={grade}
          onSave={handleSaveGrade}
          onClose={() => setShowGradePopup(false)}
        />
      )}
    </div>
  );
}
