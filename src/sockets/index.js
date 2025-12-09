// src/sockets/index.js

const DEFAULT_WORDS = ["Pizza", "Guitarra", "Playa", "Internet", "Gato", "Elon Musk", "JavaScript"];
const rooms = {};

export const initializeSockets = (io) => {
  io.on("connection", (socket) => {
    
    // --- 1. UNIRSE ---
    socket.on("joinRoom", ({ roomId, name }) => {
      socket.join(roomId);
      if (!rooms[roomId]) {
        rooms[roomId] = {
          players: [], 
          customWords: [],
          votersStart: new Set(),
          phase: "lobby", 
          votes: {}, 
        };
      }
      const room = rooms[roomId];
      const isGameRunning = room.phase !== "lobby";
      
      const player = { 
        id: socket.id, 
        name, 
        isImpostor: false, 
        isDead: isGameRunning 
      };
      
      room.players.push(player);
      io.to(roomId).emit("playersUpdated", room.players);
      io.to(roomId).emit("wordsUpdated", room.customWords);
      
      if(isGameRunning) io.to(socket.id).emit("syncGame", { phase: room.phase });
      emitVoteUpdate(io, roomId);
    });

    // --- AGREGAR PALABRAS ---
    socket.on("addWords", ({ roomId, words }) => {
      const room = rooms[roomId];
      if (!room || !Array.isArray(words)) return;
      words.forEach((w) => {
        if (typeof w === "string" && w.trim().length > 0) room.customWords.push(w.trim().toUpperCase());
      });
      io.to(roomId).emit("wordsUpdated", room.customWords);
    });

    // --- VOTO START ---
    socket.on("voteStart", ({ roomId }) => {
      const room = rooms[roomId];
      if (!room || room.phase !== "lobby") return;
      room.votersStart.add(socket.id);
      const majority = Math.floor(room.players.length / 2) + 1;
      emitVoteUpdate(io, roomId);
      if (room.votersStart.size >= majority) startGame(io, roomId);
    });

    // --- START MEETING ---
    socket.on("startMeeting", ({ roomId }) => {
      const room = rooms[roomId];
      if (!room || room.phase !== "reveal") return;
      room.phase = "voting";
      room.votes = {}; 
      const alive = room.players.filter(p => !p.isDead);
      const speakingOrder = alive.sort(() => Math.random() - 0.5);
      io.to(roomId).emit("meetingStarted", { speakingOrder });
    });

    // --- CAST VOTE ---
    socket.on("castVote", ({ roomId, targetId }) => {
      const room = rooms[roomId];
      if (!room || room.phase !== "voting") return;
      
      const voter = room.players.find(p => p.id === socket.id);
      if (!voter || voter.isDead) return;

      room.votes[socket.id] = targetId; // Guardar voto

      const aliveCount = room.players.filter(p => !p.isDead).length;
      const votesCount = Object.keys(room.votes).length;

      io.to(roomId).emit("voteProgress", { votesCount, totalAlive: aliveCount });

      if (votesCount >= aliveCount) evaluateVotes(io, roomId);
    });

    // --- VOTE RESET ---
    socket.on("voteReset", ({ roomId }) => {
      resetGame(io, roomId);
    });

    // --- DISCONNECT ---
    socket.on("disconnect", () => {
      for (const roomId in rooms) {
        const room = rooms[roomId];
        const index = room.players.findIndex((p) => p.id === socket.id);
        if (index !== -1) {
          room.players.splice(index, 1);
          room.votersStart.delete(socket.id);
          delete room.votes[socket.id];
          io.to(roomId).emit("playersUpdated", room.players);
          emitVoteUpdate(io, roomId);
          if (room.players.length === 0) delete rooms[roomId];
          break;
        }
      }
    });
  });
};

// --- LOGICA DEL JUEGO ---

function evaluateVotes(io, roomId) {
  const room = rooms[roomId];
  const counts = {};
  Object.values(room.votes).forEach(targetId => counts[targetId] = (counts[targetId] || 0) + 1);

  let maxVotes = 0;
  let candidateId = null;
  let isTie = false;

  for (const [id, count] of Object.entries(counts)) {
    if (count > maxVotes) {
      maxVotes = count;
      candidateId = id;
      isTie = false;
    } else if (count === maxVotes) {
      isTie = true;
    }
  }

  // --- ESCENARIO 1: ALGUIEN ES EYECTADO ---
  if (candidateId && !isTie && candidateId !== "SKIP") {
    const victim = room.players.find(p => p.id === candidateId);
    victim.isDead = true;

    if (victim.isImpostor) {
      // 1.1 Ganan Tripulantes
      io.to(roomId).emit("votingResult", { ejectedName: victim.name, winner: 'CREW', gameOver: true });
      setTimeout(() => resetGame(io, roomId), 5000); // Reset automático opcional
    } else {
      // 1.2 Inocente eliminado. ¿Quedan suficientes jugadores?
      const aliveCount = room.players.filter(p => !p.isDead).length;
      
      // NUEVA LÓGICA: Si quedan 2 o menos (y el impostor sigue vivo), gana Impostor
      if (aliveCount <= 2) {
         io.to(roomId).emit("votingResult", { ejectedName: victim.name, winner: 'IMPOSTOR', gameOver: true });
         setTimeout(() => resetGame(io, roomId), 5000);
      } else {
         // El juego sigue
         room.phase = "reveal";
         io.to(roomId).emit("votingResult", { ejectedName: victim.name, winner: null, gameOver: false });
         io.to(roomId).emit("playersUpdated", room.players);
      }
    }
  } else {
    // --- ESCENARIO 2: EMPATE O SKIP ---
    room.phase = "reveal";
    io.to(roomId).emit("votingResult", { ejectedName: null, winner: null, gameOver: false });
  }
}

function startGame(io, roomId) {
  const room = rooms[roomId];
  room.phase = "reveal";
  room.votersStart.clear();
  room.players.forEach(p => { p.isDead = false; p.isImpostor = false; });

  const impostorIndex = Math.floor(Math.random() * room.players.length);
  room.players[impostorIndex].isImpostor = true;
  const impostorId = room.players[impostorIndex].id;

  let wordPool = room.customWords.length > 0 ? room.customWords : DEFAULT_WORDS;
  const word = wordPool[Math.floor(Math.random() * wordPool.length)];

  room.players.forEach((player) => {
    io.to(player.id).emit("gameStart", {
      impostor: player.id === impostorId,
      word: player.id === impostorId ? null : word,
    });
  });
  io.to(roomId).emit("playersUpdated", room.players);
}

function resetGame(io, roomId) {
  const room = rooms[roomId];
  if(!room) return;
  room.phase = "lobby";
  room.votersStart.clear();
  io.to(roomId).emit("gameReset");
  emitVoteUpdate(io, roomId);
}

function emitVoteUpdate(io, roomId) {
    const room = rooms[roomId];
    if (!room) return;
    io.to(roomId).emit("voteUpdate", { startVotes: room.votersStart.size });
}