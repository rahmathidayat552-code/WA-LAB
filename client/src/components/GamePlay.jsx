import { useEffect, useState, useRef } from "react";
import socket from "../socket";

export default function GamePlay({ user, game, onClose }) {
  const [question, setQuestion] = useState(null);
  const [nomor, setNomor] = useState(0);
  const [total, setTotal] = useState(game.question_count || 1);
  const [timeLeft, setTimeLeft] = useState(game.timer_per_soal || 15);
  const [myAnswer, setMyAnswer] = useState(null);
  
  // States untuk Result per soal
  const [showResult, setShowResult] = useState(false);
  const [correctAnswer, setCorrectAnswer] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [totalPlayers, setTotalPlayers] = useState(0);
  
  // Stats pemain
  const [myScore, setMyScore] = useState(0);
  const [myStreak, setMyStreak] = useState(0);
  
  const timerRef = useRef(null);
  const isGuru = user.role === "guru";
  
  const MAX_TIME = game.timer_per_soal || 15;

  useEffect(() => {
    const handleQuestion = (data) => {
      if (data.game_id !== game.id) return;
      
      setQuestion(data.question);
      setNomor(data.nomor);
      setTotal(data.total);
      setTimeLeft(data.timeLeft);
      setMyAnswer(null);
      setShowResult(false);
      setCorrectAnswer(null);
      setAnsweredCount(0);
      
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            clearInterval(timerRef.current);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    };

    const handleAnswerReceived = (data) => {
      if (data.game_id !== game.id) return;
      setAnsweredCount(data.answeredCount);
      setTotalPlayers(data.totalPlayers);
    };

    const handleQuestionResult = (data) => {
      if (data.game_id !== game.id) return;
      if (timerRef.current) clearInterval(timerRef.current);
      
      setCorrectAnswer(data.correctAnswer);
      setLeaderboard(data.leaderboard.slice(0, 5)); // Top 5 mini leaderboard
      setShowResult(true);
      
      // Update my score if student
      if (!isGuru) {
        const myData = data.leaderboard.find(p => p.student_id === user.id);
        if (myData) {
          setMyScore(myData.total_skor);
          setMyStreak(myData.streak);
        }
      }
    };

    socket.on("game_question", handleQuestion);
    socket.on("game_answer_received", handleAnswerReceived);
    socket.on("game_question_result", handleQuestionResult);

    return () => {
      socket.off("game_question", handleQuestion);
      socket.off("game_answer_received", handleAnswerReceived);
      socket.off("game_question_result", handleQuestionResult);
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [game.id, isGuru, user.id]);

  const handleAnswer = (opsi) => {
    if (myAnswer || showResult || isGuru) return;
    
    setMyAnswer(opsi);
    // Hitung response_ms dari sisa waktu (kasar, harusnya dari start time, tapi ok untuk demo)
    const elapsed = MAX_TIME - timeLeft;
    const responseMs = elapsed * 1000;
    
    socket.emit("game_answer", {
      game_id: game.id,
      question_id: question.id,
      jawaban: opsi,
      response_ms: responseMs > 0 ? responseMs : 0
    });
  };

  const timerRatio = timeLeft / MAX_TIME;
  let timerColor = "var(--primary)";
  if (timerRatio < 0.3) timerColor = "#ff4444";
  else if (timerRatio < 0.6) timerColor = "#ffbb33";

  // Option helper
  const renderOption = (key, text, colorClass) => {
    let btnClass = `game-option-btn ${colorClass}`;
    
    if (showResult) {
      if (key === correctAnswer) btnClass += " correct-ans pulse-win";
      else if (myAnswer === key && key !== correctAnswer) btnClass += " wrong-ans shake-lose";
      else btnClass += " dim";
    } else if (myAnswer) {
      if (myAnswer === key) btnClass += " selected";
      else btnClass += " dim";
    }

    return (
      <button 
        key={key} 
        className={btnClass} 
        onClick={() => handleAnswer(key)}
        disabled={!!myAnswer || showResult || isGuru}
      >
        <div className="opt-key">{key.toUpperCase()}</div>
        <div className="opt-text">{text}</div>
      </button>
    );
  };

  if (!question) {
    return (
      <div className="game-overlay">
        <div className="game-lobby-container" style={{justifyContent: 'center', alignItems: 'center'}}>
           <h2>Siap-siap...</h2>
           <div className="spinner" style={{width: '60px', height: '60px', marginTop:'20px'}}></div>
        </div>
      </div>
    );
  }

  return (
    <div className="game-overlay gameplay-bg">
      {/* HEADER */}
      <div className="game-play-header">
        <div className="game-header-left">
          <div className="question-counter">Soal {nomor} / {total}</div>
          {isGuru && <div className="guru-badge">👀 Mode Monitor</div>}
        </div>
        
        <div className="game-timer-container">
          <svg className="timer-ring" width="60" height="60">
            <circle cx="30" cy="30" r="26" fill="none" stroke="var(--bg-surface)" strokeWidth="6" />
            <circle 
              cx="30" cy="30" r="26" 
              fill="none" 
              stroke={timerColor} 
              strokeWidth="6"
              strokeDasharray="163.36"
              strokeDashoffset={163.36 * (1 - timerRatio)}
              transform="rotate(-90 30 30)"
              style={{transition: 'stroke-dashoffset 1s linear, stroke 0.5s'}}
            />
          </svg>
          <div className="timer-text" style={{color: timerColor}}>{timeLeft}</div>
        </div>

        <div className="game-header-right">
          {!isGuru && (
            <div className="player-live-stats">
              <div className="stat-score">⭐ {myScore}</div>
              {myStreak >= 2 && <div className="stat-streak pop-in">🔥 {myStreak} Streak</div>}
            </div>
          )}
          {isGuru && (
            <button className="game-cancel-btn" onClick={onClose} style={{marginLeft:'15px', background:'transparent', color:'var(--text-secondary)'}}>Tutup Monitor</button>
          )}
        </div>
      </div>

      {/* MAIN CONTENT */}
      <div className="game-play-main">
        {/* SOAL CARD */}
        <div className="question-card pop-in">
          <h2>{question.pertanyaan}</h2>
        </div>

        {/* OPTIONS GRID */}
        <div className="options-grid">
          {renderOption("a", question.opsi_a, "opt-red")}
          {renderOption("b", question.opsi_b, "opt-blue")}
          {renderOption("c", question.opsi_c, "opt-yellow")}
          {renderOption("d", question.opsi_d, "opt-green")}
        </div>

        {/* STATUS BAR */}
        <div className="game-status-bar">
          {!showResult && (
            <div className="waiting-answers">
              <div className="progress-bar-bg">
                <div 
                  className="progress-bar-fill" 
                  style={{width: `${totalPlayers > 0 ? (answeredCount/totalPlayers)*100 : 0}%`}}
                ></div>
              </div>
              <span>{answeredCount} / {totalPlayers || '?'} pemain sudah menjawab</span>
            </div>
          )}

          {showResult && !isGuru && (
            <div className={`result-banner pop-in ${myAnswer === correctAnswer ? 'banner-win' : 'banner-lose'}`}>
              {myAnswer === correctAnswer ? (
                <><h2>✅ Benar!</h2><p>Poin ditambahkan!</p></>
              ) : (
                <><h2>❌ Salah!</h2><p>Jawaban benar: {correctAnswer.toUpperCase()}</p></>
              )}
            </div>
          )}
        </div>
      </div>

      {/* MINI LEADERBOARD (Shows during result phase) */}
      {showResult && (
        <div className="mini-leaderboard slide-up">
          <h3>Top 5 Sementara</h3>
          <ul>
            {leaderboard.map((p, i) => (
              <li key={p.student_id} className={p.student_id === user.id ? "is-me" : ""}>
                <span className="rank">#{i+1}</span>
                <span className="name">{p.student_nama}</span>
                <span className="score">{p.total_skor}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

    </div>
  );
}
