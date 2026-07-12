import { Router } from "express";
import admisionController from "../controllers/admision.controller.js";

const router = Router();

router.get("/", admisionController.obtenerAdmisiones);

export default router;