import { useEffect, useState } from "react";

export default function GameCard({ msg, user, gameData, onJoinGame, onOpenGame }) {
  const [playerCount, setPlayerCount] = useState(gameData?.player_count || 0);
  const gameId = msg.game_id;
  const isGuru = user?.role === "guru";

  useEffect(() => {
    if (gameData) setPlayerCount(gameData.player_count || 0);
  }, [gameData]);

  const statusLabel = {
    waiting: "Menunggu Pemain",
    playing: "Sedang Berlangsung",
    finished: "Selesai",
    cancelled: "Dibatalkan",
  };

  const statusClass = {
    waiting: "game-status-waiting",
    playing: "game-status-playing",
    finished: "game-status-finished",
    cancelled: "game-status-cancelled",
  };

  const status = gameData?.status || "waiting";

  return (
    <div className="game-card">
      <div className="game-card-header">
        <span className="game-card-icon">🎮</span>
        <span className="game-card-badge">QUIZ RACE</span>
        <span className={`game-card-status ${statusClass[status] || ""}`}>
          {statusLabel[status] || status}
        </span>
      </div>

      <h4 className="game-card-title">{gameData?.judul || msg.isi_pesan}</h4>

      <div className="game-card-meta">
        <span>📊 {gameData?.question_count || "?"} soal</span>
        <span>⏱️ {gameData?.timer_per_soal || 15} detik/soal</span>
        <span>👥 {playerCount} pemain</span>
      </div>

      <div className="game-card-footer">
        <span className="game-card-sender">👤 {msg.sender_nama}</span>

        {status === "waiting" && !isGuru && (
          <button
            className="game-card-btn game-btn-join"
            onClick={() => onJoinGame && onJoinGame(gameId)}
          >
            🎮 Gabung
          </button>
        )}

        {status === "waiting" && isGuru && (
          <button
            className="game-card-btn game-btn-start"
            onClick={() => onOpenGame && onOpenGame(gameId, "lobby")}
          >
            🏟️ Lihat Lobby
          </button>
        )}

        {status === "playing" && (
          <button
            className="game-card-btn game-btn-playing"
            onClick={() => onOpenGame && onOpenGame(gameId, "playing")}
          >
            🏁 Lihat Game
          </button>
        )}

        {status === "finished" && (
          <button
            className="game-card-btn game-btn-result"
            onClick={() => onOpenGame && onOpenGame(gameId, "result")}
          >
            🏆 Lihat Hasil
          </button>
        )}

        {status === "cancelled" && (
          <span className="game-card-cancelled-text">Game dibatalkan</span>
        )}
      </div>
    </div>
  );
}
