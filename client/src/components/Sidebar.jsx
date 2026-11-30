import { useTheme } from "../ThemeContext.jsx";
import { isMuted, toggleMute, requestBrowserNotification, subscribeUserToPush } from "../notification.js";
import { useState } from "react";

export default function Sidebar({
  user,
  kelasList,
  activeKelas,
  onSwitchKelas,
  onlineUsers,
  onLogout,
  onOpenRekap,
  gradeCount,
  onOpenBuatSoal,
  quizCount,
  onOpenDaftarNilai,
  onOpenBuatGame,
  gameCount,
  onOpenVideoGallery,
  videoCount,
  chatPaused,
  onToggleChatPaused,
}) {
  const { theme, toggleTheme } = useTheme();
  const [muted, setMuted] = useState(isMuted());
  const [pushEnabled, setPushEnabled] = useState(
    "Notification" in window && Notification.permission === "granted"
  );

  const handleToggleMute = () => {
    const nowMuted = toggleMute();
    setMuted(nowMuted);
  };

  const handleRequestPush = async () => {
    const granted = await requestBrowserNotification();
    setPushEnabled(granted);
    if (granted) {
      await subscribeUserToPush(user);
    } else if ("Notification" in window && Notification.permission === "denied") {
      alert("Izin notifikasi diblokir oleh browser. Silakan izinkan melalui pengaturan browser.");
    }
  };

  return (
    <aside className="sidebar">
      {/* App Branding */}
      <div className="sidebar-brand">
        <span className="sidebar-brand-icon">💬</span>
        <span className="sidebar-brand-name">WA-LAB</span>
      </div>

      <div className="sidebar-header">
        <div className="avatar">{user.nama.charAt(0).toUpperCase()}</div>
        <div>
          <p className="sidebar-nama">{user.nama}</p>
          <p className="sidebar-role">{user.role === "guru" ? "Guru" : "Siswa"}</p>
        </div>
        <button className="logout-btn" onClick={onLogout} title="Keluar">
          ⎋
        </button>
      </div>

      {/* Theme & Sound Toggles */}
      <div className="sidebar-section">
        <div className="sidebar-toggle-row">
          <button className="theme-toggle-btn" onClick={toggleTheme}>
            <span className="theme-toggle-icon">{theme === "light" ? "🌙" : "☀️"}</span>
            <span>{theme === "light" ? "Dark Mode" : "Light Mode"}</span>
          </button>
          <button
            className="theme-toggle-btn sound-toggle"
            onClick={handleToggleMute}
            title={muted ? "Aktifkan suara" : "Matikan suara"}
          >
            <span className="theme-toggle-icon">{muted ? "🔇" : "🔔"}</span>
            <span>{muted ? "Suara Mati" : "Suara Aktif"}</span>
          </button>
        </div>
        <div className="sidebar-toggle-row" style={{ marginTop: "8px" }}>
          <button
            className="theme-toggle-btn push-toggle"
            onClick={handleRequestPush}
            title={pushEnabled ? "Notifikasi aktif" : "Aktifkan notifikasi desktop"}
            disabled={pushEnabled}
          >
            <span className="theme-toggle-icon">{pushEnabled ? "📲" : "📴"}</span>
            <span>{pushEnabled ? "Push Notif ON" : "Nyalakan Push Notif"}</span>
          </button>
        </div>
      </div>

      {user.role === "guru" && (
        <div className="sidebar-section">
          <p className="sidebar-label">Kelas</p>
          <ul className="kelas-list">
            {kelasList.map((k) => (
              <li
                key={k}
                className={k === activeKelas ? "kelas-item active" : "kelas-item"}
                onClick={() => onSwitchKelas(k)}
              >
                {k}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Menu Buat Soal — Guru Only */}
      {user.role === "guru" && (
        <div className="sidebar-section">
          <button className="sidebar-rekap-btn buat-soal-btn" onClick={onOpenBuatSoal}>
            <span className="sidebar-rekap-icon">📝</span>
            <span>Buat Soal</span>
            {quizCount > 0 && (
              <span className="sidebar-rekap-badge">{quizCount}</span>
            )}
          </button>
          
          <button className="sidebar-rekap-btn buat-game-btn" onClick={onOpenBuatGame} style={{ marginTop: "8px" }}>
            <span className="sidebar-rekap-icon">🎮</span>
            <span>Buat Game (Race)</span>
            {gameCount > 0 && (
              <span className="sidebar-rekap-badge">{gameCount}</span>
            )}
          </button>
          
          <button className="sidebar-rekap-btn video-gallery-btn" onClick={onOpenVideoGallery} style={{ marginTop: "8px" }}>
            <span className="sidebar-rekap-icon">🎬</span>
            <span>Video Tutorial</span>
            {videoCount > 0 && (
              <span className="sidebar-rekap-badge">{videoCount}</span>
            )}
          </button>
        </div>
      )}

      {/* Menu Daftar Nilai — Siswa Only */}
      {user.role === "siswa" && (
        <div className="sidebar-section">
          <button className="sidebar-rekap-btn daftar-nilai-btn" onClick={onOpenDaftarNilai}>
            <span className="sidebar-rekap-icon">📋</span>
            <span>Daftar Nilai Saya</span>
          </button>
          
          <button className="sidebar-rekap-btn video-gallery-btn" onClick={onOpenVideoGallery} style={{ marginTop: "8px" }}>
            <span className="sidebar-rekap-icon">🎬</span>
            <span>Video Tutorial</span>
            {videoCount > 0 && (
              <span className="sidebar-rekap-badge">{videoCount}</span>
            )}
          </button>
        </div>
      )}

      {/* Menu Rekap Nilai */}
      <div className="sidebar-section">
        <button className="sidebar-rekap-btn" onClick={onOpenRekap}>
          <span className="sidebar-rekap-icon">📊</span>
          <span>Rekap Nilai</span>
          {gradeCount > 0 && (
            <span className="sidebar-rekap-badge">{gradeCount}</span>
          )}
        </button>

        {user.role === "guru" && (
          <button className="sidebar-rekap-btn" onClick={onToggleChatPaused} style={{ marginTop: "8px" }}>
            <span className="sidebar-rekap-icon">{chatPaused ? "▶️" : "⏸️"}</span>
            <span>{chatPaused ? "Aktifkan Chat" : "Jeda Chat"}</span>
            <span className="sidebar-rekap-badge" style={{ background: chatPaused ? "#f59e0b" : "#10b981" }}>
              {chatPaused ? "Pause" : "Live"}
            </span>
          </button>
        )}
      </div>

      {/* Dummy Menus */}
      <div className="sidebar-section">
        <p className="sidebar-label">Menu</p>
        <ul className="menu-list">
          <li className="menu-item">
            <span className="menu-item-icon">📅</span>
            <span>Jadwal</span>
            <span className="menu-badge coming-soon">Soon</span>
          </li>
          <li className="menu-item">
            <span className="menu-item-icon">👥</span>
            <span>Anggota Kelas</span>
            <span className="menu-badge coming-soon">Soon</span>
          </li>
          <li className="menu-item">
            <span className="menu-item-icon">📁</span>
            <span>File Sharing</span>
            <span className="menu-badge coming-soon">Soon</span>
          </li>
          <li className="menu-item">
            <span className="menu-item-icon">⚙️</span>
            <span>Pengaturan</span>
            <span className="menu-badge coming-soon">Soon</span>
          </li>
        </ul>
      </div>

      <div className="sidebar-section">
        <p className="sidebar-label">Online di {activeKelas}</p>
        <ul className="online-list">
          {onlineUsers.length === 0 && <li className="online-empty">Belum ada yang online</li>}
          {onlineUsers.map((u, i) => (
            <li key={i} className="online-item">
              <span className="dot" />
              {u.nama} {u.role === "guru" ? "(Guru)" : ""}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
