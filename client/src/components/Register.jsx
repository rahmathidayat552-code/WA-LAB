import { useEffect, useState } from "react";

export default function Register({ onRegistered, goLogin }) {
  const [kelasList, setKelasList] = useState([]);
  const [form, setForm] = useState({
    nama: "",
    username: "",
    password: "",
    role: "siswa",
    kelas: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/kelas")
      .then((res) => res.json())
      .then((data) => {
        setKelasList(data);
        setForm((f) => ({ ...f, kelas: data[0] || "" }));
      });
  }, []);

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal registrasi.");
      } else {
        onRegistered(data);
      }
    } catch {
      setError("Tidak bisa terhubung ke server. Cek koneksi jaringan lab.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit}>
        <div className="auth-logo">💬</div>
        <h1 className="auth-title">WA-LAB</h1>
        <p className="auth-subtitle">Daftar akun baru untuk mulai pakai aplikasi</p>

        <label>Nama Lengkap</label>
        <input value={form.nama} onChange={update("nama")} required />

        <label>Username</label>
        <input value={form.username} onChange={update("username")} required />

        <label>Password</label>
        <input type="password" value={form.password} onChange={update("password")} required />

        <label>Saya adalah</label>
        <select value={form.role} onChange={update("role")}>
          <option value="siswa">Siswa</option>
          <option value="guru">Guru</option>
        </select>

        <label>Kelas</label>
        <select value={form.kelas} onChange={update("kelas")}>
          {kelasList.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>

        {error && <p className="auth-error">{error}</p>}

        <button type="submit" disabled={loading}>
          {loading ? "Memproses..." : "Daftar"}
        </button>

        <p className="auth-switch">
          Sudah punya akun?{" "}
          <span onClick={goLogin} role="button">
            Masuk
          </span>
        </p>
      </form>
    </div>
  );
}
