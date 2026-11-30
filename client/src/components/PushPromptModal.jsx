import { useState, useEffect } from "react";
import { subscribeUserToPush } from "../notification.js";

export default function PushPromptModal({ user }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    // Show only if browser supports it and hasn't been decided yet
    if ("Notification" in window && "serviceWorker" in navigator) {
      if (Notification.permission === "default") {
        const hasPrompted = sessionStorage.getItem("push_prompted");
        if (!hasPrompted) {
          // Add a small delay so it doesn't immediately jump on login
          const timer = setTimeout(() => setShow(true), 1500);
          return () => clearTimeout(timer);
        }
      } else if (Notification.permission === "granted") {
        // If already granted in a previous session, ensure we have a valid subscription
        subscribeUserToPush(user).catch(() => {});
      }
    }
  }, [user]);

  const handleClose = () => {
    sessionStorage.setItem("push_prompted", "1");
    setShow(false);
  };

  const handleAllow = async () => {
    setShow(false);
    sessionStorage.setItem("push_prompted", "1");
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        await subscribeUserToPush(user);
      } else if (permission === "denied") {
        alert("Izin notifikasi diblokir oleh browser. Anda tidak akan menerima pemberitahuan di latar belakang.");
      }
    } catch (e) {
      console.error(e);
    }
  };

  if (!show) return null;

  return (
    <div className="quiz-overlay" style={{ zIndex: 9999 }}>
      <div className="quiz-panel" style={{ maxWidth: "400px", textAlign: "center", padding: "32px 24px" }}>
        <div style={{ fontSize: "48px", marginBottom: "16px", animation: "authLogoPulse 2s ease-in-out infinite" }}>🔔</div>
        <h3 style={{ margin: "0 0 10px", color: "var(--primary-dark)", fontSize: "20px" }}>Aktifkan Notifikasi?</h3>
        <p style={{ fontSize: "14px", color: "var(--text-secondary)", marginBottom: "24px", lineHeight: "1.5" }}>
          Izinkan WA-LAB mengirimkan pemberitahuan ke layar desktop Anda meskipun aplikasinya sedang ditutup atau berada di latar belakang.
        </p>
        <div style={{ display: "flex", gap: "10px", justifyContent: "center" }}>
          <button className="quiz-btn-secondary" onClick={handleClose}>Lain Kali</button>
          <button className="quiz-btn-primary" onClick={handleAllow}>Ya, Aktifkan!</button>
        </div>
      </div>
    </div>
  );
}
