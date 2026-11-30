import { useState } from "react";
import { getGradeEmoji } from "./GradePopup.jsx";

export default function RekapNilai({
  user,
  grades,
  assignments,
  activeKelas,
  chatPaused,
  guruOnlyChat,
  resetRequests = [],
  onToggleChatPaused,
  onToggleGuruOnlyChat,
  onCreateAssignment,
  onAssignGrades,
  onDeleteAssignment,
  onConfirmResetRequest,
  onClose,
}) {
  const [tab, setTab] = useState("semua"); // semua | tugas | buat
  const [judul, setJudul] = useState("");
  const [tagInput, setTagInput] = useState("");
  const [selectedGradeIds, setSelectedGradeIds] = useState([]);
  const [assigningTo, setAssigningTo] = useState(null); // assignment id being assigned to
  const [tagFilter, setTagFilter] = useState("semua");

  const isGuru = user.role === "guru";

  // Filter grades for siswa: only their own
  const visibleGrades = isGuru
    ? grades
    : grades.filter((g) => g.student_id === user.id);

  // Unassigned grades
  const unassignedGrades = visibleGrades.filter((g) => !g.assignment_id);

  // Group grades by assignment
  const gradesByAssignment = {};
  for (const g of visibleGrades) {
    if (g.assignment_id) {
      if (!gradesByAssignment[g.assignment_id]) {
        gradesByAssignment[g.assignment_id] = [];
      }
      gradesByAssignment[g.assignment_id].push(g);
    }
  }

  const handleCreateAssignment = () => {
    if (!judul.trim()) return;
    const tags = tagInput
      .split(/[\s,]+/)
      .map((tag) => tag.trim())
      .filter(Boolean);
    onCreateAssignment(judul.trim(), tags);
    setJudul("");
    setTagInput("");
    setTab("tugas");
  };

  const handleToggleGrade = (gradeId) => {
    setSelectedGradeIds((prev) =>
      prev.includes(gradeId)
        ? prev.filter((id) => id !== gradeId)
        : [...prev, gradeId]
    );
  };

  const handleAssign = () => {
    if (!assigningTo || selectedGradeIds.length === 0) return;
    onAssignGrades(assigningTo, selectedGradeIds);
    setSelectedGradeIds([]);
    setAssigningTo(null);
  };

  const parseTags = (value) => {
    if (!value) return [];
    return String(value)
      .split(/\s+/)
      .map((tag) => tag.trim())
      .filter(Boolean)
      .map((tag) => (tag.startsWith("#") ? tag : `#${tag}`));
  };

  const assignmentTags = [...new Set(assignments.flatMap((a) => parseTags(a.required_tags)))];
  const filteredAssignments = tagFilter === "semua"
    ? assignments
    : assignments.filter((a) => parseTags(a.required_tags).includes(tagFilter));

  const calcAverage = (gradeList) => {
    if (!gradeList.length) return 0;
    const sum = gradeList.reduce((a, g) => a + g.nilai, 0);
    return Math.round(sum / gradeList.length);
  };

  const formatDate = (ts) => {
    if (!ts) return "";
    const d = new Date(ts + "Z");
    return d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="rekap-overlay">
      <div className="rekap-panel">
        <div className="rekap-header">
          <h3 className="rekap-title">📊 Rekap Nilai — {activeKelas}</h3>
          <button className="rekap-close" onClick={onClose}>✕</button>
        </div>

        <div className="rekap-tabs">
          <button
            className={`rekap-tab ${tab === "semua" ? "active" : ""}`}
            onClick={() => setTab("semua")}
          >
            Semua Nilai
          </button>
          <button
            className={`rekap-tab ${tab === "tugas" ? "active" : ""}`}
            onClick={() => setTab("tugas")}
          >
            Per Tugas
          </button>
          {isGuru && (
            <button
              className={`rekap-tab ${tab === "buat" ? "active" : ""}`}
              onClick={() => setTab("buat")}
            >
              ＋ Buat Tugas
            </button>
          )}
        </div>

        <div className="rekap-body">
          {/* TAB: Semua Nilai */}
          {tab === "semua" && (
            <>
              {visibleGrades.length === 0 ? (
                <p className="rekap-empty">Belum ada nilai di kelas ini.</p>
              ) : (
                <table className="rekap-table">
                  <thead>
                    <tr>
                      <th>Siswa</th>
                      <th>Nilai</th>
                      <th>Grade</th>
                      {isGuru && <th>Tugas</th>}
                      <th>Dinilai oleh</th>
                      <th>Waktu</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleGrades.map((g) => {
                      const ge = getGradeEmoji(g.nilai);
                      const asgn = assignments.find((a) => a.id === g.assignment_id);
                      return (
                        <tr key={g.id}>
                          <td className="rekap-cell-student">{g.student_nama}</td>
                          <td className="rekap-cell-nilai">
                            <span className="rekap-nilai-badge">{g.nilai}</span>
                          </td>
                          <td>
                            <span className="rekap-grade-tag">
                              {ge.emoji} {ge.label}
                            </span>
                          </td>
                          {isGuru && (
                            <td className="rekap-cell-assignment">
                              {asgn ? asgn.judul : <span className="rekap-unassigned">—</span>}
                            </td>
                          )}
                          <td className="rekap-cell-grader">{g.grader_nama}</td>
                          <td className="rekap-cell-time">{formatDate(g.timestamp)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </>
          )}

          {/* TAB: Per Tugas */}
          {tab === "tugas" && (
            <>
              {assignments.length === 0 ? (
                <p className="rekap-empty">
                  Belum ada judul tugas.
                  {isGuru && " Klik tab \"＋ Buat Tugas\" untuk membuat."}
                </p>
              ) : (
                <div className="rekap-assignments">
                  {assignmentTags.length > 0 && (
                    <div className="rekap-tag-filter">
                      <button className={`rekap-tag-chip ${tagFilter === "semua" ? "active" : ""}`} onClick={() => setTagFilter("semua")}>Semua</button>
                      {assignmentTags.map((tag) => (
                        <button key={tag} className={`rekap-tag-chip ${tagFilter === tag ? "active" : ""}`} onClick={() => setTagFilter(tag)}>{tag}</button>
                      ))}
                    </div>
                  )}
                  {filteredAssignments.map((asgn) => {
                    const aGrades = gradesByAssignment[asgn.id] || [];
                    const avg = calcAverage(aGrades);
                    const avgGrade = getGradeEmoji(avg);
                    const tags = parseTags(asgn.required_tags);
                    return (
                      <div key={asgn.id} className="rekap-assignment-card">
                        <div className="rekap-assignment-header">
                          <div>
                            <h4 className="rekap-assignment-title">📋 {asgn.judul}</h4>
                            {tags.length > 0 && (
                              <div className="rekap-assignment-tags">
                                {tags.map((tag) => (
                                  <span key={`${asgn.id}-${tag}`} className="rekap-assignment-tag">{tag}</span>
                                ))}
                              </div>
                            )}
                            <span className="rekap-assignment-meta">
                              Dibuat oleh {asgn.created_by_nama} • {formatDate(asgn.created_at)}
                            </span>
                          </div>
                          <div className="rekap-assignment-stats">
                            <span className="rekap-stat">
                              {aGrades.length} nilai
                            </span>
                            {aGrades.length > 0 && (
                              <span className="rekap-stat-avg">
                                Rata-rata: {avg} {avgGrade.emoji}
                              </span>
                            )}
                          </div>
                        </div>
                        {aGrades.length > 0 ? (
                          <table className="rekap-table rekap-table-compact">
                            <thead>
                              <tr>
                                <th>Siswa</th>
                                <th>Nilai</th>
                                <th>Grade</th>
                              </tr>
                            </thead>
                            <tbody>
                              {aGrades.map((g) => {
                                const ge = getGradeEmoji(g.nilai);
                                return (
                                  <tr key={g.id}>
                                    <td>{g.student_nama}</td>
                                    <td>
                                      <span className="rekap-nilai-badge">{g.nilai}</span>
                                    </td>
                                    <td>
                                      {ge.emoji} {ge.label}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        ) : (
                          <p className="rekap-empty-small">Belum ada nilai di tugas ini.</p>
                        )}
                        {isGuru && (
                          <div className="rekap-assignment-actions">
                            <button
                              className="rekap-assign-btn"
                              onClick={() => {
                                setAssigningTo(asgn.id);
                                setSelectedGradeIds([]);
                              }}
                            >
                              ＋ Tambah Nilai ke Tugas Ini
                            </button>
                            <button
                              className="rekap-delete-btn"
                              onClick={() => onDeleteAssignment(asgn.id)}
                            >
                              🗑 Hapus Tugas
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Modal pilih grades untuk di-assign */}
              {assigningTo && (
                <div className="rekap-assign-modal">
                  <div className="rekap-assign-modal-content">
                    <h4>Pilih nilai yang ingin dikelompokkan:</h4>
                    {unassignedGrades.length === 0 ? (
                      <p className="rekap-empty-small">Semua nilai sudah dikelompokkan.</p>
                    ) : (
                      <div className="rekap-assign-list">
                        {unassignedGrades.map((g) => {
                          const ge = getGradeEmoji(g.nilai);
                          return (
                            <label key={g.id} className="rekap-assign-item">
                              <input
                                type="checkbox"
                                checked={selectedGradeIds.includes(g.id)}
                                onChange={() => handleToggleGrade(g.id)}
                              />
                              <span>{g.student_nama}</span>
                              <span className="rekap-nilai-badge">{g.nilai}</span>
                              <span>{ge.emoji} {ge.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                    <div className="rekap-assign-modal-actions">
                      <button
                        className="grade-popup-cancel"
                        onClick={() => {
                          setAssigningTo(null);
                          setSelectedGradeIds([]);
                        }}
                      >
                        Batal
                      </button>
                      <button
                        className="grade-popup-save"
                        onClick={handleAssign}
                        disabled={selectedGradeIds.length === 0}
                      >
                        Kelompokkan ({selectedGradeIds.length})
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* TAB: Buat Tugas (Guru only) */}
          {tab === "buat" && isGuru && (
            <div className="rekap-create">
              <div className="rekap-chat-control">
                <div>
                  <p className="rekap-chat-title">📵 Chat Kelas Siswa</p>
                  <p className="rekap-chat-status">
                    {chatPaused ? "Chat siswa sedang dijeda" : "Chat siswa aktif dan bisa kirim pesan"}
                  </p>
                </div>
                <button className="rekap-chat-toggle" onClick={onToggleChatPaused}>
                  {chatPaused ? "Aktifkan Chat" : "Jeda Chat"}
                </button>
              </div>

              <div className="rekap-chat-control rekap-chat-control-alt">
                <div>
                  <p className="rekap-chat-title">🧑‍🏫 Chat Hanya Guru</p>
                  <p className="rekap-chat-status">
                    {guruOnlyChat ? "Hanya guru yang bisa mengirim pesan" : "Siswa bisa mengirim pesan normal"}
                  </p>
                </div>
                <button className="rekap-chat-toggle" onClick={onToggleGuruOnlyChat}>
                  {guruOnlyChat ? "Buka untuk Siswa" : "Hanya Guru"}
                </button>
              </div>

              {isGuru && resetRequests.length > 0 && (
                <div className="rekap-create-info" style={{ marginBottom: "14px", display: "block" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "8px" }}>
                    <span className="rekap-info-icon">🔐</span>
                    <strong>Permintaan reset password siswa</strong>
                  </div>
                  {resetRequests.map((req) => (
                    <div key={req.id} style={{ display: "flex", justifyContent: "space-between", gap: "8px", alignItems: "center", marginTop: "8px", paddingTop: "8px", borderTop: "1px solid rgba(17,24,39,.08)" }}>
                      <div>
                        <div><strong>{req.student_nama}</strong> ({req.username})</div>
                        <small>{req.created_at}</small>
                      </div>
                      <button className="rekap-chat-toggle" onClick={() => onConfirmResetRequest?.(req.id)} style={{ padding: "7px 10px", fontSize: "12px" }}>
                        {req.status === "verified" ? `Kode: ${req.otp_code}` : "Konfirmasi & beri kode"}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <p className="rekap-create-desc">
                Buat judul tugas untuk mengelompokkan nilai-nilai yang sudah terkumpul.
              </p>
              <div className="rekap-create-form rekap-create-column">
                <input
                  className="rekap-create-input"
                  placeholder="Contoh: Praktikum Jaringan 1"
                  value={judul}
                  onChange={(e) => setJudul(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleCreateAssignment();
                  }}
                />
                <input
                  className="rekap-create-input"
                  placeholder="Tag tugas: #jaringan #praktikum"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleCreateAssignment();
                  }}
                />
                <button
                  className="rekap-create-btn"
                  onClick={handleCreateAssignment}
                  disabled={!judul.trim()}
                >
                  Buat Tugas
                </button>
              </div>

              {unassignedGrades.length > 0 && (
                <div className="rekap-create-info">
                  <span className="rekap-info-icon">ℹ️</span>
                  Ada <strong>{unassignedGrades.length}</strong> nilai yang belum dikelompokkan ke tugas apapun.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
