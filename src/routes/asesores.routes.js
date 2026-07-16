import { Router } from "express";
import asesoresController from "../controllers/asesores.controller.js";
import asignacionesController from "../controllers/asignaciones.controller.js";
import rutasController from "../controllers/rutas.controller.js";

const router = Router();

// Endpoint para obtener el listado de asesores
router.get("/", asesoresController.obtenerAsesores);

// Endpoint para obtener la cartera activa de clientes de un asesor específico
router.get("/:id/clientes", asignacionesController.obtenerClientesDeAsesor);

// Endpoint para obtener las rutas planificadas de un asesor específico
router.get("/:id/rutas", rutasController.obtenerRutas);

// Endpoint para obtener un asesor por su ID
router.get("/:id", asesoresController.obtenerAsesorPorId);

// Endpoint para registrar un nuevo asesor
router.post("/", asesoresController.crearAsesor);

// Endpoint para actualizar los datos de un asesor
router.put("/:id", asesoresController.actualizarAsesor);

// Endpoint para actualizar únicamente el estado de un asesor
router.patch("/:id/estado", asesoresController.actualizarEstado);

export default router;
