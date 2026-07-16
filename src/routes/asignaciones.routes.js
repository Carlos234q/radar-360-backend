import { Router } from "express";
import asignacionesController from "../controllers/asignaciones.controller.js";

const router = Router();

// Endpoint principal para registrar/reasignar cartera
router.post("/", asignacionesController.crearAsignaciones);

// Endpoint general para listar todas las asignaciones
router.get("/", asignacionesController.obtenerAsignaciones);

export default router;
