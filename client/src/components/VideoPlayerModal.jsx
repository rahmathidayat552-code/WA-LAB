import { useEffect, useState } from "react";

// Extract YouTube video ID from various URL formats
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
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatSize(bytes) {
  if (!bytes) return "";
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${(bytes / 1024).toFixed(0)} KB`;
}

export default function VideoPlayerModal({ video, onClose }) {
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Close on Escape key
  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  if (!video) return null;

  const youtubeId = video.video_type === "youtube" ? extractYouTubeId(video.video_url) : null;

  return (
    <div className="video-player-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="video-player-modal">
        {/* Header */}
        <div className="video-player-header">
          <div className="video-player-header-info">
            <h2 className="video-player-title">{video.judul}</h2>
            <div className="video-player-meta">
              <span className="video-player-uploader">
                <span className="video-player-uploader-icon">👤</span>
                {video.uploaded_by_nama}
              </span>
              <span className="video-player-date">
                <span className="video-player-date-icon">📅</span>
                {formatDate(video.created_at)}
              </span>
              {video.video_type === "file" && video.file_size && (
                <span className="video-player-size">
                  <span className="video-player-size-icon">💾</span>
                  {formatSize(video.file_size)}
                </span>
              )}
              <span className={`video-player-type-badge ${video.video_type}`}>
                {video.video_type === "youtube" ? "▶ YouTube" : "📁 File Lokal"}
              </span>
            </div>
          </div>
          <button className="video-player-close" onClick={onClose} title="Tutup">
            ✕
          </button>
        </div>

        {/* Video Player Area */}
        <div className="video-player-content">
          {video.video_type === "youtube" ? (
            isOnline && youtubeId ? (
              <div className="video-player-iframe-wrap">
                <iframe
                  src={`https://www.youtube.com/embed/${youtubeId}?autoplay=1&rel=0`}
                  title={video.judul}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="video-player-iframe"
                />
              </div>
            ) : (
              <div className="video-player-offline">
                <div className="video-player-offline-icon">📡</div>
                <h3>Koneksi Internet Dibutuhkan</h3>
                <p>Video YouTube memerlukan koneksi internet untuk diputar.</p>
                {!isOnline && (
                  <p className="video-player-offline-hint">
                    Anda sedang <strong>offline</strong>. Sambungkan ke internet untuk menonton video ini.
                  </p>
                )}
                {isOnline && !youtubeId && (
                  <p className="video-player-offline-hint">
                    URL YouTube tidak valid. Hubungi guru untuk memperbaiki link.
                  </p>
                )}
              </div>
            )
          ) : (
            <div className="video-player-local-wrap">
              <video
                src={video.video_url}
                controls
                autoPlay
                className="video-player-local"
                controlsList="nodownload"
              >
                Browser Anda tidak mendukung pemutar video.
              </video>
            </div>
          )}
        </div>

        {/* Description */}
        {video.deskripsi && (
          <div className="video-player-description">
            <p>{video.deskripsi}</p>
          </div>
        )}
      </div>
    </div>
  );
}
