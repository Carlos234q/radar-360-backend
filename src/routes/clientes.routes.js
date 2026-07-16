import { Router } from "express";
import clientesController from "../controllers/clientes.controller.js";
import upload from "../middlewares/upload.middleware.js";

const router = Router();

router.get("/", clientesController.obtenerClientes);
router.get("/:id", clientesController.obtenerClientePorId);
router.post("/importar", upload.single("file"), clientesController.importarClientes);

export default router;