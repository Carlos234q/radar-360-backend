import { Router } from "express";
import rutasController from "../controllers/rutas.controller.js";

const router = Router();

// Endpoint para crear una planificación de ruta con sus paradas
router.post("/", rutasController.crearRuta);

// Endpoint general para obtener listado de rutas
router.get("/", rutasController.obtenerRutas);

// Endpoint para obtener el detalle de una ruta por ID
router.get("/:id", rutasController.obtenerRutaPorId);

// Endpoint para actualizar el estado y marcas reales de la ruta
router.put("/:id", rutasController.actualizarEstadoRuta);

export default router;
