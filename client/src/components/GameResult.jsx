import { useEffect, useState } from "react";
import socket from "../socket";

export default function GameResult({ user, game, onClose }) {
  const [leaderboard, setLeaderboard] = useState([]);
  const [losers, setLosers] = useState([]);
  const [penaltyQuizId, setPenaltyQuizId] = useState(null);
  const [loading, setLoading] = useState(true);

  const isGuru = user.role === "guru";

  useEffect(() => {
    // If we have final data passed from ChatRoom state (from socket event)
    if (game.finalData) {
      setLeaderboard(game.finalData.finalLeaderboard || []);
      setLosers(game.finalData.losers || []);
      setPenaltyQuizId(game.finalData.penaltyQuizId);
      setLoading(false);
    } else {
      // Fetch fallback if opened from chat history
      fetch(`/api/games/${game.id}/detail`)
        .then(res => res.json())
        .then(data => {
          setLeaderboard(data.players || []);
          const topScore = data.players.length > 0 ? data.players[0].total_skor : 0;
          const threshold = (data.penalty_threshold / 100) * topScore;
          const calcLosers = data.players.filter(p => p.total_skor < threshold && topScore > 0);
          setLosers(calcLosers);
          setPenaltyQuizId(data.penalty_quiz_id);
          setLoading(false);
        })
        .catch(() => setLoading(false));
    }
  }, [game]);

  if (loading) {
    return <div className="game-overlay"><div className="spinner"></div></div>;
  }

  const top3 = leaderboard.slice(0, 3);
  const rest = leaderboard.slice(3);

  // Check if I am a loser
  const amILoser = !isGuru && losers.some(l => l.student_id === user.id);
  const myRank = !isGuru ? leaderboard.findIndex(p => p.student_id === user.id) + 1 : 0;

  const handleKerjakanPenalti = () => {
    if (penaltyQuizId) {
      window.open(`/quiz/${penaltyQuizId}`, "_blank");
    }
  };

  return (
    <div className="game-overlay result-bg">
      <div className="game-result-container pop-in">
        
        <div className="result-header">
          <h1>Game Selesai! 🎉</h1>
          <p>{game.judul}</p>
        </div>

        {/* Podium for Top 3 */}
        <div className="podium-container slide-up">
          {top3[1] && (
            <div className="podium-step step-2">
              <div className="avatar-lg">{top3[1].student_nama.charAt(0)}</div>
              <div className="name">{top3[1].student_nama}</div>
              <div className="score">{top3[1].total_skor}</div>
              <div className="block block-2">🥈 2nd</div>
            </div>
          )}
          {top3[0] && (
            <div className="podium-step step-1">
              <div className="avatar-lg winner-glow">{top3[0].student_nama.charAt(0)}</div>
              <div className="name winner-name">{top3[0].student_nama}</div>
              <div className="score">{top3[0].total_skor}</div>
              <div className="block block-1">🥇 1st</div>
            </div>
          )}
          {top3[2] && (
            <div className="podium-step step-3">
              <div className="avatar-lg">{top3[2].student_nama.charAt(0)}</div>
              <div className="name">{top3[2].student_nama}</div>
              <div className="score">{top3[2].total_skor}</div>
              <div className="block block-3">🥉 3rd</div>
            </div>
          )}
        </div>

        {/* User specific message */}
        {!isGuru && (
          <div className="my-result-card slide-up" style={{animationDelay:'0.3s'}}>
            {amILoser ? (
              <div className="loser-warning">
                <h3>⚠️ Skor Kamu Kurang!</h3>
                <p>Kamu mendapat peringkat #{myRank}. Kamu wajib mengerjakan soal penalti yang diberikan guru.</p>
                {penaltyQuizId && (
                  <button className="penalty-btn pop-in" onClick={handleKerjakanPenalti}>
                    📝 Kerjakan Soal Penalti
                  </button>
                )}
              </div>
            ) : (
              <div className="winner-grats">
                <h3>🎉 Hebat! Kamu aman.</h3>
                <p>Peringkat #{myRank} dengan total skor {leaderboard.find(p=>p.student_id===user.id)?.total_skor}.</p>
              </div>
            )}
          </div>
        )}

        {isGuru && penaltyQuizId && (
          <div className="my-result-card slide-up" style={{animationDelay:'0.3s'}}>
            <h3>Rekap Penalti</h3>
            <p><strong>{losers.length} siswa</strong> harus mengerjakan soal penalti.</p>
          </div>
        )}

        {/* Full Leaderboard */}
        <div className="full-leaderboard slide-up" style={{animationDelay:'0.5s'}}>
          <h3>Leaderboard Lengkap</h3>
          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Nama Pemain</th>
                  <th>Skor Akhir</th>
                  <th>Benar</th>
                  <th>Salah</th>
                  <th>Max Streak</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((p, i) => (
                  <tr key={p.student_id} className={p.student_id === user.id ? "is-me" : ""}>
                    <td>#{i+1}</td>
                    <td>{p.student_nama}</td>
                    <td><strong>{p.total_skor}</strong></td>
                    <td style={{color:'green'}}>{p.jawaban_benar}</td>
                    <td style={{color:'red'}}>{p.jawaban_salah}</td>
                    <td>🔥 {p.max_streak}</td>
                    <td>
                      {losers.some(l=>l.student_id===p.student_id) ? 
                        <span className="badge badge-danger">Kena Penalti</span> : 
                        <span className="badge badge-success">Aman</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="result-actions">
          <button className="back-chat-btn" onClick={onClose}>&larr; Kembali ke Chat</button>
        </div>

      </div>
    </div>
  );
}
