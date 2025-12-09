// src/app.js
import express from "express";
import routes from "./routes/index.js";

const app = express();

app.use(express.json());        
app.use("/impostor", routes);   // rutas normales

export default app