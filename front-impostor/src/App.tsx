import { useEffect, useState } from "react";
import { io} from "socket.io-client";

interface Player {
  id: string;
  name: string;
  isDead?: boolean;
}

// Si estamos en producción (online), usa la URL actual. Si es local, usa localhost:3000
const socket = io(import.meta.env.PROD ? undefined : "http://localhost:3000");

export default function App() {
  const [step, setStep] = useState<"name" | "lobby" | "reveal" | "voting">("name");
  const [name, setName] = useState<string>("");
  const [roomId, setRoomId] = useState<string>("SALA1");
  const [players, setPlayers] = useState<Player[]>([]);
  
  // Lobby / Palabras
  const [textInput, setTextInput] = useState<string>("");
  const [customWords, setCustomWords] = useState<string[]>([]);
  const [votesToStart, setVotesToStart] = useState<number>(0);
  const [hasVotedStart, setHasVotedStart] = useState<boolean>(false);

  // Juego
  const [isImpostor, setIsImpostor] = useState<boolean>(false);
  const [myWord, setMyWord] = useState<string>("");
  const [amIDead, setAmIDead] = useState<boolean>(false);

  // Votación
  const [speakingOrder, setSpeakingOrder] = useState<Player[]>([]);
  const [voteCount, setVoteCount] = useState<number>(0);
  const [totalAlive, setTotalAlive] = useState<number>(0);
  const [hasVotedInMeeting, setHasVotedInMeeting] = useState<boolean>(false);

  const majority = Math.floor(players.length / 2) + 1;

  useEffect(() => {
    socket.on("playersUpdated", (p: Player[]) => {
      setPlayers(p);
      const me = p.find(pl => pl.id === socket.id);
      if (me && me.isDead) setAmIDead(true);
      else setAmIDead(false);
    });

    socket.on("wordsUpdated", (w) => setCustomWords(w));
    socket.on("voteUpdate", (d) => setVotesToStart(d.startVotes));

    socket.on("gameStart", (data) => {
      setAmIDead(false);
      setIsImpostor(data.impostor);
      setMyWord(data.impostor ? "" : (data.word || "Error"));
      setStep("reveal");
      setHasVotedStart(false);
    });

    socket.on("meetingStarted", ({ speakingOrder }) => {
      setSpeakingOrder(speakingOrder);
      setStep("voting");
      setHasVotedInMeeting(false);
      setVoteCount(0);
    });

    socket.on("voteProgress", ({ votesCount, totalAlive }) => {
      setVoteCount(votesCount);
      setTotalAlive(totalAlive);
    });

    socket.on("votingResult", ({ ejectedName, winner, gameOver }) => {
      if (gameOver) {
        if (winner === 'IMPOSTOR') {
            alert(`🔪 GANÓ EL IMPOSTOR. ${ejectedName ? ejectedName + " era inocente." : "Tripulantes eliminados."}`);
        } else {
            alert(`🚀 GANAN TRIPULANTES. ${ejectedName} era el Impostor.`);
        }
        setStep("lobby");
        setIsImpostor(false);
      } else {
        if (ejectedName) {
          alert(`💀 ${ejectedName} fue eyectado... PERO NO ERA EL IMPOSTOR.`);
        } else {
          alert("😐 Empate o Skip. Nadie fue eyectado.");
        }
        setStep("reveal");
      }
    });

    socket.on("gameReset", () => {
      setStep("lobby");
      setIsImpostor(false);
      setHasVotedStart(false);
    });

    return () => {
      socket.off("playersUpdated");
      socket.off("meetingStarted");
      socket.off("votingResult");
      // ... limpiar resto
    };
  }, []);

  // --- ACCIONES ---

  const joinRoom = () => { if (name.trim()) { socket.emit("joinRoom", { roomId, name }); setStep("lobby"); }};
  const voteStart = () => { if (!hasVotedStart) { socket.emit("voteStart", { roomId }); setHasVotedStart(true); }};
  
  const addCustomWords = () => {
    const list = textInput.split(/[\n,]+/).map(w => w.trim()).filter(w => w.length > 0);
    if(list.length) { socket.emit("addWords", { roomId, words: list }); setTextInput(""); }
  };

  const callMeeting = () => {
    if(!amIDead) socket.emit("startMeeting", { roomId });
  };

  const castVote = (targetId: string) => {
    if (!hasVotedInMeeting && !amIDead) {
      socket.emit("castVote", { roomId, targetId });
      setHasVotedInMeeting(true);
    }
  };

  // --- VISTAS ---

  return (
    <div style={styles.mainContainer}>
      <style>{`
        * { box-sizing: border-box; }
        body { margin: 0; font-family: 'Inter', sans-serif; overflow: hidden; }
        @keyframes fadeIn { from { opacity: 0; transform: scale(0.95); } to { opacity: 1; transform: scale(1); } }
        @keyframes pulse { 0% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.7); } 70% { box-shadow: 0 0 0 20px rgba(239, 68, 68, 0); } }
        .fade-in { animation: fadeIn 0.4s ease-out forwards; }
        .pulse-red { animation: pulse 2s infinite; }
        ::-webkit-scrollbar { width: 5px; }
        ::-webkit-scrollbar-thumb { background: #334155; borderRadius: 5px; }
      `}</style>

      {/* VISTA 1: LOGIN */}
      {step === "name" && (
        <div style={styles.glassCard} className="fade-in">
          <h1 style={styles.title}>🕵️‍♂️ IMPOSTOR LA SECTA</h1>
          <p style={styles.subtitle}>Ingresa tu nombre</p>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" style={styles.input} />
          <input value={roomId} onChange={(e) => setRoomId(e.target.value.toUpperCase())} placeholder="Sala" style={styles.input} />
          <button onClick={joinRoom} style={styles.primaryBtn}>Unirse a la Misión</button>
        </div>
      )}

      {/* VISTA 2: LOBBY */}
      {step === "lobby" && (
        <div style={{...styles.glassCard, width: '95%', maxWidth: '800px', flexDirection: 'row', flexWrap: 'wrap', alignItems:'flex-start'}} className="fade-in">
          
          {/* Izquierda: Jugadores */}
          <div style={{flex: 1, minWidth: '280px', padding: '10px'}}>
            <div style={styles.headerRow}>
              <h2 style={{margin:0, fontSize: '1.5rem'}}>Sala: <span style={{color: '#38bdf8'}}>{roomId}</span></h2>
              <div style={styles.badge}>{players.length}</div>
            </div>
            <div style={styles.playerGrid}>
              {players.map((p) => (
                <div key={p.id} style={p.id === socket.id ? styles.playerCardMe : styles.playerCard}>
                  {p.id === socket.id ? "😎" : "👤"} {p.name}
                </div>
              ))}
            </div>
            <div style={{marginTop: 20}}>
               <div style={styles.progressContainer}><div style={{...styles.progressFill, width: `${(votesToStart / majority) * 100}%`}}></div></div>
               <button onClick={voteStart} disabled={hasVotedStart || players.length < 3} style={hasVotedStart ? styles.disabledBtn : styles.successBtn}>
                 {hasVotedStart ? `Esperando (${votesToStart}/${majority})` : (players.length < 3 ? "Mínimo 3 jugadores" : "VOTAR INICIO")}
               </button>
            </div>
          </div>

          {/* Derecha: Palabras */}
          <div style={{flex: 1, minWidth: '280px', padding: '10px', borderLeft: '1px solid rgba(255,255,255,0.1)'}}>
             <h3 style={{margin: '0 0 10px 0', fontSize: '1rem', color: '#fbbf24'}}>📝 Bolsa de Palabras</h3>
             <textarea value={textInput} onChange={e=>setTextInput(e.target.value)} placeholder="Pega tu lista aquí..." style={{...styles.input, height: 80, resize:'none'}} />
             <button onClick={addCustomWords} style={{...styles.secondaryBtn, width:'100%', marginBottom:15}}>Añadir Palabras</button>
             
             <div style={styles.wordListContainer}>
                {customWords.map((w, i) => <span key={i} style={styles.wordChip}>{w}</span>)}
                {customWords.length === 0 && <span style={{fontSize:'0.8rem', color:'#64748b'}}>Lista vacía (se usarán palabras default)</span>}
             </div>
          </div>
        </div>
      )}

      {/* VISTA 3: JUEGO / REVELAR */}
      {step === "reveal" && (
        <div style={{...styles.fullScreenOverlay, background: isImpostor ? "radial-gradient(circle, #450a0a 0%, #000000 100%)" : "radial-gradient(circle, #0f172a 0%, #1e293b 100%)"}}>
          {amIDead && <div style={styles.deadBanner}>👻 ESPECTADOR (MUERTO)</div>}
          
          <div style={styles.roleContainer} className="fade-in">
             {isImpostor ? (
                <>
                  <div style={{fontSize:'6rem'}} className="pulse-red">🤫</div>
                  <h1 style={styles.impostorTitle}>IMPOSTOR</h1>
                  <p style={styles.roleDesc}>No conoces la palabra.<br/>Miente.</p>
                </>
             ) : (
                <>
                  <div style={{fontSize:'6rem'}}>😇</div>
                  <h1 style={styles.crewTitle}>INOCENTE</h1>
                  <div style={styles.secretWordCard}>{myWord}</div>
                </>
             )}
          </div>

          {!amIDead && (
            <button onClick={callMeeting} style={styles.emergencyBtn}>
               🚨 REUNIÓN DE EMERGENCIA
            </button>
          )}

          <div style={styles.statusFooter}>
             Vivos: {players.filter(p => !p.isDead).length} / {players.length}
          </div>
        </div>
      )}

      {/* VISTA 4: VOTACIÓN (NUEVA ESTÉTICA) */}
      {step === "voting" && (
        <div style={{...styles.fullScreenOverlay, background: "rgba(15, 23, 42, 0.95)", backdropFilter: 'blur(10px)'}}>
           <div style={{...styles.glassCard, maxWidth: '600px', border:'1px solid #6366f1'}}>
              <h2 style={{margin:0, color:'white', textTransform:'uppercase', letterSpacing:2}}>🗳️ ¿Quién es el Impostor?</h2>
              <p style={{color:'#94a3b8', fontSize:'0.9rem'}}>Votos: {voteCount} / {totalAlive}</p>

              <div style={styles.speakingOrderBox}>
                 <span style={{color:'#fbbf24', fontWeight:'bold', display:'block', marginBottom:5}}>🎤 Orden sugerido:</span>
                 <div style={{display:'flex', gap:10, overflowX:'auto', paddingBottom:5}}>
                    {speakingOrder.map((p, i) => (
                       <div key={p.id} style={styles.orderBadge}>
                          <span style={{opacity:0.5, marginRight:5}}>{i+1}.</span>{p.name}
                       </div>
                    ))}
                 </div>
              </div>

              <div style={styles.votingGrid}>
                 {players.map(p => (
                    <button 
                       key={p.id} 
                       onClick={() => castVote(p.id)}
                       disabled={hasVotedInMeeting || p.isDead || amIDead}
                       style={{
                          ...styles.voteCard,
                          opacity: p.isDead ? 0.4 : 1,
                          borderColor: p.isDead ? 'transparent' : (hasVotedInMeeting ? '#334155' : '#ef4444'),
                          cursor: (p.isDead || hasVotedInMeeting) ? 'default' : 'pointer'
                       }}
                    >
                       <span style={{fontSize:'1.5rem'}}>{p.isDead ? "💀" : "👤"}</span>
                       <span>{p.name}</span>
                    </button>
                 ))}
                 <button onClick={() => castVote("SKIP")} disabled={hasVotedInMeeting || amIDead} style={{...styles.voteCard, gridColumn:'1 / -1', borderColor: '#64748b'}}>
                    💨 SKIP (SALTAR VOTO)
                 </button>
              </div>

              {hasVotedInMeeting && <p style={{color:'#4ade80', fontWeight:'bold', marginTop:10}}>¡Voto enviado! Esperando a los demás...</p>}
           </div>
        </div>
      )}

    </div>
  );
}

