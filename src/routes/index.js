import express from "express";
import {
  cargarJugadores,
  cargarPalabras,
  random,
  elegir
} from "../controllers/impostor.controller.js";

const router = express.Router();

router.get("/", (req, res) => {
  res.json({ hola: "<h1>Hola mundo</h1>" });
});

// Leer jugadores.txt y almacenarlos
router.get("/jugadores", cargarJugadores);

// Leer palabras.txt y almacenarlas
router.get("/palabras", cargarPalabras);

// Palabra random
router.get("/random", random);

// Jugador random
router.get("/elegir", elegir);

export default router;
