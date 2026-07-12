import { Router } from "express";
import clientesController from "../controllers/clientes.controller.js";

const router = Router();

router.get("/", clientesController.obtenerClientes);
router.get("/:id", clientesController.obtenerClientePorId);

export default router;