// ============================
//      ESTILOS "CYBERPUNK / GLASS"
// ============================
const styles: Record<string, React.CSSProperties> = {
  mainContainer: { position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" },
  
  glassCard: { background: "rgba(30, 41, 59, 0.6)", backdropFilter: "blur(12px)", borderRadius: "20px", border: "1px solid rgba(255, 255, 255, 0.1)", padding: "30px", width: "90%", maxWidth: "400px", boxShadow: "0 20px 50px rgba(0, 0, 0, 0.5)", textAlign: "center", display: "flex", flexDirection: "column", gap: "10px", color: "white" },
  
  title: { fontSize: "2rem", fontWeight: "800", marginBottom: "5px", background: "linear-gradient(to right, #38bdf8, #818cf8)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", margin: 0 },
  subtitle: { color: "#94a3b8", fontSize: "1rem", marginBottom: "20px" },
  input: { background: "rgba(15, 23, 42, 0.6)", border: "1px solid #334155", color: "white", padding: "12px", borderRadius: "8px", fontSize: "1rem", outline: "none", width: "100%", textAlign: "center" },
  
  primaryBtn: { background: "linear-gradient(90deg, #2563eb 0%, #4f46e5 100%)", color: "white", border: "none", padding: "12px", fontSize: "1rem", fontWeight: "bold", borderRadius: "8px", cursor: "pointer", marginTop: "10px" },
  secondaryBtn: { background: "#475569", color: "white", border: "none", padding: "8px", fontSize: "0.9rem", fontWeight: "bold", borderRadius: "8px", cursor: "pointer" },
  successBtn: { background: "linear-gradient(90deg, #10b981 0%, #059669 100%)", color: "white", border: "none", padding: "12px", fontSize: "0.9rem", fontWeight: "bold", borderRadius: "8px", cursor: "pointer", width: "100%", boxShadow: "0 5px 20px rgba(16, 185, 129, 0.3)" },
  disabledBtn: { background: "#334155", color: "#94a3b8", border: "none", padding: "12px", fontSize: "0.9rem", borderRadius: "8px", cursor: "not-allowed", width: "100%" },

  // Lobby
  headerRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  badge: { background: '#334155', padding: '5px 10px', borderRadius: '20px', fontSize: '0.8rem', fontWeight: 'bold' },
  playerGrid: { display: 'grid', gridTemplateColumns: '1fr', gap: '8px', maxHeight: '200px', overflowY: 'auto', marginBottom: '10px' },
  playerCard: { background: '#1e293b', padding: '8px 12px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '10px', border: '1px solid #334155', fontSize: '0.85rem' },
  playerCardMe: { background: 'rgba(56, 189, 248, 0.15)', padding: '8px 12px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '10px', border: '1px solid #38bdf8', fontSize: '0.85rem', fontWeight: 'bold', color: '#38bdf8' },
  
  wordListContainer: { background: 'rgba(0,0,0,0.2)', borderRadius: '8px', padding: '10px', height: '120px', overflowY: 'auto', textAlign: 'left' },
  wordChip: { display: 'inline-block', background: '#475569', padding: '4px 8px', borderRadius: '15px', fontSize: '0.75rem', color: '#e2e8f0', margin:'2px' },
  progressContainer: { height: '6px', width: '100%', background: 'rgba(255,255,255,0.1)', borderRadius: '3px', marginBottom: '10px', overflow: 'hidden' },
  progressFill: { height: '100%', background: '#38bdf8', transition: 'width 0.3s ease' },

  // Reveal / Game
  fullScreenOverlay: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 50, color: 'white' },
  roleContainer: { textAlign: 'center' },
  impostorTitle: { fontSize: '3.5rem', color: '#ef4444', fontWeight: '900', letterSpacing: '4px', margin: '0', textShadow: '0 0 30px rgba(239, 68, 68, 0.5)' },
  crewTitle: { fontSize: '3rem', color: '#38bdf8', fontWeight: '900', letterSpacing: '2px', margin: '0', textShadow: '0 0 30px rgba(56, 189, 248, 0.5)' },
  roleDesc: { fontSize: '1.2rem', opacity: 0.8 },
  secretWordCard: { background: 'white', color: '#0f172a', padding: '20px 60px', fontSize: '3rem', fontWeight: '900', borderRadius: '15px', display: 'inline-block', marginTop: '30px', boxShadow: '0 10px 40px rgba(0,0,0,0.5)', transform: 'rotate(-2deg)' },
  emergencyBtn: { marginTop: 60, background: '#ef4444', color:'white', border:'none', padding:'15px 40px', borderRadius:50, fontSize:'1.2rem', fontWeight:'bold', cursor:'pointer', boxShadow:'0 0 30px rgba(239,68,68,0.4)', animation:'pulse 2s infinite' },
  deadBanner: { position:'absolute', top:0, width:'100%', background:'rgba(255,0,0,0.3)', color:'red', textAlign:'center', padding:10, fontWeight:'bold', letterSpacing:2 },
  statusFooter: { position:'absolute', bottom:20, color:'#64748b', fontSize:'0.9rem'},

  // Voting Styles (Mejorados)
  speakingOrderBox: { background: 'rgba(0,0,0,0.2)', padding:10, borderRadius:10, width:'100%', marginBottom:15, textAlign:'left' },
  orderBadge: { background:'#4f46e5', padding:'5px 10px', borderRadius:15, fontSize:'0.85rem', whiteSpace:'nowrap' },
  votingGrid: { display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, width:'100%' },
  voteCard: { background:'rgba(255,255,255,0.05)', border:'1px solid #334155', padding:15, borderRadius:10, color:'white', display:'flex', alignItems:'center', gap:10, transition:'0.2s', fontSize:'1rem' },
};