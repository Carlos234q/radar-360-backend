import clientesService from "../services/clientes.service.js";

/**
 * Controlador para obtener el listado de clientes.
 * 
 * @param {import("express").Request} req 
 * @param {import("express").Response} res 
 */
async function obtenerClientes(req, res) {
  try {
    const clientes = await clientesService.obtenerClientes();

    return res.status(200).json({
      ok: true,
      total: clientes.length,
      clientes,
    });
  } catch (error) {
    console.error("Error en obtenerClientes:", error);

    return res.status(500).json({
      ok: false,
      mensaje: "Error al obtener los clientes",
    });
  }
}

export default {
  obtenerClientes,
};
