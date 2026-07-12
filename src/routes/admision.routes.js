import { Router } from "express";

const router = Router();

router.get("/", (req, res) => {
  res.json({
    mensaje: "Módulo Admisión funcionando",
  });
});

export default router;