import { useEffect, useState, useRef } from "react";

export default function GameBuatGame({ user, activeKelas, onClose, onPublished }) {
  const dialogRef = useRef(null);
  const [judul, setJudul] = useState("");
  const [timerPerSoal, setTimerPerSoal] = useState(15);
  const [penaltyThreshold, setPenaltyThreshold] = useState(50);
  const [penaltyQuizId, setPenaltyQuizId] = useState("");
  const [publishedQuizzes, setPublishedQuizzes] = useState([]);
  
  const [gameId, setGameId] = useState(null);
  const [questions, setQuestions] = useState([]);
  
  // Soal Form
  const [pertanyaan, setPertanyaan] = useState("");
  const [opsiA, setOpsiA] = useState("");
  const [opsiB, setOpsiB] = useState("");
  const [opsiC, setOpsiC] = useState("");
  const [opsiD, setOpsiD] = useState("");
  const [kunci, setKunci] = useState("a");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [step, setStep] = useState(1); // 1=config, 2=soal, 3=publish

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

  // Load quizzes for penalty selection
  useEffect(() => {
    fetch(`/api/quizzes/${encodeURIComponent(activeKelas)}`)
      .then((res) => res.json())
      .then((data) => {
        setPublishedQuizzes(data.filter(q => q.status === "published"));
      })
      .catch(() => {});
  }, [activeKelas]);

  // Step 1: Create Game
  const handleCreateGame = async () => {
    if (!judul.trim()) {
      setError("Judul game wajib diisi.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kelas: activeKelas,
          judul: judul.trim(),
          created_by: user.id,
          created_by_nama: user.nama,
          timer_per_soal: timerPerSoal,
          penalty_quiz_id: penaltyQuizId || null,
          penalty_threshold: penaltyThreshold,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal membuat game.");
        return;
      }
      setGameId(data.id);
      setStep(2);
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Add Question
  const handleAddQuestion = async (e) => {
    e.preventDefault();
    if (!pertanyaan.trim() || !opsiA.trim() || !opsiB.trim() || !opsiC.trim() || !opsiD.trim()) {
      setError("Semua field soal wajib diisi.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`/api/games/${gameId}/questions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pertanyaan: pertanyaan.trim(),
          opsi_a: opsiA.trim(),
          opsi_b: opsiB.trim(),
          opsi_c: opsiC.trim(),
          opsi_d: opsiD.trim(),
          kunci_jawaban: kunci,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal menambah soal.");
        return;
      }
      setQuestions([...questions, data]);
      // Reset form
      setPertanyaan("");
      setOpsiA("");
      setOpsiB("");
      setOpsiC("");
      setOpsiD("");
      setKunci("a");
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteQuestion = async (qid) => {
    if (!confirm("Hapus soal ini?")) return;
    try {
      await fetch(`/api/games/${gameId}/questions/${qid}`, { method: "DELETE" });
      setQuestions(questions.filter((q) => q.id !== qid));
    } catch {
      alert("Gagal menghapus soal");
    }
  };

  // Step 3: Publish
  const handlePublish = async () => {
    if (questions.length < 3) {
      setError("Minimal 3 soal untuk memulai game.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`/api/games/${gameId}/publish`, { method: "PUT" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal mempublish game.");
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

  return (
    <dialog ref={dialogRef} className="buat-game-dialog">
      <div className="buat-game-header">
        <div className="buat-game-header-title">
          <span className="icon">🏁</span>
          <h3>Buat Quiz Race</h3>
        </div>
        <button onClick={closeDialog} className="close-btn" disabled={loading}>✖</button>
      </div>

      <div className="buat-game-body">
        {/* STEPPER INDICATOR */}
        <div className="buat-game-stepper">
          <div className={`step-item ${step >= 1 ? 'active' : ''}`}>
            <div className="step-circle">1</div>
            <span>Pengaturan</span>
          </div>
          <div className={`step-line ${step >= 2 ? 'active' : ''}`}></div>
          <div className={`step-item ${step >= 2 ? 'active' : ''}`}>
            <div className="step-circle">2</div>
            <span>Soal</span>
          </div>
          <div className={`step-line ${step >= 3 ? 'active' : ''}`}></div>
          <div className={`step-item ${step >= 3 ? 'active' : ''}`}>
            <div className="step-circle">3</div>
            <span>Publish</span>
          </div>
        </div>

        {error && <div className="error-banner slide-up">⚠️ {error}</div>}

        <div className="buat-game-content">
          {/* STEP 1: CONFIG */}
          {step === 1 && (
            <div className="form-step fade-in">
              <div className="form-group">
                <label>Judul Game</label>
                <input
                  type="text"
                  value={judul}
                  onChange={(e) => setJudul(e.target.value)}
                  placeholder="Misal: Review Materi Jaringan Dasar"
                  className="input-field"
                  maxLength={50}
                />
              </div>
              
              <div className="form-group">
                <label>Waktu Per Soal</label>
                <div className="timer-options">
                  {[5, 10, 15, 20, 30].map(t => (
                    <button
                      key={t}
                      className={`timer-btn ${timerPerSoal === t ? 'selected' : ''}`}
                      onClick={() => setTimerPerSoal(t)}
                    >
                      ⏱️ {t}s
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-group penalty-group">
                <label>Tugas Penalti (Untuk Siswa Kalah)</label>
                <select
                  value={penaltyQuizId}
                  onChange={(e) => setPenaltyQuizId(e.target.value)}
                  className="input-field penalty-select"
                >
                  <option value="">-- Tidak ada penalti --</option>
                  {publishedQuizzes.map(q => (
                    <option key={q.id} value={q.id}>{q.judul}</option>
                  ))}
                </select>
                <span className="help-text">Siswa yang kalah akan otomatis mendapat tugas ini.</span>
              </div>

              {penaltyQuizId && (
                <div className="form-group penalty-threshold-group slide-up">
                  <label>Batas Kalah (Threshold)</label>
                  <div className="range-slider-container">
                    <input
                      type="range"
                      min="10"
                      max="90"
                      step="10"
                      value={penaltyThreshold}
                      onChange={(e) => setPenaltyThreshold(Number(e.target.value))}
                      className="threshold-slider"
                    />
                    <div className="threshold-value">{penaltyThreshold}%</div>
                  </div>
                  <div className="help-text text-center">
                    Siswa kalah jika skor akhirnya di bawah <strong>{penaltyThreshold}%</strong> dari Top Score.
                  </div>
                </div>
              )}

              <button
                className="btn-primary w-100 mt-20"
                onClick={handleCreateGame}
                disabled={loading || !judul.trim()}
              >
                {loading ? "Menyimpan..." : "Lanjut: Input Soal ➔"}
              </button>
            </div>
          )}

          {/* STEP 2: SOAL */}
          {step === 2 && (
            <div className="form-step fade-in">
              
              <div className="soal-list-container">
                <div className="soal-list-header">
                  <h4>Daftar Soal ({questions.length})</h4>
                  <span className={`soal-requirement ${questions.length >= 3 ? 'met' : ''}`}>
                    Min. 3 Soal
                  </span>
                </div>

                <div className="soal-list-scroll">
                  {questions.length === 0 ? (
                    <div className="empty-soal-state">
                      <span className="empty-icon">📝</span>
                      <p>Belum ada soal yang ditambahkan.<br/>Silakan isi form di bawah.</p>
                    </div>
                  ) : (
                    <div className="soal-cards">
                      {questions.map((q, i) => (
                        <div key={q.id} className="soal-card pop-in">
                          <div className="soal-card-header">
                            <span className="soal-number">Soal {i+1}</span>
                            <button onClick={() => handleDeleteQuestion(q.id)} className="btn-delete-icon" title="Hapus Soal">🗑️</button>
                          </div>
                          <p className="soal-text">{q.pertanyaan}</p>
                          <div className="soal-answer">
                            <span className="kunci-badge">Kunci: {q.kunci_jawaban.toUpperCase()}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="tambah-soal-box">
                <h5>Form Tambah Soal Baru</h5>
                <div className="form-group">
                  <textarea
                    value={pertanyaan}
                    onChange={(e) => setPertanyaan(e.target.value)}
                    placeholder="Tuliskan pertanyaan di sini..."
                    className="input-field textarea-soal"
                    rows={2}
                  />
                </div>
                
                <div className="opsi-grid">
                  <div className={`opsi-input-wrapper ${kunci === 'a' ? 'is-kunci' : ''}`}>
                    <span className="opsi-label">A</span>
                    <input type="text" value={opsiA} onChange={(e)=>setOpsiA(e.target.value)} placeholder="Opsi A" className="input-field" />
                  </div>
                  <div className={`opsi-input-wrapper ${kunci === 'b' ? 'is-kunci' : ''}`}>
                    <span className="opsi-label">B</span>
                    <input type="text" value={opsiB} onChange={(e)=>setOpsiB(e.target.value)} placeholder="Opsi B" className="input-field" />
                  </div>
                  <div className={`opsi-input-wrapper ${kunci === 'c' ? 'is-kunci' : ''}`}>
                    <span className="opsi-label">C</span>
                    <input type="text" value={opsiC} onChange={(e)=>setOpsiC(e.target.value)} placeholder="Opsi C" className="input-field" />
                  </div>
                  <div className={`opsi-input-wrapper ${kunci === 'd' ? 'is-kunci' : ''}`}>
                    <span className="opsi-label">D</span>
                    <input type="text" value={opsiD} onChange={(e)=>setOpsiD(e.target.value)} placeholder="Opsi D" className="input-field" />
                  </div>
                </div>

                <div className="kunci-selector mt-10">
                  <label>Pilih Kunci Jawaban:</label>
                  <div className="kunci-buttons">
                    {['a','b','c','d'].map(k => (
                      <button 
                        key={k} 
                        className={`kunci-btn ${kunci === k ? 'selected' : ''}`}
                        onClick={() => setKunci(k)}
                      >
                        {k.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>

                <button 
                  className="btn-add-soal mt-15" 
                  onClick={handleAddQuestion}
                  disabled={loading || !pertanyaan.trim()}
                >
                  <span className="icon">➕</span> Tambahkan Soal Ini
                </button>
              </div>

              <div className="step-actions mt-20">
                <button className="btn-secondary" onClick={() => setStep(1)}>⬅ Kembali</button>
                <button
                  className="btn-primary"
                  onClick={() => setStep(3)}
                  disabled={questions.length < 3}
                >
                  Lanjut ke Publish ➔
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: PUBLISH */}
          {step === 3 && (
            <div className="form-step fade-in">
              <div className="publish-summary-card">
                <div className="summary-icon">🚀</div>
                <h2>{judul}</h2>
                
                <div className="summary-stats">
                  <div className="stat-item">
                    <span className="stat-value">{questions.length}</span>
                    <span className="stat-label">Total Soal</span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-value">{timerPerSoal}s</span>
                    <span className="stat-label">Timer/Soal</span>
                  </div>
                </div>

                <div className="summary-penalty">
                  {penaltyQuizId ? (
                    <div className="penalty-alert active">
                      <span className="icon">⚠️</span>
                      <div className="penalty-text">
                        <strong>Hukuman Aktif!</strong>
                        <span>Siswa kalah (skor &lt; {penaltyThreshold}%) wajib mengerjakan quiz penalti.</span>
                      </div>
                    </div>
                  ) : (
                    <div className="penalty-alert inactive">
                      <span className="icon">✅</span>
                      <span>Tidak ada sistem penalti (Bermain aman)</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="publish-info">
                <p>Saat dipublish, game akan muncul di Timeline Chat kelas <strong>{activeKelas}</strong>.</p>
                <p>Siswa bisa bergabung ke Lobby, dan Anda (Guru) yang memegang kendali untuk memulai permainan.</p>
              </div>

              <div className="step-actions mt-20">
                <button className="btn-secondary" onClick={() => setStep(2)}>⬅ Kembali Edit</button>
                <button
                  className="btn-publish-final pulse"
                  onClick={handlePublish}
                  disabled={loading}
                >
                  {loading ? "Mempublish..." : "🚀 PUBLISH GAME SEKARANG"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
