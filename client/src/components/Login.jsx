import { useState } from "react";

export default function Login({ onLogin, goRegister }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [resetUsername, setResetUsername] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetRequested, setResetRequested] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal login.");
      } else {
        onLogin(data);
      }
    } catch {
      setError("Tidak bisa terhubung ke server. Cek koneksi jaringan lab.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetRequest = async () => {
    if (!resetUsername.trim()) {
      setError("Masukkan username siswa yang lupa password.");
      return;
    }

    setResetLoading(true);
    setError("");
    setSuccess("");

    try {
      const res = await fetch("/api/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: resetUsername.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal mengajukan reset password.");
      } else {
        setSuccess("Permintaan reset password sudah dikirim ke guru. Setelah guru mengonfirmasi, mintalah kode verifikasi dari guru.");
        setResetRequested(true);
      }
    } catch {
      setError("Gagal menghubungi server untuk reset password.");
    } finally {
      setResetLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!resetUsername.trim() || !otpCode.trim() || !newPassword.trim()) {
      setError("Username, kode verifikasi, dan password baru wajib diisi.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Password baru dan konfirmasi password tidak cocok.");
      return;
    }

    setResetLoading(true);
    setError("");
    setSuccess("");

    try {
      const res = await fetch("/api/password-reset/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: resetUsername.trim(),
          otp_code: otpCode.trim(),
          new_password: newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal mengubah password.");
      } else {
        setSuccess("Password berhasil diubah. Silakan login kembali dengan password baru.");
        setResetMode(false);
        setResetUsername("");
        setOtpCode("");
        setNewPassword("");
        setConfirmPassword("");
        setResetRequested(false);
      }
    } catch {
      setError("Gagal mengubah password. Cek koneksi jaringan lab.");
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={resetMode ? (e) => e.preventDefault() : handleSubmit}>
        <div className="auth-logo">💬</div>
        <h1 className="auth-title">WA-LAB</h1>
        <p className="auth-subtitle">
          {resetMode ? "Reset password siswa" : "Masuk untuk mulai chat & kirim tugas"}
        </p>

        {!resetMode ? (
          <>
            <label>Username</label>
            <input value={username} onChange={(e) => setUsername(e.target.value)} required />

            <label>Password</label>
            <div className="password-field">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
              >
                {showPassword ? "Sembunyikan" : "Tampilkan"}
              </button>
            </div>

            {error && <p className="auth-error">{error}</p>}
            {success && <p className="auth-error" style={{ color: "#10b981" }}>{success}</p>}

            <button type="submit" disabled={loading}>
              {loading ? "Memproses..." : "Masuk"}
            </button>

            <p style={{ textAlign: "center", marginTop: "14px" }}>
              <span
                onClick={() => {
                  setResetMode(true);
                  setError("");
                  setSuccess("");
                }}
                role="button"
                style={{ color: "#0f766e", fontWeight: 700, cursor: "pointer" }}
              >
                Lupa password?
              </span>
            </p>
          </>
        ) : (
          <>
            <label>Username siswa</label>
            <input value={resetUsername} onChange={(e) => setResetUsername(e.target.value)} placeholder="Masukkan username" />

            <button type="button" onClick={handleResetRequest} disabled={resetLoading}>
              {resetLoading ? "Mengirim..." : "Ajukan reset ke guru"}
            </button>

            {resetRequested && (
              <>
                <label>Kode verifikasi guru</label>
                <input value={otpCode} onChange={(e) => setOtpCode(e.target.value)} placeholder="Contoh: 123456" />

                <label>Password baru</label>
                <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Password baru" />

                <label>Konfirmasi password baru</label>
                <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Ulangi password baru" />

                <button type="button" onClick={handleResetPassword} disabled={resetLoading}>
                  {resetLoading ? "Memproses..." : "Simpan password baru"}
                </button>
              </>
            )}

            {error && <p className="auth-error">{error}</p>}
            {success && <p className="auth-error" style={{ color: "#10b981" }}>{success}</p>}
          </>
        )}

        <p className="auth-switch">
          {resetMode ? (
            <>
              Kembali ke <span onClick={() => setResetMode(false)} role="button">login</span>
            </>
          ) : (
            <>
              Belum punya akun?{" "}
              <span onClick={goRegister} role="button">
                Daftar dulu
              </span>
            </>
          )}
        </p>
      </form>
    </div>
  );
}
