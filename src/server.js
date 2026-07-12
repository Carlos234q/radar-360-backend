import express from "express";
import cors from "cors";
import "dotenv/config";

import clientesRoutes from "./routes/clientes.routes.js";
import admisionRoutes from "./routes/admision.routes.js";

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.json({
    mensaje: "Radar 360 Backend funcionando correctamente",
    modulos: ["Clientes", "Admision"],
  });
});

app.use("/api/clientes", clientesRoutes);
app.use("/api/admision", admisionRoutes);

const PORT = process.env.PORT || 4000;

app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});