import { useEffect, useState, useRef } from "react";

export default function HasilQuiz({ quizId, quizJudul, user, autoSelectStudentId, onClose }) {
  const dialogRef = useRef(null);
  const [results, setResults] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [studentAnswers, setStudentAnswers] = useState([]);
  const [essayScores, setEssayScores] = useState({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (dialogRef.current) {
      dialogRef.current.showModal();
    }
  }, []);

  const closeDialog = () => {
    if (dialogRef.current) {
      dialogRef.current.close();
    }
    onClose();
  };

  // Load results + questions
  useEffect(() => {
    Promise.all([
      fetch(`/api/quizzes/${quizId}/results`).then((r) => r.json()),
      fetch(`/api/quizzes/${quizId}/detail`).then((r) => r.json()),
    ])
      .then(([res, detail]) => {
        setResults(res);
        setQuestions(detail.questions || []);
        setLoading(false);
        
        // Auto select student if requested
        if (autoSelectStudentId) {
          const target = res.find(r => r.student_id === autoSelectStudentId);
          if (target) {
            handleSelectStudent(target, detail.questions || []);
          }
        }
      })
      .catch(() => {
        setError("Gagal memuat data.");
        setLoading(false);
      });
  }, [quizId, autoSelectStudentId]);

  // Load student's answers
  const handleSelectStudent = async (studentResult, customQuestions = null) => {
    if (selectedStudent?.student_id === studentResult.student_id) {
      setSelectedStudent(null);
      return;
    }
    setSelectedStudent(studentResult);
    try {
      const res = await fetch(`/api/quizzes/${quizId}/answers/${studentResult.student_id}`);
      const data = await res.json();
      setStudentAnswers(data);

      // Pre-fill essay scores if already graded
      const scores = {};
      const qs = customQuestions || questions;
      for (const q of qs) {
        if (q.tipe === "essay") {
          const ans = data.find((a) => a.question_id === q.id);
          if (ans) scores[q.id] = "";
        }
      }
      setEssayScores(scores);
    } catch {
      setStudentAnswers([]);
    }
  };

  // Grade essay
  const handleGradeEssay = async () => {
    if (!selectedStudent) return;

    // Calculate total essay score
    let totalEssayScore = 0;
    const essayQuestions = questions.filter((q) => q.tipe === "essay");
    for (const q of essayQuestions) {
      const score = parseInt(essayScores[q.id]) || 0;
      totalEssayScore += Math.min(score, q.poin);
    }

    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/quiz-results/${selectedStudent.id}/grade-essay`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          skor_essay: totalEssayScore,
          graded_by: user.id,
          graded_by_nama: user.nama,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal menyimpan nilai.");
        return;
      }
      // Update results list
      setResults((prev) =>
        prev.map((r) => (r.id === data.id ? data : r))
      );
      setSelectedStudent(data);
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog ref={dialogRef} className="quiz-dialog" onCancel={closeDialog}>
      <div className="quiz-panel hasil-panel">
        <div className="quiz-panel-header">
          <h3 className="quiz-panel-title">📊 Hasil Quiz: {quizJudul}</h3>
          <button className="quiz-panel-close" onClick={closeDialog}>✕</button>
        </div>

        <div className="quiz-panel-body">
          {loading ? (
            <div className="quiz-loading">Memuat...</div>
          ) : results.length === 0 ? (
            <p className="quiz-empty">Belum ada siswa yang mengerjakan quiz ini.</p>
          ) : (
            <>
              <table className="quiz-results-table full">
                <thead>
                  <tr>
                    <th>Siswa</th>
                    <th>Skor PG</th>
                    <th>Skor Essay</th>
                    <th>Total</th>
                    <th>Status</th>
                    <th>Waktu Submit</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r) => {
                    const isSelected = selectedStudent?.student_id === r.student_id;
                    return (
                      <tr
                        key={r.id}
                        className={`quiz-result-row ${isSelected ? "selected" : ""}`}
                        onClick={() => handleSelectStudent(r)}
                      >
                        <td className="quiz-results-student">{r.student_nama}</td>
                        <td>{r.skor_pg}</td>
                        <td>{r.skor_essay !== null ? r.skor_essay : "—"}</td>
                        <td>
                          {r.total_skor !== null ? (
                            <span className="rekap-nilai-badge">{r.total_skor}/{r.max_skor}</span>
                          ) : "—"}
                        </td>
                        <td>
                          {r.graded_at ? (
                            <span className="quiz-status-graded">✅ Dinilai</span>
                          ) : r.total_skor === null ? (
                            <span className="quiz-status-pending">⏳ Perlu nilai</span>
                          ) : (
                            <span className="quiz-status-graded">✅ Selesai</span>
                          )}
                        </td>
                        <td className="quiz-results-time">
                          {r.submitted_at ? new Date(r.submitted_at + "Z").toLocaleString("id-ID") : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Student Detail View */}
              {selectedStudent && (
                <div className="quiz-student-detail">
                  <h4>📋 Jawaban: {selectedStudent.student_nama}</h4>
                  <div className="quiz-answers-list">
                    {questions.map((q, idx) => {
                      const ans = studentAnswers.find((a) => a.question_id === q.id);
                      return (
                        <div key={q.id} className="quiz-answer-item">
                          <div className="quiz-answer-header">
                            <span className="quiz-answer-num">#{idx + 1}</span>
                            <span className={`quiz-question-type ${q.tipe}`}>
                              {q.tipe === "pg" ? "PG" : "Essay"}
                            </span>
                            <span className="quiz-answer-poin">{q.poin} poin</span>
                            {ans?.is_correct === 1 && <span className="quiz-answer-correct">✅ Benar</span>}
                            {ans?.is_correct === 0 && <span className="quiz-answer-wrong">❌ Salah</span>}
                          </div>

                          <p className="quiz-answer-question">{q.pertanyaan}</p>

                          {q.tipe === "pg" && (
                            <div className="quiz-answer-pg">
                              {["a", "b", "c", "d"].map((opt) => {
                                const text = q[`opsi_${opt}`];
                                if (!text) return null;
                                const isAnswer = ans?.jawaban === opt;
                                const isCorrect = q.kunci_jawaban === opt;
                                return (
                                  <div
                                    key={opt}
                                    className={`quiz-answer-opt ${isAnswer ? "chosen" : ""} ${isCorrect ? "correct" : ""}`}
                                  >
                                    <span className="pg-option-letter">{opt.toUpperCase()}</span>
                                    <span>{text}</span>
                                    {isCorrect && <span className="quiz-correct-mark">✓</span>}
                                    {isAnswer && !isCorrect && <span className="quiz-wrong-mark">✗</span>}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {q.tipe === "essay" && (
                            <div className="quiz-answer-essay">
                              <div className="quiz-answer-essay-text">
                                <strong>Jawaban:</strong>
                                <p>{ans?.jawaban || "(Tidak dijawab)"}</p>
                              </div>
                              <div className="quiz-answer-essay-grade">
                                <label>Skor (maks {q.poin}):</label>
                                <input
                                  type="number"
                                  min="0"
                                  max={q.poin}
                                  value={essayScores[q.id] || ""}
                                  onChange={(e) => setEssayScores((prev) => ({
                                    ...prev,
                                    [q.id]: e.target.value,
                                  }))}
                                  className="quiz-essay-score-input"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {questions.some((q) => q.tipe === "essay") && (
                    <div className="quiz-grade-actions">
                      {error && <p className="quiz-error">{error}</p>}
                      <button
                        className="quiz-btn-primary"
                        onClick={handleGradeEssay}
                        disabled={saving}
                      >
                        {saving ? "Menyimpan..." : "💾 Simpan Nilai Essay"}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
