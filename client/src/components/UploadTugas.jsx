import { useCallback, useEffect, useRef, useState } from "react";

const MAX_SIZE = 100 * 1024 * 1024; // 100 MB

export default function UploadTugas({ onSend, replyTo, onCancelReply, chatPaused, userRole, requiredTags = [] }) {
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null); // data URL untuk preview gambar
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);
  const inputRef = useRef(null);
  const isChatPausedForStudent = chatPaused && userRole !== "guru";

  const tagList = Array.from(new Set((text.match(/#[\w.-]+/g) || []).map((tag) => tag.toLowerCase())));

  // ---------- Upload + kirim helper (bisa dipanggil dari paste maupun form) ----------
  const uploadAndSend = useCallback(
    async (fileToSend, messageText = "") => {
      setUploading(true);
      setError("");
      try {
        let fileData = null;
        if (fileToSend) {
          const formData = new FormData();
          formData.append("file", fileToSend);
          const res = await fetch("/api/upload", { method: "POST", body: formData });
          const data = await res.json();
          if (!res.ok) {
            setError(data.error || "Gagal upload file.");
            setUploading(false);
            return;
          }
          fileData = data;
        }

        onSend({ isi_pesan: messageText, ...fileData });
        setText("");
        setFile(null);
        setPreview(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
      } catch {
        setError("Gagal mengirim. Cek koneksi jaringan lab.");
      } finally {
        setUploading(false);
      }
    },
    [onSend]
  );

  // ---------- Clipboard paste handler (Ctrl+V) ----------
  useEffect(() => {
    const handlePaste = (e) => {
      if (isChatPausedForStudent) {
        e.preventDefault();
        setError("Chat kelas sedang dijeda oleh guru. Tidak bisa mengirim pesan atau file.");
        return;
      }

      const items = e.clipboardData?.items;
      if (!items) return;

      for (const item of items) {
        if (item.kind === "file") {
          e.preventDefault();
          const pastedFile = item.getAsFile();
          if (!pastedFile) return;

          if (pastedFile.size > MAX_SIZE) {
            setError("File dari clipboard melebihi batas 100 MB.");
            return;
          }

          setError("");
          setFile(pastedFile);

          // Buat preview jika file adalah gambar
          if (pastedFile.type.startsWith("image/")) {
            const reader = new FileReader();
            reader.onload = (ev) => setPreview(ev.target.result);
            reader.readAsDataURL(pastedFile);
          } else {
            setPreview(null);
          }

          // Simpan file, lalu biarkan user menulis caption/tag sebelum kirim
          if (inputRef.current) {
            inputRef.current.focus();
          }
          return;
        }
      }
    };

    document.addEventListener("paste", handlePaste);
    return () => document.removeEventListener("paste", handlePaste);
  }, [isChatPausedForStudent]);

  // ---------- File input biasa ----------
  const handleFileChange = (e) => {
    const f = e.target.files[0];
    setError("");
    setPreview(null);
    if (f && f.size > MAX_SIZE) {
      setError("File melebihi batas 100 MB.");
      setFile(null);
      fileInputRef.current.value = "";
      return;
    }
    if (f && f.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = (ev) => setPreview(ev.target.result);
      reader.readAsDataURL(f);
    }
    setFile(f || null);
  };

  // ---------- Remove file yang sudah di-attach ----------
  const clearFile = () => {
    setFile(null);
    setPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // ---------- Auto-focus saat reply ----------
  useEffect(() => {
    if (replyTo && inputRef.current) {
      inputRef.current.focus();
    }
  }, [replyTo]);

  // ---------- Form submit ----------
  const handleSend = async (e) => {
    e.preventDefault();
    if (isChatPausedForStudent) {
      setError("Chat kelas sedang dijeda oleh guru. Tidak bisa mengirim pesan atau file.");
      return;
    }
    if (!text.trim() && !file) return;

    if (file && requiredTags.length > 0) {
      const normalized = requiredTags.map((tag) => tag.trim().toLowerCase()).filter(Boolean);
      const lowerText = text.trim().toLowerCase();
      const missing = normalized.filter((tag) => !lowerText.includes(tag.toLowerCase()));
      if (missing.length > 0) {
        setError(`Tag tugas wajib dicantumkan: ${missing.map((tag) => tag.startsWith("#") ? tag : `#${tag}`).join(" ")}`);
        return;
      }
    }

    await uploadAndSend(file, text.trim());
  };

  return (
    <form className="composer" onSubmit={handleSend}>
      {/* Preview file yang di-attach (dari paste atau file input) */}
      {file && (
        <div className="file-preview">
          {preview ? (
            <div className="paste-preview">
              <img src={preview} alt="preview" className="paste-preview-img" />
              <div className="paste-preview-info">
                <span className="paste-preview-name">{file.name}</span>
                <span className="paste-preview-size">
                  {file.size >= 1024 * 1024
                    ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
                    : `${(file.size / 1024).toFixed(0)} KB`}
                </span>
              </div>
              <button type="button" className="paste-preview-close" onClick={clearFile}>
                ✕
              </button>
            </div>
          ) : (
            <>
              📎 {file.name}
              <button type="button" onClick={clearFile}>
                ✕
              </button>
            </>
          )}
        </div>
      )}

      {/* Indikator uploading */}
      {uploading && (
        <div className="paste-uploading">
          <span className="paste-uploading-spinner" />
          Mengunggah file...
        </div>
      )}

      {error && <p className="composer-error">{error}</p>}

      {isChatPausedForStudent && (
        <div className="composer-hint danger">
          Chat kelas sedang dijeda oleh guru. Anda tidak bisa mengirim pesan atau file saat ini.
        </div>
      )}

      {file && !isChatPausedForStudent && (
        <div className="composer-hint">
          Caption atau tag bisa ditulis di kolom pesan, misalnya: #tugas #ipa
        </div>
      )}

      {/* Reply preview bar */}
      {replyTo && (
        <div className="composer-reply-bar">
          <div className="composer-reply-indicator" />
          <div className="composer-reply-info">
            <span className="composer-reply-sender">↩️ Membalas {replyTo.sender_nama}</span>
            <span className="composer-reply-text">
              {replyTo.isi_pesan
                ? (replyTo.isi_pesan.length > 60 ? replyTo.isi_pesan.slice(0, 60) + "…" : replyTo.isi_pesan)
                : replyTo.file_name
                  ? `📎 ${replyTo.file_name}`
                  : "Pesan"}
            </span>
          </div>
          <button type="button" className="composer-reply-close" onClick={onCancelReply}>✕</button>
        </div>
      )}

      <div className="composer-row">
        <label className="attach-btn" title={isChatPausedForStudent ? "Chat sedang dijeda" : "Lampirkan file tugas (maks 100MB)"}>
          📎
          <input type="file" ref={fileInputRef} onChange={handleFileChange} hidden disabled={isChatPausedForStudent} />
        </label>

        <input
          ref={inputRef}
          className="composer-input"
          placeholder={isChatPausedForStudent ? "Chat kelas sedang dijeda..." : file ? "Tulis caption atau tag seperti #tugas #ipa..." : "Tulis pesan atau tempel (Ctrl+V) file..."}
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={isChatPausedForStudent}
        />

        <button className="send-btn" type="submit" disabled={uploading || isChatPausedForStudent}>
          {uploading ? "..." : "Kirim"}
        </button>
      </div>

      {tagList.length > 0 && (
        <div className="composer-tag-list" aria-label="Tag tugas">
          {tagList.map((tag) => (
            <span key={tag} className="composer-tag">{tag}</span>
          ))}
        </div>
      )}
    </form>
  );
}
