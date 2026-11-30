import { useEffect, useState } from "react";
import socket from "../socket";

export default function GameLobby({ user, game, onClose, onGameStart }) {
  const [players, setPlayers] = useState(game?.players || []);
  const [loading, setLoading] = useState(false);
  const isGuru = user.role === "guru";

  useEffect(() => {
    const handlePlayerJoined = (data) => {
      if (data.game_id === game.id) {
        setPlayers((prev) => {
          if (!prev.find(p => p.student_id === data.player.student_id)) {
            return [...prev, data.player];
          }
          return prev;
        });
      }
    };

    socket.on("game_player_joined", handlePlayerJoined);
    return () => socket.off("game_player_joined", handlePlayerJoined);
  }, [game.id]);

  const handleStart = () => {
    if (players.length < 2) return;
    setLoading(true);
    socket.emit("game_start", { game_id: game.id });
    // Expect "game_started" event to trigger state change via ChatRoom
  };

  const handleCancel = () => {
    if (!confirm("Batalkan game ini?")) return;
    socket.emit("game_cancel", { game_id: game.id });
    onClose();
  };

  return (
    <div className="game-overlay">
      <div className="game-lobby-container">
        
        <div className="game-lobby-header">
          <button className="game-back-btn" onClick={onClose}>&larr; Chat</button>
          <div className="game-title">
            <h2>{game.judul}</h2>
            <span className="game-badge">LOBBY</span>
          </div>
          {isGuru && (
            <button className="game-cancel-btn" onClick={handleCancel}>Batalkan</button>
          )}
        </div>

        <div className="game-lobby-main">
          <div className="game-lobby-info">
            <div className="info-box pulse">
              <h3>{players.length}</h3>
              <p>Pemain Bergabung</p>
            </div>
            <div className="info-box">
              <h3>{game.question_count || (game.questions?.length || 0)}</h3>
              <p>Total Soal</p>
            </div>
          </div>

          <div className="players-grid">
            {players.length === 0 ? (
              <div className="players-empty">
                <div className="spinner"></div>
                <p>Menunggu pemain bergabung...</p>
              </div>
            ) : (
              players.map((p) => (
                <div key={p.student_id} className="player-card pop-in">
                  <div className="player-avatar">
                    {p.student_nama.charAt(0).toUpperCase()}
                  </div>
                  <span className="player-name">{p.student_nama}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="game-lobby-footer">
          {isGuru ? (
            <button 
              className={`game-btn-start-large ${players.length >= 2 ? 'ready' : ''}`}
              onClick={handleStart}
              disabled={players.length < 2 || loading}
            >
              {loading ? "Memulai..." : (players.length < 2 ? "Butuh minimal 2 pemain" : "🚀 MULAI GAME SEKARANG")}
            </button>
          ) : (
            <div className="waiting-status">
              <div className="typing-indicator">
                <span></span><span></span><span></span>
              </div>
              <p>Menunggu guru memulai game...</p>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
