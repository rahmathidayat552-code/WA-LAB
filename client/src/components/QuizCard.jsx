import { useEffect, useState } from "react";

export default function QuizCard({ msg, user, quizData, onOpenHasil, refreshTrigger }) {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const quizId = msg.quiz_id;
  const isGuru = user?.role === "guru";

  // Check if student has already submitted
  useEffect(() => {
    if (!isGuru && quizId) {
      fetch(`/api/quizzes/${quizId}/my-result?student_id=${user.id}`)
        .then((res) => res.json())
        .then((data) => { if (data) setResult(data); })
        .catch(() => {});
    }
  }, [quizId, user, isGuru, refreshTrigger]);

  // Check if quiz target includes this student
  const isTarget = () => {
    if (isGuru) return true;
    if (!quizData) return true;
    if (quizData.target_type === "semua") return true;
    if (quizData.target_ids) {
      try {
        const ids = JSON.parse(quizData.target_ids);
        return ids.includes(user.id);
      } catch { return true; }
    }
    return true;
  };

  if (!isTarget()) return null;

  const handleKerjakan = () => {
    window.open(`/quiz/${quizId}`, "_blank");
  };

  const handleShowResults = () => {
    if (onOpenHasil) {
      onOpenHasil(quizId, quizData?.judul || msg.isi_pesan);
    }
  };

  const durasiText = quizData?.durasi_menit
    ? `⏱️ ${quizData.durasi_menit} menit`
    : "⏱️ Tanpa batas waktu";

  const questionCount = quizData?.question_count || "?";

  return (
    <div className="quiz-card">
      <div className="quiz-card-header">
        <span className="quiz-card-icon">📝</span>
        <span className="quiz-card-badge">SOAL / QUIZ</span>
      </div>

      <h4 className="quiz-card-title">{quizData?.judul || msg.isi_pesan}</h4>
      {quizData?.deskripsi && (
        <p className="quiz-card-desc">{quizData.deskripsi}</p>
      )}

      <div className="quiz-card-meta">
        <span>📊 {questionCount} soal</span>
        <span>{durasiText}</span>
        {quizData?.acak_soal ? <span>🔀 Acak</span> : null}
        {quizData?.boleh_ulang ? <span>🔄 Boleh ulang</span> : null}
      </div>

      <div className="quiz-card-footer">
        <span className="quiz-card-sender">👤 {msg.sender_nama}</span>

        {!isGuru && !result && (
          <button className="quiz-card-btn" onClick={handleKerjakan}>
            📝 Kerjakan Soal
          </button>
        )}

        {!isGuru && result && !quizData?.boleh_ulang && (
          <div className="quiz-card-done">
            <span>✅ Sudah dikerjakan</span>
            {result.total_skor !== null && (
              <span className="quiz-card-score">Skor: {result.total_skor}/{result.max_skor}</span>
            )}
            {result.total_skor === null && (
              <span className="quiz-card-waiting">⏳ Menunggu nilai essay</span>
            )}
          </div>
        )}

        {!isGuru && result && quizData?.boleh_ulang && (
          <div className="quiz-card-done">
            <span>✅ Dikerjakan</span>
            {result.total_skor !== null && (
              <span className="quiz-card-score">Skor: {result.total_skor}/{result.max_skor}</span>
            )}
            <button className="quiz-card-btn retry" onClick={handleKerjakan}>
              🔄 Kerjakan Ulang
            </button>
          </div>
        )}

        {isGuru && (
          <button
            className="quiz-card-btn results"
            onClick={handleShowResults}
          >
            📊 Lihat Hasil
          </button>
        )}
      </div>
    </div>
  );
}
