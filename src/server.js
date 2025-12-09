// src/server.js
import app from "./app.js";
import http from "http";
import { Server } from "socket.io";
import { initializeSockets } from "./sockets/index.js";
import path from "path";
import { fileURLToPath } from "url";
import express from "express"; // Necesitamos express aquí para usar static

const server = http.createServer(app);

// Configuración para __dirname en ES Modules (necesario para encontrar la carpeta)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const io = new Server(server, {
  cors: {
    // En producción, como servimos el front desde el mismo origen, esto es menos estricto,
    // pero dejar "*" está bien para evitar dolores de cabeza.
    origin: "*", 
    methods: ["GET", "POST"]
  }
});

initializeSockets(io);

// --- NUEVO: SERVIR EL FRONTEND EN PRODUCCIÓN ---

// 1. Le decimos a Node que busque los archivos estáticos en la carpeta 'dist'
// (Asumiendo que 'dist' está en la raíz de tu proyecto, un nivel arriba de 'src')
const distPath = path.join(__dirname, "../dist");
app.use(express.static(distPath));

// 2. Cualquier ruta que no sea de API, devuelve el index.html de React
// Esto es vital para que las rutas de React funcionen si recargas la página
app.get(/(.*)/, (req, res) => {
  res.sendFile(path.join(distPath, "index.html"));
});

// --- FIN DE LO NUEVO ---

// Usamos process.env.PORT para que Render asigne el puerto que quiera
const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(`Servidor listo en puerto ${PORT}`);
});