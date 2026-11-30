import { useState, useRef } from "react";
import VideoPlayerModal from "./VideoPlayerModal.jsx";

// Extract YouTube video ID for thumbnails
function extractYouTubeId(url) {
  if (!url) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /^([a-zA-Z0-9_-]{11})$/,
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  return null;
}

function formatDate(ts) {
  if (!ts) return "";
  const d = new Date(ts + "Z");
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatSize(bytes) {
  if (!bytes) return "";
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${(bytes / 1024).toFixed(0)} KB`;
}

export default function VideoGallery({ user, activeKelas, tutorials, onClose, onAdd, onDelete }) {
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [addType, setAddType] = useState("youtube"); // youtube | file
  const [judul, setJudul] = useState("");
  const [deskripsi, setDeskripsi] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");
  const fileInputRef = useRef(null);

  const isGuru = user?.role === "guru";

  const handleAddYoutube = async () => {
    if (!judul.trim() || !youtubeUrl.trim()) return;

    const ytId = extractYouTubeId(youtubeUrl.trim());
    if (!ytId) {
      alert("URL YouTube tidak valid. Contoh: https://youtube.com/watch?v=xxxxx");
      return;
    }

    setUploading(true);
    try {
      const res = await fetch("/api/tutorials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kelas: activeKelas,
          judul: judul.trim(),
          deskripsi: deskripsi.trim() || null,
          video_type: "youtube",
          video_url: youtubeUrl.trim(),
          thumbnail_path: `https://img.youtube.com/vi/${ytId}/mqdefault.jpg`,
          uploaded_by: user.id,
          uploaded_by_nama: user.nama,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        onAdd(data);
        resetForm();
      } else {
        alert(data.error || "Gagal menambahkan video.");
      }
    } catch {
      alert("Gagal menambahkan video.");
    }
    setUploading(false);
  };

  const handleAddFile = async () => {
    if (!judul.trim()) return;
    const file = fileInputRef.current?.files?.[0];
    if (!file) {
      alert("Pilih file video terlebih dahulu.");
      return;
    }

    // Validate video file type
    const allowedTypes = ["video/mp4", "video/webm", "video/ogg", "video/quicktime", "video/x-msvideo", "video/x-matroska"];
    if (!allowedTypes.includes(file.type) && !file.name.match(/\.(mp4|webm|ogg|mov|avi|mkv)$/i)) {
      alert("Format file tidak didukung. Gunakan MP4, WebM, OGG, MOV, AVI, atau MKV.");
      return;
    }

    setUploading(true);
    setUploadProgress("Mengupload file...");

    try {
      // Upload file first
      const formData = new FormData();
      formData.append("file", file);

      const uploadRes = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const uploadData = await uploadRes.json();

      if (!uploadRes.ok) {
        alert(uploadData.error || "Gagal upload file.");
        setUploading(false);
        setUploadProgress("");
        return;
      }

      setUploadProgress("Menyimpan data...");

      // Create tutorial entry
      const res = await fetch("/api/tutorials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kelas: activeKelas,
          judul: judul.trim(),
          deskripsi: deskripsi.trim() || null,
          video_type: "file",
          video_url: uploadData.file_path,
          file_name: uploadData.file_name,
          file_size: uploadData.file_size,
          uploaded_by: user.id,
          uploaded_by_nama: user.nama,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        onAdd(data);
        resetForm();
      } else {
        alert(data.error || "Gagal menyimpan video tutorial.");
      }
    } catch {
      alert("Gagal upload video.");
    }
    setUploading(false);
    setUploadProgress("");
  };

  const handleDelete = async (tutorial) => {
    if (!confirm(`Hapus video "${tutorial.judul}"?`)) return;
    try {
      const res = await fetch(`/api/tutorials/${tutorial.id}`, { method: "DELETE" });
      if (res.ok) {
        onDelete(tutorial.id);
      } else {
        const data = await res.json();
        alert(data.error || "Gagal menghapus video.");
      }
    } catch {
      alert("Gagal menghapus video.");
    }
  };

  const resetForm = () => {
    setJudul("");
    setDeskripsi("");
    setYoutubeUrl("");
    setShowAddForm(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const getThumbnail = (tutorial) => {
    if (tutorial.thumbnail_path) return tutorial.thumbnail_path;
    if (tutorial.video_type === "youtube") {
      const ytId = extractYouTubeId(tutorial.video_url);
      return ytId ? `https://img.youtube.com/vi/${ytId}/mqdefault.jpg` : null;
    }
    return null;
  };

  return (
    <>
      <div className="video-gallery-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <div className="video-gallery-panel">
          {/* Header */}
          <div className="video-gallery-header">
            <div className="video-gallery-header-left">
              <span className="video-gallery-icon">🎬</span>
              <h2>Video Tutorial</h2>
              <span className="video-gallery-count">{tutorials.length} video</span>
            </div>
            <div className="video-gallery-header-right">
              {isGuru && (
                <button
                  className="video-gallery-add-btn"
                  onClick={() => setShowAddForm(!showAddForm)}
                >
                  {showAddForm ? "✕ Batal" : "＋ Tambah Video"}
                </button>
              )}
              <button className="video-gallery-close" onClick={onClose}>✕</button>
            </div>
          </div>

          {/* Add Form — Guru Only */}
          {showAddForm && isGuru && (
            <div className="video-gallery-add-form">
              <div className="video-add-type-tabs">
                <button
                  className={`video-add-tab ${addType === "youtube" ? "active" : ""}`}
                  onClick={() => setAddType("youtube")}
                >
                  <span>▶</span> YouTube Link
                </button>
                <button
                  className={`video-add-tab ${addType === "file" ? "active" : ""}`}
                  onClick={() => setAddType("file")}
                >
                  <span>📁</span> Upload File
                </button>
              </div>

              <div className="video-add-fields">
                <input
                  type="text"
                  placeholder="Judul video tutorial *"
                  value={judul}
                  onChange={(e) => setJudul(e.target.value)}
                  className="video-add-input"
                  maxLength={200}
                />
                <textarea
                  placeholder="Deskripsi (opsional)"
                  value={deskripsi}
                  onChange={(e) => setDeskripsi(e.target.value)}
                  className="video-add-textarea"
                  rows={2}
                  maxLength={500}
                />
                {addType === "youtube" ? (
                  <div className="video-input-group">
                    <div className="video-input-icon">🌐</div>
                    <input
                      type="text"
                      placeholder="URL YouTube (contoh: https://youtube.com/watch?v=xxxxx)"
                      value={youtubeUrl}
                      onChange={(e) => setYoutubeUrl(e.target.value)}
                      className="video-add-input with-icon"
                    />
                  </div>
                ) : (
                  <div className="video-upload-area">
                    <div className="video-upload-icon">📁</div>
                    <p className="video-upload-text">Pilih file video dari perangkat Anda</p>
                    <input
                      type="file"
                      accept="video/*"
                      ref={fileInputRef}
                      className="video-add-file-input"
                    />
                    <span className="video-add-file-hint">Format: MP4, WebM, MOV, AVI, MKV (Tanpa batas ukuran)</span>
                  </div>
                )}
              </div>

              <div className="video-add-actions">
                <button className="video-add-cancel" onClick={resetForm} disabled={uploading}>
                  Batal
                </button>
                <button
                  className={`video-add-submit ${uploading ? 'uploading' : ''}`}
                  onClick={addType === "youtube" ? handleAddYoutube : handleAddFile}
                  disabled={uploading || !judul.trim()}
                >
                  {uploading ? (
                    <>
                      <span className="spinner-icon">⏳</span>
                      {uploadProgress || "Mengupload..."}
                    </>
                  ) : "Simpan Video"}
                </button>
              </div>
            </div>
          )}

          {/* Video Grid */}
          <div className="video-gallery-body">
            {tutorials.length === 0 ? (
              <div className="video-gallery-empty">
                <div className="video-gallery-empty-icon">🎬</div>
                <h3>Belum Ada Video Tutorial</h3>
                <p>{isGuru ? "Klik \"Tambah Video\" untuk mengupload video tutorial pertama." : "Guru belum mengupload video tutorial untuk kelas ini."}</p>
              </div>
            ) : (
              <div className="video-gallery-grid">
                {tutorials.map((t) => {
                  const thumb = getThumbnail(t);
                  return (
                    <div
                      key={t.id}
                      className="video-card"
                      onClick={() => setSelectedVideo(t)}
                    >
                      <div className="video-card-thumb">
                        {thumb ? (
                          <img src={thumb} alt={t.judul} className="video-card-thumb-img" loading="lazy" />
                        ) : (
                          <div className="video-card-thumb-placeholder">
                            <span>{t.video_type === "youtube" ? "▶" : "🎥"}</span>
                          </div>
                        )}
                        <div className="video-card-play-overlay">
                          <span className="video-card-play-icon">▶</span>
                        </div>
                        <span className={`video-card-type-tag ${t.video_type}`}>
                          {t.video_type === "youtube" ? "YouTube" : "Lokal"}
                        </span>
                      </div>
                      <div className="video-card-info">
                        <h3 className="video-card-title">{t.judul}</h3>
                        {t.deskripsi && (
                          <p className="video-card-desc">
                            {t.deskripsi.length > 80 ? t.deskripsi.slice(0, 80) + "…" : t.deskripsi}
                          </p>
                        )}
                        <div className="video-card-meta">
                          <span className="video-card-uploader">👤 {t.uploaded_by_nama}</span>
                          <span className="video-card-date">{formatDate(t.created_at)}</span>
                        </div>
                        {t.video_type === "file" && t.file_size && (
                          <span className="video-card-size">{formatSize(t.file_size)}</span>
                        )}
                      </div>
                      {isGuru && (
                        <button
                          className="video-card-delete"
                          onClick={(e) => { e.stopPropagation(); handleDelete(t); }}
                          title="Hapus video"
                        >
                          🗑️
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Video Player Modal */}
      {selectedVideo && (
        <VideoPlayerModal
          video={selectedVideo}
          onClose={() => setSelectedVideo(null)}
        />
      )}
    </>
  );
}
