import { useEffect, useState } from "react";
import Login from "./components/Login.jsx";
import Register from "./components/Register.jsx";
import ChatRoom from "./components/ChatRoom.jsx";
import KerjakanSoal from "./components/KerjakanSoal.jsx";
import PushPromptModal from "./components/PushPromptModal.jsx";
import socket from "./socket.js";

export default function App() {
  const [user, setUser] = useState(null);
  const [screen, setScreen] = useState("login"); // login | register

  // Check if this is a quiz page (opened in new tab)
  const isQuizPage = window.location.pathname.startsWith("/quiz/");

  useEffect(() => {
    const saved = localStorage.getItem("lab_tugas_user");
    if (saved) setUser(JSON.parse(saved));
  }, []);

  useEffect(() => {
    if (user && !isQuizPage) {
      localStorage.setItem("lab_tugas_user", JSON.stringify(user));
      socket.connect();
      socket.emit("join_kelas", user);
    }
    return () => {
      if (user && !isQuizPage) socket.disconnect();
    };
  }, [user, isQuizPage]);

  const handleLogout = () => {
    localStorage.removeItem("lab_tugas_user");
    socket.disconnect();
    setUser(null);
    setScreen("login");
  };

  // Quiz page — rendered in new tab, no need for socket/login flow
  if (isQuizPage) {
    return <KerjakanSoal />;
  }

  if (!user) {
    return screen === "login" ? (
      <Login onLogin={setUser} goRegister={() => setScreen("register")} />
    ) : (
      <Register onRegistered={setUser} goLogin={() => setScreen("login")} />
    );
  }

  return (
    <>
      <ChatRoom user={user} setUser={setUser} onLogout={handleLogout} />
      <PushPromptModal user={user} />
    </>
  );
}
