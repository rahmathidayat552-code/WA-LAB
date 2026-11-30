import { useState } from "react";

export default function TambahSoalForm({ type, existing, onSave, onCancel }) {
  const [pertanyaan, setPertanyaan] = useState(existing?.pertanyaan || "");
  const [opsiA, setOpsiA] = useState(existing?.opsi_a || "");
  const [opsiB, setOpsiB] = useState(existing?.opsi_b || "");
  const [opsiC, setOpsiC] = useState(existing?.opsi_c || "");
  const [opsiD, setOpsiD] = useState(existing?.opsi_d || "");
  const [kunciJawaban, setKunciJawaban] = useState(existing?.kunci_jawaban || "");
  const [poin, setPoin] = useState(existing?.poin || 10);
  const [error, setError] = useState("");

  const isPg = type === "pg";

  const handleSave = () => {
    setError("");

    if (!pertanyaan.trim()) {
      setError("Pertanyaan wajib diisi.");
      return;
    }

    if (isPg) {
      if (!opsiA.trim() || !opsiB.trim()) {
        setError("Minimal opsi A dan B harus diisi.");
        return;
      }
      if (!kunciJawaban) {
        setError("Pilih kunci jawaban yang benar.");
        return;
      }
    }

    onSave({
      tipe: type,
      pertanyaan: pertanyaan.trim(),
      opsi_a: isPg ? opsiA.trim() : null,
      opsi_b: isPg ? opsiB.trim() : null,
      opsi_c: isPg ? opsiC.trim() || null : null,
      opsi_d: isPg ? opsiD.trim() || null : null,
      kunci_jawaban: isPg ? kunciJawaban : null,
      poin: parseInt(poin) || 10,
    });
  };

  return (
    <div className="tambah-soal-form">
      <div className="tambah-soal-header">
        <span className={`quiz-question-type ${type}`}>
          {isPg ? "Pilihan Ganda" : "Essay"}
        </span>
        <span className="tambah-soal-title">
          {existing ? "Edit Soal" : "Tambah Soal Baru"}
        </span>
      </div>

      <div className="quiz-form-group">
        <label className="quiz-label">Pertanyaan *</label>
        <textarea
          className="quiz-textarea"
          placeholder="Tulis pertanyaan di sini..."
          value={pertanyaan}
          onChange={(e) => setPertanyaan(e.target.value)}
          rows={3}
        />
      </div>

      {isPg && (
        <>
          <div className="pg-options">
            {[
              { label: "A", value: opsiA, setter: setOpsiA, key: "a" },
              { label: "B", value: opsiB, setter: setOpsiB, key: "b" },
              { label: "C", value: opsiC, setter: setOpsiC, key: "c" },
              { label: "D", value: opsiD, setter: setOpsiD, key: "d" },
            ].map(({ label, value, setter, key }) => (
              <div key={key} className="pg-option-row">
                <label
                  className={`pg-option-radio ${kunciJawaban === key ? "selected" : ""}`}
                  title="Klik untuk set sebagai jawaban benar"
                >
                  <input
                    type="radio"
                    name="kunci"
                    checked={kunciJawaban === key}
                    onChange={() => setKunciJawaban(key)}
                  />
                  <span className="pg-option-letter">{label}</span>
                </label>
                <input
                  className="quiz-input"
                  placeholder={`Opsi ${label}${key === "a" || key === "b" ? " *" : " (opsional)"}`}
                  value={value}
                  onChange={(e) => setter(e.target.value)}
                />
              </div>
            ))}
          </div>

          {kunciJawaban && (
            <p className="pg-kunci-info">
              ✅ Kunci jawaban: <strong>{kunciJawaban.toUpperCase()}</strong>
            </p>
          )}
        </>
      )}

      <div className="quiz-form-group poin-group">
        <label className="quiz-label">Poin</label>
        <input
          type="number"
          min="1"
          max="100"
          value={poin}
          onChange={(e) => setPoin(e.target.value)}
          className="quiz-poin-input"
        />
      </div>

      {error && <p className="quiz-error">{error}</p>}

      <div className="tambah-soal-actions">
        <button className="quiz-btn-secondary" onClick={onCancel}>Batal</button>
        <button className="quiz-btn-primary" onClick={handleSave}>
          {existing ? "Simpan Perubahan" : "Tambah Soal"}
        </button>
      </div>
    </div>
  );
}
