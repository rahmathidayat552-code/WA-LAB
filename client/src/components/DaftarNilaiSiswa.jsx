import { useState, useEffect } from "react";
import { getGradeEmoji } from "./GradePopup.jsx";

export default function DaftarNilaiSiswa({ user, activeKelas, onClose }) {
  const [tab, setTab] = useState("tugas"); // tugas | quiz | ringkasan
  const [grades, setGrades] = useState([]);
  const [quizResults, setQuizResults] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/student-grades/${encodeURIComponent(activeKelas)}/${user.id}`)
      .then((res) => res.json())
      .then((data) => {
        setGrades(data.grades || []);
        setQuizResults(data.quizResults || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [activeKelas, user.id]);

  const formatDate = (ts) => {
    if (!ts) return "—";
    const d = new Date(ts + "Z");
    return d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // Summary calculations
  const totalGrades = grades.length;
  const avgGrade = totalGrades > 0
    ? Math.round(grades.reduce((sum, g) => sum + g.nilai, 0) / totalGrades)
    : 0;

  const totalQuiz = quizResults.length;
  const gradedQuiz = quizResults.filter((q) => q.total_skor !== null);
  const avgQuiz = gradedQuiz.length > 0
    ? Math.round(
        gradedQuiz.reduce((sum, q) => sum + (q.total_skor / q.max_skor) * 100, 0) / gradedQuiz.length
      )
    : 0;

  const allScores = [
    ...grades.map((g) => g.nilai),
    ...gradedQuiz.map((q) => Math.round((q.total_skor / q.max_skor) * 100)),
  ];
  const overallAvg = allScores.length > 0
    ? Math.round(allScores.reduce((a, b) => a + b, 0) / allScores.length)
    : 0;

  const getNilaiColor = (nilai) => {
    if (nilai >= 90) return "nilai-excellent";
    if (nilai >= 80) return "nilai-good";
    if (nilai >= 70) return "nilai-average";
    if (nilai >= 60) return "nilai-below";
    return "nilai-poor";
  };

  return (
    <div className="rekap-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dn-panel">
        {/* Header */}
        <div className="dn-header">
          <div className="dn-header-left">
            <span className="dn-header-icon">📋</span>
            <div>
              <h3 className="dn-title">Daftar Nilai Saya</h3>
              <p className="dn-subtitle">{user.nama} — {activeKelas}</p>
            </div>
          </div>
          <button className="rekap-close" onClick={onClose}>✕</button>
        </div>

        {/* Summary Cards */}
        <div className="dn-summary-bar">
          <div className="dn-summary-card">
            <span className="dn-summary-icon">📊</span>
            <div className="dn-summary-info">
              <span className="dn-summary-value">{overallAvg}</span>
              <span className="dn-summary-label">Rata-rata Keseluruhan</span>
            </div>
          </div>
          <div className="dn-summary-card">
            <span className="dn-summary-icon">📝</span>
            <div className="dn-summary-info">
              <span className="dn-summary-value">{totalGrades}</span>
              <span className="dn-summary-label">Nilai Tugas</span>
            </div>
          </div>
          <div className="dn-summary-card">
            <span className="dn-summary-icon">🧩</span>
            <div className="dn-summary-info">
              <span className="dn-summary-value">{totalQuiz}</span>
              <span className="dn-summary-label">Quiz Dikerjakan</span>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="rekap-tabs">
          <button
            className={`rekap-tab ${tab === "tugas" ? "active" : ""}`}
            onClick={() => setTab("tugas")}
          >
            📝 Nilai Tugas {totalGrades > 0 && <span className="dn-tab-badge">{totalGrades}</span>}
          </button>
          <button
            className={`rekap-tab ${tab === "quiz" ? "active" : ""}`}
            onClick={() => setTab("quiz")}
          >
            🧩 Nilai Quiz {totalQuiz > 0 && <span className="dn-tab-badge">{totalQuiz}</span>}
          </button>
          <button
            className={`rekap-tab ${tab === "ringkasan" ? "active" : ""}`}
            onClick={() => setTab("ringkasan")}
          >
            📊 Ringkasan
          </button>
        </div>

        {/* Body */}
        <div className="rekap-body">
          {loading ? (
            <div className="dn-loading">
              <div className="dn-spinner"></div>
              <p>Memuat data nilai...</p>
            </div>
          ) : (
            <>
              {/* TAB: Nilai Tugas */}
              {tab === "tugas" && (
                <>
                  {grades.length === 0 ? (
                    <div className="dn-empty-state">
                      <span className="dn-empty-icon">📝</span>
                      <p className="dn-empty-text">Belum ada nilai tugas di kelas ini.</p>
                      <p className="dn-empty-hint">Nilai akan muncul setelah guru memberikan penilaian pada tugas kamu.</p>
                    </div>
                  ) : (
                    <div className="dn-grade-list">
                      {grades.map((g) => {
                        const ge = getGradeEmoji(g.nilai);
                        return (
                          <div key={g.id} className="dn-grade-card">
                            <div className="dn-grade-card-left">
                              <div className={`dn-grade-circle ${getNilaiColor(g.nilai)}`}>
                                {g.nilai}
                              </div>
                              <div className="dn-grade-detail">
                                <span className="dn-grade-assignment">
                                  {g.assignment_judul || "Tugas Belum Dikelompokkan"}
                                </span>
                                <span className="dn-grade-meta">
                                  Dinilai oleh {g.grader_nama} • {formatDate(g.timestamp)}
                                </span>
                              </div>
                            </div>
                            <div className="dn-grade-card-right">
                              <span className="dn-grade-tag">
                                {ge.emoji} {ge.label}
                              </span>
                              <span className="dn-grade-desc">{ge.desc}</span>
                            </div>
                          </div>
                        );
                      })}

                      {/* Average footer */}
                      {grades.length > 0 && (
                        <div className="dn-average-footer">
                          <span className="dn-average-label">Rata-rata Tugas</span>
                          <div className="dn-average-info">
                            <span className={`dn-grade-circle small ${getNilaiColor(avgGrade)}`}>
                              {avgGrade}
                            </span>
                            <span className="dn-average-grade-label">
                              {getGradeEmoji(avgGrade).emoji} {getGradeEmoji(avgGrade).label} — {getGradeEmoji(avgGrade).desc}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {/* TAB: Nilai Quiz */}
              {tab === "quiz" && (
                <>
                  {quizResults.length === 0 ? (
                    <div className="dn-empty-state">
                      <span className="dn-empty-icon">🧩</span>
                      <p className="dn-empty-text">Belum ada nilai quiz.</p>
                      <p className="dn-empty-hint">Kerjakan quiz yang diberikan guru untuk melihat hasilnya di sini.</p>
                    </div>
                  ) : (
                    <div className="dn-grade-list">
                      {quizResults.map((qr) => {
                        const isGraded = qr.total_skor !== null;
                        const pct = isGraded ? Math.round((qr.total_skor / qr.max_skor) * 100) : null;
                        const ge = pct !== null ? getGradeEmoji(pct) : null;
                        return (
                          <div key={qr.id} className="dn-grade-card dn-quiz-card">
                            <div className="dn-grade-card-left">
                              {isGraded ? (
                                <div className={`dn-grade-circle ${getNilaiColor(pct)}`}>
                                  {pct}
                                </div>
                              ) : (
                                <div className="dn-grade-circle nilai-pending">
                                  <span className="dn-pending-icon">⏳</span>
                                </div>
                              )}
                              <div className="dn-grade-detail">
                                <span className="dn-grade-assignment">
                                  🧩 {qr.quiz_judul}
                                </span>
                                <span className="dn-grade-meta">
                                  Skor: {qr.total_skor !== null ? `${qr.total_skor}/${qr.max_skor}` : "Menunggu penilaian"}
                                  {qr.skor_pg !== null && ` • PG: ${qr.skor_pg}`}
                                  {qr.skor_essay !== null && ` • Essay: ${qr.skor_essay}`}
                                </span>
                                <span className="dn-grade-meta">
                                  Dikerjakan: {formatDate(qr.submitted_at)}
                                  {qr.graded_at && ` • Dinilai: ${formatDate(qr.graded_at)}`}
                                </span>
                              </div>
                            </div>
                            <div className="dn-grade-card-right">
                              {isGraded && ge ? (
                                <>
                                  <span className="dn-grade-tag">
                                    {ge.emoji} {ge.label}
                                  </span>
                                  <span className="dn-grade-desc">{ge.desc}</span>
                                </>
                              ) : (
                                <span className="dn-pending-badge">Menunggu</span>
                              )}
                            </div>
                          </div>
                        );
                      })}

                      {/* Average footer */}
                      {gradedQuiz.length > 0 && (
                        <div className="dn-average-footer">
                          <span className="dn-average-label">Rata-rata Quiz</span>
                          <div className="dn-average-info">
                            <span className={`dn-grade-circle small ${getNilaiColor(avgQuiz)}`}>
                              {avgQuiz}
                            </span>
                            <span className="dn-average-grade-label">
                              {getGradeEmoji(avgQuiz).emoji} {getGradeEmoji(avgQuiz).label} — {getGradeEmoji(avgQuiz).desc}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {/* TAB: Ringkasan */}
              {tab === "ringkasan" && (
                <div className="dn-ringkasan">
                  {/* Overall score card */}
                  <div className="dn-ringkasan-hero">
                    <div className={`dn-ringkasan-score ${getNilaiColor(overallAvg)}`}>
                      <span className="dn-ringkasan-score-value">{overallAvg}</span>
                      <span className="dn-ringkasan-score-label">Nilai Rata-rata</span>
                    </div>
                    <div className="dn-ringkasan-grade-display">
                      <span className="dn-ringkasan-emoji">{getGradeEmoji(overallAvg).emoji}</span>
                      <span className="dn-ringkasan-grade-letter">Grade {getGradeEmoji(overallAvg).label}</span>
                      <span className="dn-ringkasan-grade-desc">{getGradeEmoji(overallAvg).desc}</span>
                    </div>
                  </div>

                  {/* Breakdown cards */}
                  <div className="dn-ringkasan-grid">
                    <div className="dn-ringkasan-card">
                      <div className="dn-ringkasan-card-header">
                        <span>📝 Nilai Tugas</span>
                      </div>
                      <div className="dn-ringkasan-card-body">
                        <div className="dn-ringkasan-stat">
                          <span className="dn-ringkasan-stat-label">Total Penilaian</span>
                          <span className="dn-ringkasan-stat-value">{totalGrades}</span>
                        </div>
                        <div className="dn-ringkasan-stat">
                          <span className="dn-ringkasan-stat-label">Rata-rata</span>
                          <span className="dn-ringkasan-stat-value">
                            {totalGrades > 0 ? avgGrade : "—"}
                          </span>
                        </div>
                        {totalGrades > 0 && (
                          <>
                            <div className="dn-ringkasan-stat">
                              <span className="dn-ringkasan-stat-label">Nilai Tertinggi</span>
                              <span className="dn-ringkasan-stat-value dn-stat-high">
                                {Math.max(...grades.map((g) => g.nilai))}
                              </span>
                            </div>
                            <div className="dn-ringkasan-stat">
                              <span className="dn-ringkasan-stat-label">Nilai Terendah</span>
                              <span className="dn-ringkasan-stat-value dn-stat-low">
                                {Math.min(...grades.map((g) => g.nilai))}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="dn-ringkasan-card">
                      <div className="dn-ringkasan-card-header">
                        <span>🧩 Nilai Quiz</span>
                      </div>
                      <div className="dn-ringkasan-card-body">
                        <div className="dn-ringkasan-stat">
                          <span className="dn-ringkasan-stat-label">Quiz Dikerjakan</span>
                          <span className="dn-ringkasan-stat-value">{totalQuiz}</span>
                        </div>
                        <div className="dn-ringkasan-stat">
                          <span className="dn-ringkasan-stat-label">Sudah Dinilai</span>
                          <span className="dn-ringkasan-stat-value">{gradedQuiz.length}</span>
                        </div>
                        <div className="dn-ringkasan-stat">
                          <span className="dn-ringkasan-stat-label">Rata-rata</span>
                          <span className="dn-ringkasan-stat-value">
                            {gradedQuiz.length > 0 ? avgQuiz : "—"}
                          </span>
                        </div>
                        {gradedQuiz.length > 0 && (
                          <>
                            <div className="dn-ringkasan-stat">
                              <span className="dn-ringkasan-stat-label">Skor Tertinggi</span>
                              <span className="dn-ringkasan-stat-value dn-stat-high">
                                {Math.max(...gradedQuiz.map((q) => Math.round((q.total_skor / q.max_skor) * 100)))}
                              </span>
                            </div>
                            <div className="dn-ringkasan-stat">
                              <span className="dn-ringkasan-stat-label">Skor Terendah</span>
                              <span className="dn-ringkasan-stat-value dn-stat-low">
                                {Math.min(...gradedQuiz.map((q) => Math.round((q.total_skor / q.max_skor) * 100)))}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Grade distribution */}
                  {allScores.length > 0 && (
                    <div className="dn-ringkasan-distribution">
                      <h4 className="dn-distribution-title">Distribusi Nilai</h4>
                      <div className="dn-distribution-bars">
                        {[
                          { label: "A (90-100)", emoji: "⭐", min: 90, max: 100 },
                          { label: "B (80-89)", emoji: "👍", min: 80, max: 89 },
                          { label: "C (70-79)", emoji: "✅", min: 70, max: 79 },
                          { label: "D (60-69)", emoji: "📝", min: 60, max: 69 },
                          { label: "E (<60)", emoji: "❌", min: 0, max: 59 },
                        ].map((range) => {
                          const count = allScores.filter(
                            (s) => s >= range.min && s <= range.max
                          ).length;
                          const pct = allScores.length > 0
                            ? Math.round((count / allScores.length) * 100)
                            : 0;
                          return (
                            <div key={range.label} className="dn-distribution-row">
                              <span className="dn-dist-label">{range.emoji} {range.label}</span>
                              <div className="dn-dist-bar-track">
                                <div
                                  className="dn-dist-bar-fill"
                                  style={{ width: `${pct}%` }}
                                ></div>
                              </div>
                              <span className="dn-dist-count">{count}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
