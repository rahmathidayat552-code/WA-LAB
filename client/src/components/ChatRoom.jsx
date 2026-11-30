import { useEffect, useRef, useState } from "react";
import Sidebar from "./Sidebar.jsx";
import MessageBubble from "./MessageBubble.jsx";
import UploadTugas from "./UploadTugas.jsx";
import RekapNilai from "./RekapNilai.jsx";
import BuatSoal from "./BuatSoal.jsx";
import HasilQuiz from "./HasilQuiz.jsx";
import DaftarNilaiSiswa from "./DaftarNilaiSiswa.jsx";
import GameBuatGame from "./GameBuatGame.jsx";
import GameLobby from "./GameLobby.jsx";
import GamePlay from "./GamePlay.jsx";
import GameResult from "./GameResult.jsx";
import VideoGallery from "./VideoGallery.jsx";
import socket from "../socket.js";
import { playNotificationSound, playQuizSound, showBrowserNotification } from "../notification.js";

export default function ChatRoom({ user, setUser, onLogout }) {
  const [kelasList, setKelasList] = useState([]);
  const [activeKelas, setActiveKelas] = useState(user.kelas);
  const [messages, setMessages] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [grades, setGrades] = useState([]); // array of grade objects
  const [assignments, setAssignments] = useState([]);
  const [showRekap, setShowRekap] = useState(false);
  const [showBuatSoal, setShowBuatSoal] = useState(false);
  const [showDaftarNilai, setShowDaftarNilai] = useState(false);
  const [showBuatGame, setShowBuatGame] = useState(false);
  const [showVideoGallery, setShowVideoGallery] = useState(false);
  const [videoTutorials, setVideoTutorials] = useState([]);
  const [activeGame, setActiveGame] = useState(null);
  const [gameSessions, setGameSessions] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [quizRefreshTrigger, setQuizRefreshTrigger] = useState(0);
  const [showHasilQuiz, setShowHasilQuiz] = useState(null); // { id, judul, studentId }
  const [toastMsg, setToastMsg] = useState("");
  const [replyTo, setReplyTo] = useState(null); // message object being replied to
  const [highlightedMsgId, setHighlightedMsgId] = useState(null);
  const [chatPaused, setChatPaused] = useState(false);
  const [guruOnlyChat, setGuruOnlyChat] = useState(false);
  const [pinnedMessageId, setPinnedMessageId] = useState(null);
  const [requiredTags, setRequiredTags] = useState([]);
  const [resetRequests, setResetRequests] = useState([]);
  const bottomRef = useRef(null);

  // Map grades by message_id for fast lookup
  const gradeMap = {};
  for (const g of grades) {
    gradeMap[g.message_id] = g;
  }

  // Map quizzes by id for fast lookup
  const quizMap = {};
  for (const q of quizzes) {
    quizMap[q.id] = q;
  }

  // Map messages by id for reply lookup
  const messageMap = {};
  for (const m of messages) {
    messageMap[m.id] = m;
  }

  // ambil daftar kelas (dipakai guru buat pindah kelas)
  useEffect(() => {
    fetch("/api/kelas")
      .then((res) => res.json())
      .then(setKelasList);
  }, []);

  // load riwayat pesan, grades, assignments, dan quizzes tiap kali pindah kelas
  useEffect(() => {
    fetch(`/api/messages/${encodeURIComponent(activeKelas)}`)
      .then((res) => res.json())
      .then(setMessages);

    fetch(`/api/grades/${encodeURIComponent(activeKelas)}`)
      .then((res) => res.json())
      .then(setGrades);

    fetch(`/api/assignments/${encodeURIComponent(activeKelas)}`)
      .then((res) => res.json())
      .then((data) => {
        const list = Array.isArray(data) ? data : [];
        setAssignments(list);

        const tags = new Set();
        list.forEach((assignment) => {
          const raw = assignment.required_tags || "";
          raw.split(/\s+/).forEach((tag) => {
            const trimmed = tag.trim();
            if (trimmed) tags.add(trimmed.startsWith("#") ? trimmed.toLowerCase() : `#${trimmed.toLowerCase()}`);
          });
        });
        setRequiredTags([...tags]);
      });

    fetch(`/api/quizzes/${encodeURIComponent(activeKelas)}`)
      .then((res) => res.json())
      .then(setQuizzes);
      
    fetch(`/api/games/${encodeURIComponent(activeKelas)}`)
      .then((res) => res.json())
      .then(setGameSessions);

    fetch(`/api/tutorials/${encodeURIComponent(activeKelas)}`)
      .then((res) => res.json())
      .then(setVideoTutorials);

    fetch(`/api/class-settings/${encodeURIComponent(activeKelas)}`)
      .then((res) => res.json())
      .then((data) => {
        setChatPaused(Boolean(data.chat_paused));
        setGuruOnlyChat(Boolean(data.guru_only_chat));
        setPinnedMessageId(data.pinned_message_id || null);
      })
      .catch(() => {
        setChatPaused(false);
        setGuruOnlyChat(false);
        setPinnedMessageId(null);
      });

    if (user.role === "guru") {
      fetch(`/api/password-reset/requests/${encodeURIComponent(activeKelas)}`)
        .then((res) => res.json())
        .then((data) => setResetRequests(Array.isArray(data) ? data : []))
        .catch(() => setResetRequests([]));
    }
  }, [activeKelas, quizRefreshTrigger, user.role]);

  // dengarkan event realtime
  useEffect(() => {
    const handleNewMessage = (msg) => {
      if (msg.kelas === activeKelas) {
        setMessages((prev) => [...prev, msg]);

        // Play notification sound & push notif (not for own messages)
        if (msg.sender_id !== user.id) {
          if (msg.message_type === "quiz") {
            playQuizSound();
            showBrowserNotification(`📝 Soal Baru dari ${msg.sender_nama}`, {
              body: msg.isi_pesan || "Ada paket soal baru untuk dikerjakan!"
            });
          } else {
            playNotificationSound();
            if (msg.message_type === "quiz_answer") {
              showBrowserNotification(`✅ Jawaban dari ${msg.sender_nama}`, {
                body: "Siswa telah mensubmit jawaban quiz."
              });
            } else {
              showBrowserNotification(`Pesan dari ${msg.sender_nama}`, {
                body: msg.isi_pesan || "Terdapat pesan atau file baru."
              });
            }
          }
        }
      }
    };
    const handleOnlineList = (list) => setOnlineUsers(list);

    const handleGradeUpdated = (grade) => {
      if (grade.kelas === activeKelas) {
        setGrades((prev) => {
          const idx = prev.findIndex((g) => g.message_id === grade.message_id);
          if (idx >= 0) {
            const updated = [...prev];
            updated[idx] = grade;
            return updated;
          }
          return [...prev, grade];
        });
      }
    };

    const handleGradeDeleted = ({ message_id }) => {
      setGrades((prev) => prev.filter((g) => g.message_id !== message_id));
    };

    const handleQuizPublished = ({ quiz, kelas }) => {
      if (kelas === activeKelas) {
        setQuizzes((prev) => {
          // avoid duplicates
          if (prev.some((q) => q.id === quiz.id)) return prev;
          return [quiz, ...prev];
        });
      }
    };

    const handleQuizSubmitted = ({ quiz_id, student_nama, kelas }) => {
      if (kelas === activeKelas && user.role === "guru") {
        playNotificationSound();
        showBrowserNotification(`✅ Quiz Selesai`, {
          body: `${student_nama} telah selesai mengerjakan quiz.`
        });
      }
    };

    const handleQuizGraded = () => {
      setQuizRefreshTrigger((prev) => prev + 1);
    };

    const handleMessageDeleted = ({ message_id }) => {
      setMessages((prev) => prev.filter((m) => Number(m.id) !== Number(message_id)));
      // Hapus juga grades terkait pesan yang dihapus
      setGrades((prev) => prev.filter((g) => Number(g.message_id) !== Number(message_id)));
    };

    const handleGameInvitation = (game) => {
      if (game.kelas === activeKelas) {
        setGameSessions(prev => {
          if (prev.some(g => g.id === game.id)) return prev;
          return [game, ...prev];
        });
      }
    };
    
    const handleGameStarted = ({ game_id }) => {
      setGameSessions(prev => prev.map(g => g.id === game_id ? { ...g, status: 'playing' } : g));
      setActiveGame(prev => (prev && prev.id === game_id) ? { ...prev, phase: 'playing' } : prev);
    };
    
    const handleGameCancelled = ({ game_id }) => {
      setGameSessions(prev => prev.map(g => g.id === game_id ? { ...g, status: 'cancelled' } : g));
      setActiveGame(prev => (prev && prev.id === game_id) ? null : prev);
    };
    
    const handleGameFinished = (data) => {
      const { game_id } = data;
      setGameSessions(prev => prev.map(g => g.id === game_id ? { ...g, status: 'finished' } : g));
      
      setActiveGame(prev => {
        if (prev && prev.id === game_id) {
          return { 
            phase: 'result', 
            id: game_id, 
            data: { ...prev.data, finalData: data }
          };
        }
        return prev;
      });
    };

    const handleTutorialAdded = (tutorial) => {
      if (tutorial.kelas === activeKelas) {
        setVideoTutorials((prev) => {
          if (prev.some((t) => t.id === tutorial.id)) return prev;
          return [tutorial, ...prev];
        });
      }
    };

    const handleTutorialDeleted = ({ id }) => {
      setVideoTutorials((prev) => prev.filter((t) => t.id !== id));
    };

    const handleClassSettingsUpdated = ({ kelas, chat_paused, guru_only_chat, pinned_message_id }) => {
      if (kelas === activeKelas) {
        setChatPaused(Boolean(chat_paused));
        setGuruOnlyChat(Boolean(guru_only_chat));
        setPinnedMessageId(pinned_message_id || null);
      }
    };

    const handleChatPaused = ({ message }) => {
      setToastMsg(`⏸️ ${message}`);
      setTimeout(() => setToastMsg(""), 4000);
    };

    socket.on("new_message", handleNewMessage);
    socket.on("online_list", handleOnlineList);
    socket.on("grade_updated", handleGradeUpdated);
    socket.on("grade_deleted", handleGradeDeleted);
    socket.on("quiz_published", handleQuizPublished);
    socket.on("quiz_submitted", handleQuizSubmitted);
    socket.on("quiz_graded", handleQuizGraded);
    socket.on("message_deleted", handleMessageDeleted);
    
    socket.on("game_invitation", handleGameInvitation);
    socket.on("game_started", handleGameStarted);
    socket.on("game_cancelled", handleGameCancelled);
    socket.on("game_finished", handleGameFinished);

    socket.on("tutorial_added", handleTutorialAdded);
    socket.on("tutorial_deleted", handleTutorialDeleted);
    socket.on("class_settings_updated", handleClassSettingsUpdated);
    socket.on("chat_paused", handleChatPaused);

    return () => {
      socket.off("new_message", handleNewMessage);
      socket.off("online_list", handleOnlineList);
      socket.off("grade_updated", handleGradeUpdated);
      socket.off("grade_deleted", handleGradeDeleted);
      socket.off("quiz_published", handleQuizPublished);
      socket.off("quiz_submitted", handleQuizSubmitted);
      socket.off("quiz_graded", handleQuizGraded);
      socket.off("message_deleted", handleMessageDeleted);
      
      socket.off("game_invitation", handleGameInvitation);
      socket.off("game_started", handleGameStarted);
      socket.off("game_cancelled", handleGameCancelled);
      socket.off("game_finished", handleGameFinished);

      socket.off("tutorial_added", handleTutorialAdded);
      socket.off("tutorial_deleted", handleTutorialDeleted);
      socket.off("class_settings_updated", handleClassSettingsUpdated);
      socket.off("chat_paused", handleChatPaused);
    };
  }, [activeKelas, user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (user.role === "siswa" && activeKelas !== user.kelas) {
      setActiveKelas(user.kelas);
    }
  }, [user, activeKelas]);

  const handleSwitchKelas = (kelas) => {
    if (user.role === "siswa") {
      if (kelas !== user.kelas) {
        setToastMsg("🚫 Anda hanya bisa masuk ke kelas Anda sendiri.");
        setTimeout(() => setToastMsg(""), 3000);
      }
      return;
    }

    if (kelas === activeKelas) return;
    const updatedUser = { ...user, kelas };
    socket.emit("switch_kelas", { oldKelas: activeKelas, user: updatedUser });
    setActiveKelas(kelas);
    setUser(updatedUser);
  };

  const handleSend = (payload) => {
    if (user.role === "siswa") {
      if (activeKelas !== user.kelas) {
        setToastMsg("🚫 Anda hanya bisa mengirim pesan di kelas Anda sendiri.");
        setTimeout(() => setToastMsg(""), 3000);
        return;
      }

      if (chatPaused || guruOnlyChat) {
        setToastMsg(guruOnlyChat ? "🚫 Mode chat hanya guru aktif." : "⏸️ Chat kelas sedang dijeda oleh guru.");
        setTimeout(() => setToastMsg(""), 3000);
        return;
      }
    }

    socket.emit("send_message", {
      kelas: activeKelas,
      sender_id: user.id,
      sender_nama: user.nama,
      sender_role: user.role,
      reply_to_id: replyTo?.id || null,
      ...payload,
    });
    setReplyTo(null);
  };

  const handleReply = (msg) => {
    setReplyTo(msg);
  };

  const scrollToMessage = (msgId) => {
    const el = document.querySelector(`[data-msg-id="${msgId}"]`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedMsgId(msgId);
      setTimeout(() => setHighlightedMsgId(null), 1500);
    }
  };

  const handleToggleChatPaused = async () => {
    if (user.role !== "guru") return;

    const nextValue = !chatPaused;
    const res = await fetch(`/api/class-settings/${encodeURIComponent(activeKelas)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_paused: nextValue ? 1 : 0,
        guru_only_chat: guruOnlyChat ? 1 : 0,
        pinned_message_id: pinnedMessageId,
        user_id: user.id,
      }),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setToastMsg(`❌ ${data.error || "Gagal mengubah status chat."}`);
      setTimeout(() => setToastMsg(""), 3000);
      return;
    }

    const data = await res.json();
    setChatPaused(Boolean(data.chat_paused));
    setToastMsg(nextValue ? "⏸️ Chat siswa dijeda." : "▶️ Chat siswa aktif kembali.");
    setTimeout(() => setToastMsg(""), 3000);
  };

  const handleToggleGuruOnlyChat = async () => {
    if (user.role !== "guru") return;

    const nextValue = !guruOnlyChat;
    const res = await fetch(`/api/class-settings/${encodeURIComponent(activeKelas)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_paused: chatPaused ? 1 : 0,
        guru_only_chat: nextValue ? 1 : 0,
        pinned_message_id: pinnedMessageId,
        user_id: user.id,
      }),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setToastMsg(`❌ ${data.error || "Gagal mengubah mode chat hanya guru."}`);
      setTimeout(() => setToastMsg(""), 3000);
      return;
    }

    setGuruOnlyChat(nextValue);
    setToastMsg(nextValue ? "🚫 Chat hanya guru diaktifkan." : "✅ Chat dibuka untuk siswa.");
    setTimeout(() => setToastMsg(""), 3000);
  };

  const handlePinMessage = async (messageId) => {
    if (user.role !== "guru") return;
    const nextPinned = pinnedMessageId === messageId ? null : messageId;
    const res = await fetch(`/api/class-settings/${encodeURIComponent(activeKelas)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_paused: chatPaused ? 1 : 0,
        guru_only_chat: guruOnlyChat ? 1 : 0,
        pinned_message_id: nextPinned,
        user_id: user.id,
      }),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setToastMsg(`❌ ${data.error || "Gagal menyematkan pesan."}`);
      setTimeout(() => setToastMsg(""), 3000);
      return;
    }

    setPinnedMessageId(nextPinned);
    setToastMsg(nextPinned ? "📌 Pesan disematkan." : "📌 Sematan dihapus.");
    setTimeout(() => setToastMsg(""), 3000);
  };

  const handleConfirmResetRequest = async (requestId) => {
    if (user.role !== "guru") return;

    try {
      const res = await fetch("/api/password-reset/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request_id: requestId, teacher_id: user.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToastMsg(`❌ ${data.error || "Gagal konfirmasi reset password."}`);
        setTimeout(() => setToastMsg(""), 3000);
        return;
      }

      setResetRequests((prev) => prev.map((req) => (req.id === requestId ? { ...req, status: "verified", otp_code: data.otp_code } : req)));
      setToastMsg(`✅ Kode verifikasi: ${data.otp_code} — berikan kepada siswa.`);
      setTimeout(() => setToastMsg(""), 5000);
    } catch {
      setToastMsg("❌ Gagal mengonfirmasi reset password.");
      setTimeout(() => setToastMsg(""), 3000);
    }
  };

  const handleGiveGrade = (data) => {
    socket.emit("give_grade", data);
  };

  const handleDeleteGrade = (data) => {
    socket.emit("delete_grade", data);
  };

  const handleDeleteMessage = (message_id) => {
    if (!confirm("Hapus pesan ini?")) return;
    
    socket.emit("delete_message", { message_id, user_id: user.id, kelas: activeKelas }, (response) => {
      if (response && response.ok) {
        // Tampilkan toast
        setToastMsg("✅ Pesan berhasil dihapus");
        setTimeout(() => setToastMsg(""), 3000);
        
        // Tampilkan notifikasi browser
        showBrowserNotification("Pesan Dihapus", {
          body: "Pesan Anda telah berhasil dihapus dari obrolan."
        });
      } else {
        setToastMsg("❌ " + (response?.error || "Gagal menghapus pesan"));
        setTimeout(() => setToastMsg(""), 3000);
      }
    });
  };

  const handleCreateAssignment = async (judul, tagsInput = []) => {
    try {
      const res = await fetch("/api/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kelas: activeKelas,
          judul,
          required_tags: tagsInput,
          created_by: user.id,
          created_by_nama: user.nama,
        }),
      });
      const saved = await res.json();
      if (res.ok) {
        setAssignments((prev) => [saved, ...prev]);
        const tagSet = new Set(requiredTags);
        (Array.isArray(tagsInput) ? tagsInput : []).forEach((tag) => {
          const normalized = tag.trim();
          if (normalized) tagSet.add(normalized.startsWith("#") ? normalized.toLowerCase() : `#${normalized.toLowerCase()}`);
        });
        setRequiredTags([...tagSet]);
        setToastMsg("✅ Tugas berhasil dibuat");
        setTimeout(() => setToastMsg(""), 3000);
      } else {
        setToastMsg(`❌ ${saved.error || "Gagal buat tugas"}`);
        setTimeout(() => setToastMsg(""), 3000);
      }
    } catch {
      setToastMsg("❌ Gagal buat tugas");
      setTimeout(() => setToastMsg(""), 3000);
    }
  };

  const handleAssignGrades = async (assignmentId, gradeIds) => {
    try {
      const res = await fetch(`/api/assignments/${assignmentId}/assign`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grade_ids: gradeIds }),
      });
      const updated = await res.json();
      if (res.ok) {
        // Refresh grades
        setGrades((prev) =>
          prev.map((g) => {
            const found = updated.find((u) => u.id === g.id);
            return found ? found : g;
          })
        );
      }
    } catch (err) {
      console.error("Gagal assign grades:", err);
    }
  };

  const handleDeleteAssignment = async (assignmentId) => {
    if (!confirm("Hapus judul tugas ini? Nilai tidak akan dihapus, hanya pengelompokannya.")) return;
    try {
      await fetch(`/api/assignments/${assignmentId}`, { method: "DELETE" });
      setAssignments((prev) => prev.filter((a) => a.id !== assignmentId));
      // Unassign grades locally
      setGrades((prev) =>
        prev.map((g) =>
          g.assignment_id === assignmentId ? { ...g, assignment_id: null } : g
        )
      );
    } catch (err) {
      console.error("Gagal hapus tugas:", err);
    }
  };

  const handleQuizPublished = (quiz) => {
    setQuizzes((prev) => {
      if (prev.some((q) => q.id === quiz.id)) return prev;
      return [quiz, ...prev];
    });
  };

  const handleGamePublished = (game) => {
    setGameSessions(prev => [game, ...prev]);
  };

  const handleJoinGame = (gameId) => {
    socket.emit("game_join", {
      game_id: gameId,
      student_id: user.id,
      student_nama: user.nama
    });
    // Optimistically open lobby
    handleOpenGame(gameId, "lobby");
  };

  const handleOpenGame = (gameId, phase) => {
    const game = gameSessions.find(g => g.id === gameId);
    if (game) {
      setActiveGame({ phase, id: gameId, data: game });
    }
  };

  // Filter messages: hide private messages not meant for current user
  const visibleMessages = messages.filter((msg) => {
    if (!msg.is_private) return true;
    if (msg.message_type === "quiz_answer") {
      // Only show to guru or the sender
      return user.role === "guru" || msg.sender_id === user.id;
    }
    // For any other private message
    if (msg.private_to === user.id || msg.sender_id === user.id) return true;
    if (user.role === "guru") return true;
    return false;
  });

  return (
    <div className="chat-page">
      <Sidebar
        user={user}
        kelasList={kelasList}
        activeKelas={activeKelas}
        onSwitchKelas={handleSwitchKelas}
        onlineUsers={onlineUsers}
        onLogout={onLogout}
        onOpenRekap={() => setShowRekap(true)}
        gradeCount={grades.length}
        onOpenBuatSoal={() => setShowBuatSoal(true)}
        quizCount={quizzes.filter((q) => q.status === "published").length}
        onOpenDaftarNilai={() => setShowDaftarNilai(true)}
        onOpenBuatGame={() => setShowBuatGame(true)}
        gameCount={gameSessions.filter(g => g.status === 'playing' || g.status === 'waiting').length}
        onOpenVideoGallery={() => setShowVideoGallery(true)}
        videoCount={videoTutorials.length}
        chatPaused={chatPaused}
        onToggleChatPaused={handleToggleChatPaused}
      />

      <main className="chat-main">
        <header className="chat-header">
          <span className="chat-header-brand">💬 WA-LAB</span>
          <span className="chat-header-divider">|</span>
          <h2>{activeKelas}</h2>
          <span className="chat-header-sub">{onlineUsers.length} online</span>
          <button
            className="chat-header-rekap-btn"
            onClick={() => setShowRekap(true)}
            title="Lihat Rekap Nilai"
          >
            📊 Rekap Nilai {grades.length > 0 && <span className="rekap-count">{grades.length}</span>}
          </button>
        </header>

        <div className="chat-body">
          {pinnedMessageId && (() => {
            const pinnedMsg = messages.find((m) => Number(m.id) === Number(pinnedMessageId));
            if (!pinnedMsg) return null;
            return (
              <div className="pinned-message-banner">
                <span className="pinned-message-label">📌 Pesan disematkan</span>
                <span className="pinned-message-text">
                  {pinnedMsg.sender_nama}: {pinnedMsg.isi_pesan || (pinnedMsg.file_name ? `📎 ${pinnedMsg.file_name}` : "Pesan")}
                </span>
              </div>
            );
          })()}
          {visibleMessages.length === 0 && (
            <p className="chat-empty">Belum ada pesan atau tugas di kelas ini.</p>
          )}
          {visibleMessages.map((msg) => (
            <MessageBubble
              key={msg.id}
              msg={msg}
              isMine={msg.sender_id === user.id}
              user={user}
              grade={gradeMap[msg.id] || null}
              onGiveGrade={handleGiveGrade}
              onDeleteGrade={handleDeleteGrade}
              onDeleteMessage={handleDeleteMessage}
              onReply={handleReply}
              onPinMessage={handlePinMessage}
              replyToMsg={msg.reply_to_id ? messageMap[msg.reply_to_id] || null : null}
              onScrollToMessage={scrollToMessage}
              isHighlighted={highlightedMsgId === msg.id}
              isPinned={pinnedMessageId === msg.id}
              quizData={msg.quiz_id ? quizMap[msg.quiz_id] : null}
              onOpenHasilQuiz={(id, judul, studentId) => setShowHasilQuiz({ id, judul, studentId })}
              quizRefreshTrigger={quizRefreshTrigger}
              gameData={msg.game_id ? gameSessions.find(g => g.id === msg.game_id) : null}
              onJoinGame={handleJoinGame}
              onOpenGame={handleOpenGame}
            />
          ))}
          <div ref={bottomRef} />
        </div>

        <UploadTugas
          onSend={handleSend}
          replyTo={replyTo}
          onCancelReply={() => setReplyTo(null)}
          chatPaused={chatPaused || guruOnlyChat}
          userRole={user.role}
          requiredTags={requiredTags}
        />
      </main>

      {/* Rekap Nilai Panel */}
      {showRekap && (
        <RekapNilai
          user={user}
          grades={grades}
          assignments={assignments}
          activeKelas={activeKelas}
          chatPaused={chatPaused}
          guruOnlyChat={guruOnlyChat}
          resetRequests={resetRequests}
          onToggleChatPaused={handleToggleChatPaused}
          onToggleGuruOnlyChat={handleToggleGuruOnlyChat}
          onCreateAssignment={handleCreateAssignment}
          onAssignGrades={handleAssignGrades}
          onDeleteAssignment={handleDeleteAssignment}
          onConfirmResetRequest={handleConfirmResetRequest}
          onClose={() => setShowRekap(false)}
        />
      )}

      {/* Buat Soal Panel — Guru Only */}
      {showBuatSoal && user.role === "guru" && (
        <BuatSoal
          user={user}
          activeKelas={activeKelas}
          onClose={() => setShowBuatSoal(false)}
          onPublished={handleQuizPublished}
        />
      )}

      {/* Hasil Quiz Panel — Guru Only */}
      {showHasilQuiz && user.role === "guru" && (
        <HasilQuiz
          quizId={showHasilQuiz.id}
          quizJudul={showHasilQuiz.judul}
          user={user}
          autoSelectStudentId={showHasilQuiz.studentId}
          onClose={() => setShowHasilQuiz(null)}
        />
      )}

      {/* Daftar Nilai Panel — Siswa Only */}
      {showDaftarNilai && user.role === "siswa" && (
        <DaftarNilaiSiswa
          user={user}
          activeKelas={activeKelas}
          onClose={() => setShowDaftarNilai(false)}
        />
      )}

      {/* Game Buat Panel — Guru Only */}
      {showBuatGame && user.role === "guru" && (
        <GameBuatGame
          user={user}
          activeKelas={activeKelas}
          onClose={() => setShowBuatGame(false)}
          onPublished={handleGamePublished}
        />
      )}

      {/* Game Overlays */}
      {activeGame && activeGame.phase === "lobby" && (
        <GameLobby
          user={user}
          game={activeGame.data}
          onClose={() => setActiveGame(null)}
        />
      )}
      {activeGame && activeGame.phase === "playing" && (
        <GamePlay
          user={user}
          game={activeGame.data}
          onClose={() => setActiveGame(null)}
        />
      )}
      {activeGame && activeGame.phase === "result" && (
        <GameResult
          user={user}
          game={activeGame.data}
          onClose={() => setActiveGame(null)}
        />
      )}

      {/* Video Gallery Panel */}
      {showVideoGallery && (
        <VideoGallery
          user={user}
          activeKelas={activeKelas}
          tutorials={videoTutorials}
          onClose={() => setShowVideoGallery(false)}
          onAdd={(tutorial) => {
            setVideoTutorials((prev) => {
              if (prev.some((t) => t.id === tutorial.id)) return prev;
              return [tutorial, ...prev];
            });
          }}
          onDelete={(id) => {
            setVideoTutorials((prev) => prev.filter((t) => t.id !== id));
          }}
        />
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div className="toast-notification">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
