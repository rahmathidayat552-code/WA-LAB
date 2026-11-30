import { useEffect, useRef, useState, useCallback } from "react";

/**
 * Deterministic shuffle using seed (student_id)
 * So each student gets a consistent order across page refreshes
 */
function seededShuffle(array, seed) {
  const arr = [...array];
  let s = seed;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const j = s % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export default function KerjakanSoal() {
  const [user, setUser] = useState(null);
  const [quiz, setQuiz] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [timeLeft, setTimeLeft] = useState(null);
  const timerRef = useRef(null);

  // Extract quiz ID from URL
  const quizId = window.location.pathname.split("/quiz/")[1];

  // Load user from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("lab_tugas_user");
    if (saved) {
      setUser(JSON.parse(saved));
    } else {
      setError("Silakan login terlebih dahulu.");
      setLoading(false);
    }
  }, []);

  // Load quiz data
  useEffect(() => {
    if (!user || !quizId) return;

    fetch(`/api/quizzes/${quizId}/detail`)
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          setError(data.error);
          setLoading(false);
          return;
        }
        setQuiz(data);

        let qs = data.questions || [];
        if (data.acak_soal) {
          qs = seededShuffle(qs, user.id);
        }
        setQuestions(qs);

        // Set timer
        if (data.durasi_menit) {
          setTimeLeft(data.durasi_menit * 60);
        }

        // Check if already submitted
        return fetch(`/api/quizzes/${quizId}/my-result?student_id=${user.id}`);
      })
      .then((res) => res?.json())
      .then((data) => {
        if (data && !quiz?.boleh_ulang) {
          setResult(data);
          setSubmitted(true);
        }
        setLoading(false);
      })
      .catch(() => {
        setError("Gagal memuat soal.");
        setLoading(false);
      });
  }, [user, quizId]);

  // Timer countdown
  useEffect(() => {
    if (timeLeft === null || timeLeft <= 0 || submitted) return;

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timerRef.current);
  }, [timeLeft, submitted]);

  // Auto-submit on timer end
  const handleSubmit = useCallback(async () => {
    if (submitting || submitted) return;
    setSubmitting(true);
    setError("");

    const answerList = questions.map((q) => ({
      question_id: q.id,
      jawaban: answers[q.id] || "",
    }));

    try {
      const res = await fetch(`/api/quizzes/${quizId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: user.id,
          student_nama: user.nama,
          answers: answerList,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal mengirim jawaban.");
        setSubmitting(false);
        return;
      }
      setResult(data);
      setSubmitted(true);
      clearInterval(timerRef.current);
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setSubmitting(false);
    }
  }, [submitting, submitted, questions, answers, quizId, user]);

  // Auto-submit when timer runs out
  useEffect(() => {
    if (timeLeft === 0 && !submitted) {
      handleSubmit();
    }
  }, [timeLeft, submitted, handleSubmit]);

  const handleAnswer = (questionId, value) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  };

  const confirmSubmit = () => {
    const unanswered = questions.filter((q) => !answers[q.id] || !answers[q.id].trim());
    let msg = "Kirim jawaban sekarang?";
    if (unanswered.length > 0) {
      msg = `Ada ${unanswered.length} soal yang belum dijawab. Tetap kirim?`;
    }
    if (confirm(msg)) {
      handleSubmit();
    }
  };

  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  // Loading state
  if (loading) {
    return (
      <div className="kerjakan-page">
        <div className="kerjakan-loading">
          <div className="paste-uploading-spinner" style={{ width: 24, height: 24 }} />
          <span>Memuat soal...</span>
        </div>
      </div>
    );
  }

  // Error state
  if (error && !quiz) {
    return (
      <div className="kerjakan-page">
        <div className="kerjakan-error">
          <span>❌</span>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  // Submitted state
  if (submitted && result) {
    return (
      <div className="kerjakan-page">
        <div className="kerjakan-header">
          <span className="kerjakan-brand">💬 WA-LAB</span>
          <span className="kerjakan-title">{quiz?.judul}</span>
        </div>
        <div className="kerjakan-result">
          <div className="kerjakan-result-icon">✅</div>
          <h2>Jawaban Terkirim!</h2>
          <div className="kerjakan-result-scores">
            <div className="kerjakan-score-item">
              <span className="kerjakan-score-label">Skor PG</span>
              <span className="kerjakan-score-value">{result.skor_pg}</span>
            </div>
            {result.total_skor !== null ? (
              <div className="kerjakan-score-item total">
                <span className="kerjakan-score-label">Total</span>
                <span className="kerjakan-score-value">{result.total_skor}/{result.max_skor}</span>
              </div>
            ) : (
              <div className="kerjakan-score-item pending">
                <span className="kerjakan-score-label">Essay</span>
                <span className="kerjakan-score-value">⏳ Menunggu penilaian guru</span>
              </div>
            )}
          </div>
          <p className="kerjakan-result-info">Jawaban kamu sudah dikirim ke guru. Tab ini bisa ditutup.</p>
          <button className="quiz-btn-primary" onClick={() => window.close()}>Tutup Tab</button>
        </div>
      </div>
    );
  }

  const currentQ = questions[currentIdx];
  const totalAnswered = questions.filter((q) => answers[q.id] && answers[q.id].trim()).length;

  return (
    <div className="kerjakan-page">
      {/* Header */}
      <div className="kerjakan-header">
        <span className="kerjakan-brand">💬 WA-LAB</span>
        <span className="kerjakan-title">{quiz?.judul}</span>
        {timeLeft !== null && (
          <span className={`kerjakan-timer ${timeLeft <= 60 ? "urgent" : ""}`}>
            ⏱️ {formatTime(timeLeft)}
          </span>
        )}
      </div>

      {/* Main Content */}
      <div className="kerjakan-body">
        {currentQ && (
          <div className="kerjakan-question">
            <div className="kerjakan-question-header">
              <span className="kerjakan-question-num">
                Soal {currentIdx + 1} / {questions.length}
              </span>
              <span className={`quiz-question-type ${currentQ.tipe}`}>
                {currentQ.tipe === "pg" ? "Pilihan Ganda" : "Essay"}
              </span>
              <span className="kerjakan-question-poin">{currentQ.poin} poin</span>
            </div>

            <p className="kerjakan-question-text">{currentQ.pertanyaan}</p>

            {/* PG Options */}
            {currentQ.tipe === "pg" && (
              <div className="kerjakan-pg-options">
                {["a", "b", "c", "d"].map((opt) => {
                  const text = currentQ[`opsi_${opt}`];
                  if (!text) return null;
                  const isSelected = answers[currentQ.id] === opt;
                  return (
                    <label
                      key={opt}
                      className={`kerjakan-pg-option ${isSelected ? "selected" : ""}`}
                    >
                      <input
                        type="radio"
                        name={`q_${currentQ.id}`}
                        checked={isSelected}
                        onChange={() => handleAnswer(currentQ.id, opt)}
                      />
                      <span className="kerjakan-pg-letter">{opt.toUpperCase()}</span>
                      <span className="kerjakan-pg-text">{text}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {/* Essay textarea */}
            {currentQ.tipe === "essay" && (
              <textarea
                className="kerjakan-essay-input"
                placeholder="Tulis jawaban essay di sini..."
                value={answers[currentQ.id] || ""}
                onChange={(e) => handleAnswer(currentQ.id, e.target.value)}
                rows={6}
              />
            )}
          </div>
        )}
      </div>

      {/* Bottom Navigation */}
      <div className="kerjakan-nav">
        <div className="kerjakan-dots">
          {questions.map((q, idx) => {
            const answered = answers[q.id] && answers[q.id].trim();
            return (
              <button
                key={q.id}
                className={`kerjakan-dot ${idx === currentIdx ? "current" : ""} ${answered ? "answered" : ""}`}
                onClick={() => setCurrentIdx(idx)}
                title={`Soal ${idx + 1}`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        <div className="kerjakan-nav-buttons">
          <button
            className="quiz-btn-secondary"
            disabled={currentIdx === 0}
            onClick={() => setCurrentIdx((prev) => prev - 1)}
          >
            ← Sebelumnya
          </button>

          {currentIdx < questions.length - 1 ? (
            <button
              className="quiz-btn-primary"
              onClick={() => setCurrentIdx((prev) => prev + 1)}
            >
              Selanjutnya →
            </button>
          ) : (
            <button
              className="quiz-btn-publish"
              onClick={confirmSubmit}
              disabled={submitting}
            >
              {submitting ? "Mengirim..." : `📤 Submit Jawaban (${totalAnswered}/${questions.length})`}
            </button>
          )}
        </div>

        {error && <p className="quiz-error" style={{ textAlign: "center" }}>{error}</p>}
      </div>
    </div>
  );
}
