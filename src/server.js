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

app.use(cors({
  origin: function (origin, callback) {
    // Allow requests without Origin header (e.g., curl, postman)
    if (!origin || origin === 'null') {
      return callback(null, true);
    }
    // Allow localhost, 127.0.0.1, any 192.168.* IP, and any *.devtunnels.ms domain
    if (
      origin.includes('localhost') ||
      origin.includes('127.0.0.1') ||
      origin.includes('192.168.') ||
      origin.endsWith('.devtunnels.ms')
    ) {
      return callback(null, true);
    }
    console.warn(`[CORS Blocked] Origen rechazado: ${origin}`);
    return callback(new Error('CORS Error: Origen no permitido por la política estricta de seguridad.'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'Origin', 'X-Requested-With', 'x-sede-id']
}));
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