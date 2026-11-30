import { useEffect, useState, useRef } from "react";
import TambahSoalForm from "./TambahSoalForm.jsx";

export default function BuatSoal({ user, activeKelas, onClose, onPublished }) {
  const dialogRef = useRef(null);
  const [judul, setJudul] = useState("");
  const [deskripsi, setDeskripsi] = useState("");
  const [durasiMenit, setDurasiMenit] = useState(30);
  const [timerEnabled, setTimerEnabled] = useState(false);
  const [acakSoal, setAcakSoal] = useState(false);
  const [bolehUlang, setBolehUlang] = useState(false);
  const [targetType, setTargetType] = useState("semua");
  const [targetIds, setTargetIds] = useState([]);
  const [students, setStudents] = useState([]);

  const [quizId, setQuizId] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [addFormType, setAddFormType] = useState("pg");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [step, setStep] = useState(1); // 1=config, 2=soal, 3=target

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

  // Load students for target selection
  useEffect(() => {
    fetch(`/api/students/${encodeURIComponent(activeKelas)}`)
      .then((res) => res.json())
      .then(setStudents)
      .catch(() => {});
  }, [activeKelas]);

  // Create draft quiz
  const handleCreateDraft = async () => {
    if (!judul.trim()) {
      setError("Judul soal wajib diisi.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/quizzes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kelas: activeKelas,
          judul: judul.trim(),
          deskripsi: deskripsi.trim() || null,
          created_by: user.id,
          created_by_nama: user.nama,
          durasi_menit: timerEnabled ? durasiMenit : null,
          acak_soal: acakSoal,
          boleh_ulang: bolehUlang,
          target_type: targetType,
          target_ids: targetType === "individu" ? targetIds : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal membuat quiz.");
        return;
      }
      setQuizId(data.id);
      setStep(2);
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  };

  // Add question
  const handleAddQuestion = async (questionData) => {
    setError("");
    try {
      const res = await fetch(`/api/quizzes/${quizId}/questions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(questionData),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal menambah soal.");
        return;
      }
      setQuestions((prev) => [...prev, data]);
      setShowAddForm(false);
    } catch {
      setError("Gagal terhubung ke server.");
    }
  };

  // Edit question
  const handleEditQuestion = async (questionData) => {
    setError("");
    try {
      const res = await fetch(`/api/quiz-questions/${editingQuestion.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(questionData),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal mengubah soal.");
        return;
      }
      setQuestions((prev) => prev.map((q) => (q.id === data.id ? data : q)));
      setEditingQuestion(null);
    } catch {
      setError("Gagal terhubung ke server.");
    }
  };

  // Delete question
  const handleDeleteQuestion = async (qId) => {
    if (!confirm("Hapus soal ini?")) return;
    try {
      await fetch(`/api/quiz-questions/${qId}`, { method: "DELETE" });
      setQuestions((prev) => prev.filter((q) => q.id !== qId));
    } catch {
      setError("Gagal menghapus soal.");
    }
  };

  // Toggle student target
  const handleToggleStudent = (studentId) => {
    setTargetIds((prev) =>
      prev.includes(studentId)
        ? prev.filter((id) => id !== studentId)
        : [...prev, studentId]
    );
  };

  // Publish quiz
  const handlePublish = async () => {
    if (questions.length === 0) {
      setError("Tambahkan minimal 1 soal.");
      return;
    }

    // Update config before publish
    if (targetType === "individu" && targetIds.length === 0) {
      setError("Pilih minimal 1 siswa target.");
      return;
    }

    setError("");
    setLoading(true);
    try {
      // Update quiz config
      await fetch(`/api/quizzes/${quizId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          judul: judul.trim(),
          deskripsi: deskripsi.trim() || null,
          durasi_menit: timerEnabled ? durasiMenit : null,
          acak_soal: acakSoal,
          boleh_ulang: bolehUlang,
          target_type: targetType,
          target_ids: targetType === "individu" ? targetIds : null,
        }),
      });

      // Publish
      const res = await fetch(`/api/quizzes/${quizId}/publish`, { method: "PUT" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal publish quiz.");
        return;
      }
      onPublished(data);
      closeDialog();
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  };

  // Delete draft
  const handleDeleteDraft = async () => {
    if (!quizId) { closeDialog(); return; }
    if (!confirm("Hapus draft soal ini?")) return;
    try {
      await fetch(`/api/quizzes/${quizId}`, { method: "DELETE" });
    } catch { /* ignore */ }
    closeDialog();
  };

  return (
    <dialog ref={dialogRef} className="quiz-dialog" onCancel={handleDeleteDraft}>
      <div className="quiz-panel">
        <div className="quiz-panel-header">
          <h3 className="quiz-panel-title">📝 Buat Paket Soal</h3>
          <div className="quiz-steps">
            <span className={`quiz-step ${step >= 1 ? "active" : ""}`}>1. Konfigurasi</span>
            <span className="quiz-step-divider">→</span>
            <span className={`quiz-step ${step >= 2 ? "active" : ""}`}>2. Soal</span>
            <span className="quiz-step-divider">→</span>
            <span className={`quiz-step ${step >= 3 ? "active" : ""}`}>3. Kirim</span>
          </div>
          <button className="quiz-panel-close" onClick={handleDeleteDraft}>✕</button>
        </div>

        <div className="quiz-panel-body">
          {/* STEP 1: Config */}
          {step === 1 && (
            <div className="quiz-config">
              <div className="quiz-form-group">
                <label className="quiz-label">Judul Soal *</label>
                <input
                  className="quiz-input"
                  placeholder="Contoh: UTS Jaringan Komputer"
                  value={judul}
                  onChange={(e) => setJudul(e.target.value)}
                />
              </div>

              <div className="quiz-form-group">
                <label className="quiz-label">Deskripsi (opsional)</label>
                <textarea
                  className="quiz-textarea"
                  placeholder="Materi yang diujikan, petunjuk pengerjaan, dll."
                  value={deskripsi}
                  onChange={(e) => setDeskripsi(e.target.value)}
                  rows={3}
                />
              </div>

              <div className="quiz-config-section">
                <h4 className="quiz-config-title">⚙️ Pengaturan</h4>

                <label className="quiz-toggle">
                  <input
                    type="checkbox"
                    checked={timerEnabled}
                    onChange={(e) => setTimerEnabled(e.target.checked)}
                  />
                  <span className="quiz-toggle-label">⏱️ Batas Waktu</span>
                  {timerEnabled && (
                    <span className="quiz-toggle-extra">
                      <input
                        type="number"
                        min="1"
                        max="300"
                        value={durasiMenit}
                        onChange={(e) => setDurasiMenit(parseInt(e.target.value) || 1)}
                        className="quiz-duration-input"
                      />
                      <span>menit</span>
                    </span>
                  )}
                </label>

                <label className="quiz-toggle">
                  <input
                    type="checkbox"
                    checked={acakSoal}
                    onChange={(e) => setAcakSoal(e.target.checked)}
                  />
                  <span className="quiz-toggle-label">🔀 Acak Urutan Soal</span>
                </label>

                <label className="quiz-toggle">
                  <input
                    type="checkbox"
                    checked={bolehUlang}
                    onChange={(e) => setBolehUlang(e.target.checked)}
                  />
                  <span className="quiz-toggle-label">🔄 Siswa Boleh Submit Ulang</span>
                </label>
              </div>

              {error && <p className="quiz-error">{error}</p>}

              <div className="quiz-actions">
                <button className="quiz-btn-secondary" onClick={handleDeleteDraft}>Batal</button>
                <button className="quiz-btn-primary" onClick={handleCreateDraft} disabled={loading}>
                  {loading ? "Menyimpan..." : "Lanjut → Tambah Soal"}
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Questions */}
          {step === 2 && (
            <div className="quiz-questions-step">
              <div className="quiz-info-bar">
                <span>📋 <strong>{judul}</strong></span>
                <span className="quiz-info-count">{questions.length} soal</span>
              </div>

              {questions.length === 0 && (
                <p className="quiz-empty">Belum ada soal. Mulai tambahkan soal di bawah.</p>
              )}

              {questions.map((q, idx) => (
                <div key={q.id} className="quiz-question-item">
                  <div className="quiz-question-header">
                    <span className="quiz-question-num">#{idx + 1}</span>
                    <span className={`quiz-question-type ${q.tipe}`}>
                      {q.tipe === "pg" ? "Pilihan Ganda" : "Essay"}
                    </span>
                    <span className="quiz-question-poin">{q.poin} poin</span>
                    <div className="quiz-question-actions">
                      <button onClick={() => setEditingQuestion(q)} title="Edit">✏️</button>
                      <button onClick={() => handleDeleteQuestion(q.id)} title="Hapus">🗑️</button>
                    </div>
                  </div>
                  <p className="quiz-question-text">{q.pertanyaan}</p>
                  {q.tipe === "pg" && (
                    <div className="quiz-question-options">
                      {["a", "b", "c", "d"].map((opt) =>
                        q[`opsi_${opt}`] ? (
                          <span
                            key={opt}
                            className={`quiz-option-preview ${q.kunci_jawaban === opt ? "correct" : ""}`}
                          >
                            {opt.toUpperCase()}. {q[`opsi_${opt}`]}
                          </span>
                        ) : null
                      )}
                    </div>
                  )}
                </div>
              ))}

              {/* Add/Edit form */}
              {(showAddForm || editingQuestion) && (
                <TambahSoalForm
                  type={editingQuestion ? editingQuestion.tipe : addFormType}
                  existing={editingQuestion}
                  onSave={editingQuestion ? handleEditQuestion : handleAddQuestion}
                  onCancel={() => { setShowAddForm(false); setEditingQuestion(null); }}
                />
              )}

              {!showAddForm && !editingQuestion && (
                <div className="quiz-add-buttons">
                  <button
                    className="quiz-btn-add"
                    onClick={() => { setAddFormType("pg"); setShowAddForm(true); }}
                  >
                    ＋ Tambah Soal PG
                  </button>
                  <button
                    className="quiz-btn-add essay"
                    onClick={() => { setAddFormType("essay"); setShowAddForm(true); }}
                  >
                    ＋ Tambah Soal Essay
                  </button>
                </div>
              )}

              {error && <p className="quiz-error">{error}</p>}

              <div className="quiz-actions">
                <button className="quiz-btn-secondary" onClick={() => setStep(1)}>← Kembali</button>
                <button
                  className="quiz-btn-primary"
                  onClick={() => { if (questions.length === 0) { setError("Tambahkan minimal 1 soal."); return; } setStep(3); }}
                >
                  Lanjut → Pilih Target
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Target & Publish */}
          {step === 3 && (
            <div className="quiz-target-step">
              <div className="quiz-info-bar">
                <span>📋 <strong>{judul}</strong> · {questions.length} soal</span>
                {timerEnabled && <span>⏱️ {durasiMenit} menit</span>}
                {acakSoal && <span>🔀 Acak</span>}
                {bolehUlang && <span>🔄 Boleh ulang</span>}
              </div>

              <div className="quiz-target-section">
                <h4 className="quiz-config-title">🎯 Kirim Soal Ke</h4>

                <label className="quiz-radio">
                  <input
                    type="radio"
                    name="target"
                    checked={targetType === "semua"}
                    onChange={() => setTargetType("semua")}
                  />
                  <span>Semua Siswa di {activeKelas}</span>
                </label>

                <label className="quiz-radio">
                  <input
                    type="radio"
                    name="target"
                    checked={targetType === "individu"}
                    onChange={() => setTargetType("individu")}
                  />
                  <span>Pilih Siswa Tertentu</span>
                </label>

                {targetType === "individu" && (
                  <div className="quiz-student-list">
                    {students.length === 0 ? (
                      <p className="quiz-empty">Belum ada siswa terdaftar di kelas ini.</p>
                    ) : (
                      <>
                        <div className="quiz-select-all">
                          <button
                            className="quiz-btn-mini"
                            onClick={() => setTargetIds(students.map((s) => s.id))}
                          >
                            Pilih Semua
                          </button>
                          <button
                            className="quiz-btn-mini"
                            onClick={() => setTargetIds([])}
                          >
                            Hapus Semua
                          </button>
                          <span className="quiz-selected-count">
                            {targetIds.length}/{students.length} dipilih
                          </span>
                        </div>
                        {students.map((s) => (
                          <label key={s.id} className="quiz-student-item">
                            <input
                              type="checkbox"
                              checked={targetIds.includes(s.id)}
                              onChange={() => handleToggleStudent(s.id)}
                            />
                            <span>{s.nama}</span>
                          </label>
                        ))}
                      </>
                    )}
                  </div>
                )}
              </div>

              {error && <p className="quiz-error">{error}</p>}

              <div className="quiz-actions">
                <button className="quiz-btn-secondary" onClick={() => setStep(2)}>← Kembali</button>
                <button className="quiz-btn-publish" onClick={handlePublish} disabled={loading}>
                  {loading ? "Mengirim..." : `📤 Kirim Soal (${questions.length} soal)`}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
