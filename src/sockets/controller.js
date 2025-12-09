// src/sockets/controller.js
import { getPalabras } from "../controllers/impostor.controller.js";

const rooms = {};

export const socketController = (io, socket) => {
  const socketId = socket.id;

  // --- UNIRSE A SALA ---
  const joinRoom = ({ roomId, name }) => {
    // Log para depurar
    console.log(`➡️ Intento de unión: Sala ${roomId}, Jugador ${name}`);

    socket.join(roomId);

    if (!rooms[roomId]) {
      rooms[roomId] = {
        host: socketId,
        players: [],
        started: false,
      };
      console.log(`🏠 Sala ${roomId} creada.`);
    }

    // Evitar duplicados visuales en la lista
    const yaExiste = rooms[roomId].players.find(p => p.id === socketId);
    if (!yaExiste) {
       rooms[roomId].players.push({ id: socketId, name });
    }

    // Log para confirmar cantidad
    console.log(`✅ Jugadores en sala ${roomId}:`, rooms[roomId].players.length);

    io.to(roomId).emit("playersUpdated", rooms[roomId].players);
  };

  // --- INICIAR JUEGO ---
  const startGame = ({ roomId }) => {
    const room = rooms[roomId];
    if (!room) return;
    
    // Validación básica de jugadores
    if (room.players.length < 3) {
         io.to(roomId).emit("error", { message: "Se necesitan mínimo 3 jugadores" });
         return;
    }

    const listaPalabras = getPalabras();

    if (listaPalabras.length === 0) {
        io.to(roomId).emit("error", { message: "Error: No hay palabras cargadas." });
        return;
    }

    const palabraSecreta = listaPalabras[Math.floor(Math.random() * listaPalabras.length)];
    const impostorIndex = Math.floor(Math.random() * room.players.length);
    const impostorId = room.players[impostorIndex].id;

    room.players.forEach((player) => {
      if (player.id === impostorId) {
        io.to(player.id).emit("gameStart", { impostor: true });
      } else {
        io.to(player.id).emit("gameStart", { impostor: false, word: palabraSecreta });
      }
    });

    room.started = true;
    console.log(`Juego iniciado en ${roomId}. Palabra: "${palabraSecreta}"`);
  };

  // --- DESCONEXIÓN ---
  const handleDisconnect = () => {
    for (const roomId in rooms) {
      const room = rooms[roomId];
      room.players = room.players.filter((p) => p.id !== socketId);
      
      io.to(roomId).emit("playersUpdated", room.players);

      if (room.players.length === 0) {
          delete rooms[roomId];
      } else if (room.host === socketId && room.players.length > 0) {
          room.host = room.players[0].id;
      }
    }
  };

  return {
    joinRoom,
    startGame,
    handleDisconnect
  };
};