import express from "express";
import cors from "cors";
import "dotenv/config";

import clientesRoutes from "./routes/clientes.routes.js";
import admisionRoutes from "./routes/admision.routes.js";
import asesoresRoutes from "./routes/asesores.routes.js";
import asignacionesRoutes from "./routes/asignaciones.routes.js";
import asignacionesController from "./controllers/asignaciones.controller.js";
import rutasRoutes from "./routes/rutas.routes.js";

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.json({
    mensaje: "Radar 360 Backend funcionando correctamente",
    modulos: ["Clientes", "Admision", "Asesores", "Asignaciones", "Rutas"],
  });
});

app.use("/api/clientes", clientesRoutes);
app.use("/api/clientes/:id/historial-asignaciones", asignacionesController.obtenerHistorialAsignacionesDeCliente);
app.use("/api/admision", admisionRoutes);
app.use("/api/asesores", asesoresRoutes);
app.use("/api/asignaciones", asignacionesRoutes);
app.use("/api/rutas", rutasRoutes);

const PORT = process.env.PORT || 4000;

app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});