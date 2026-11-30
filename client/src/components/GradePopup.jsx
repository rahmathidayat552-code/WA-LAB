import { useState, useEffect, useRef } from "react";

function getGradeEmoji(nilai) {
  if (nilai >= 90) return { emoji: "⭐", label: "A", desc: "Sangat Baik" };
  if (nilai >= 80) return { emoji: "👍", label: "B", desc: "Baik" };
  if (nilai >= 70) return { emoji: "✅", label: "C", desc: "Cukup" };
  if (nilai >= 60) return { emoji: "📝", label: "D", desc: "Kurang" };
  return { emoji: "❌", label: "E", desc: "Sangat Kurang" };
}

const QUICK_PICKS = [100, 95, 90, 85, 80, 75, 70, 65, 60, 50];

export { getGradeEmoji };

export default function GradePopup({ msg, existingGrade, onSave, onClose }) {
  const [nilai, setNilai] = useState(existingGrade ? existingGrade.nilai : 85);
  const [error, setError] = useState("");
  const popupRef = useRef(null);
  const inputRef = useRef(null);

  const grade = getGradeEmoji(nilai);

  // Focus input on mount
  useEffect(() => {
    inputRef.current?.select();
  }, []);

  // Close on outside click
  useEffect(() => {
    const handleClick = (e) => {
      if (popupRef.current && !popupRef.current.contains(e.target)) {
        onClose();
      }
    };
    // Delay listener to prevent immediate close
    const timer = setTimeout(() => {
      document.addEventListener("mousedown", handleClick);
    }, 100);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", handleClick);
    };
  }, [onClose]);

  // Close on Escape
  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const handleNilaiChange = (e) => {
    const raw = e.target.value;
    if (raw === "") {
      setNilai(0);
      return;
    }
    const v = parseInt(raw, 10);
    if (isNaN(v)) return;
    setNilai(Math.max(0, Math.min(100, v)));
    setError("");
  };

  const handleSliderChange = (e) => {
    setNilai(parseInt(e.target.value, 10));
    setError("");
  };

  const handleQuickPick = (v) => {
    setNilai(v);
    setError("");
  };

  const handleSave = () => {
    if (nilai < 0 || nilai > 100) {
      setError("Nilai harus 0-100");
      return;
    }
    onSave(nilai);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSave();
    }
  };

  return (
    <div className="grade-popup-overlay">
      <div className="grade-popup" ref={popupRef}>
        <div className="grade-popup-header">
          <span className="grade-popup-title">📊 Beri Nilai</span>
          <button className="grade-popup-close" onClick={onClose}>✕</button>
        </div>

        <div className="grade-popup-student">
          <span className="grade-popup-student-label">Siswa:</span>
          <span className="grade-popup-student-name">{msg.sender_nama}</span>
        </div>

        {msg.file_name && (
          <div className="grade-popup-file">
            <span>📎</span>
            <span className="grade-popup-file-name">{msg.file_name}</span>
          </div>
        )}

        <div className="grade-popup-emoji-display">
          <span className="grade-popup-emoji">{grade.emoji}</span>
          <span className="grade-popup-grade-label">Grade {grade.label}</span>
          <span className="grade-popup-grade-desc">{grade.desc}</span>
        </div>

        <div className="grade-popup-input-group">
          <label className="grade-popup-label">Nilai (0-100):</label>
          <input
            ref={inputRef}
            type="number"
            min="0"
            max="100"
            value={nilai}
            onChange={handleNilaiChange}
            onKeyDown={handleKeyDown}
            className="grade-popup-input"
          />
        </div>

        <input
          type="range"
          min="0"
          max="100"
          value={nilai}
          onChange={handleSliderChange}
          className="grade-popup-slider"
        />
        <div className="grade-popup-slider-labels">
          <span>0</span>
          <span>50</span>
          <span>100</span>
        </div>

        <div className="grade-popup-quick">
          <label className="grade-popup-label">Nilai Cepat:</label>
          <div className="grade-popup-quick-btns">
            {QUICK_PICKS.map((v) => (
              <button
                key={v}
                type="button"
                className={`grade-quick-btn ${nilai === v ? "active" : ""}`}
                onClick={() => handleQuickPick(v)}
              >
                {getGradeEmoji(v).emoji} {v}
              </button>
            ))}
          </div>
        </div>

        {error && <p className="grade-popup-error">{error}</p>}

        <div className="grade-popup-actions">
          <button className="grade-popup-cancel" onClick={onClose}>Batal</button>
          <button className="grade-popup-save" onClick={handleSave}>
            {existingGrade ? "Update Nilai" : "Simpan Nilai"}
          </button>
        </div>
      </div>
    </div>
  );
}
