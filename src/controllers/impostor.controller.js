import fs from 'fs';

// Variables globales
let palabrasGlobal = [];
let jugadoresGlobal = [];

// =======================
//   Cargar Jugadores
// =======================
export const cargarJugadores = (req, res) => {
  try {
    const contenido = fs.readFileSync('./jugadores.txt', 'utf8');

    jugadoresGlobal = contenido
      .split('\n')
      .map(j => j.trim())
      .filter(j => j.length > 0);

    res.json({
      message: 'Jugadores cargados correctamente',
      cantidad: jugadoresGlobal.length,
      jugadores: jugadoresGlobal
    });

  } catch (error) {
    res.status(500).json({ error: 'Error al leer jugadores.txt' });
  }
};

// Getter para obtener lista desde otras rutas
export const getJugadores = () => jugadoresGlobal;




// Función auxiliar privada para leer el archivo si hace falta
const leerArchivoLocal = () => {
    try {
        const contenido = fs.readFileSync('./palabras.txt', 'utf8');
        return contenido.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    } catch (e) {
        console.error("Error leyendo palabras.txt", e);
        return [];
    }
};

// Cargar Palabras (Ruta HTTP - opcional si usas la lógica automática abajo)
export const cargarPalabras = (req, res) => {
  palabrasGlobal = leerArchivoLocal();
  res.json({
    message: 'Palabras cargadas correctamente',
    cantidad: palabrasGlobal.length,
    palabras: palabrasGlobal
  });
};

// --- ESTA ES LA FUNCIÓN QUE USARÁ EL SOCKET ---
export const getPalabras = () => {
    // Si la lista está vacía en memoria, la cargamos al instante
    if (palabrasGlobal.length === 0) {
        palabrasGlobal = leerArchivoLocal();
        console.log("Palabras cargadas automáticamente desde el archivo.");
    }
    return palabrasGlobal;
};


// =======================
//   RANDOM palabra
// =======================
export const random = (req, res) => {
  const palabras = getPalabras();

  if (palabras.length === 0) {
    return res.status(400).json({ error: 'No hay palabras cargadas' });
  }

  const palabra = palabras[Math.floor(Math.random() * palabras.length)];

  res.json({ palabra });
};


// =======================
//   RANDOM jugador
// =======================
export const elegir = (req, res) => {
  const jugadores = getJugadores();

  if (jugadores.length === 0) {
    return res.status(400).json({ error: 'No hay jugadores cargados' });
  }

  const jugador = jugadores[Math.floor(Math.random() * jugadores.length)];

  res.json({ jugador });
};
