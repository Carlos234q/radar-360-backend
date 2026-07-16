import rutasService from "../services/rutas.service.js";

/**
 * Controlador para crear una nueva planificación de ruta de visitas.
 * 
 * @param {import("express").Request} req 
 * @param {import("express").Response} res 
 */
async function crearRuta(req, res) {
  try {
    // Trabajar sobre una copia del body para no mutar el objeto recibido
    const datos = { ...req.body };
    const { id_asesor, fecha_programada, clientes } = datos;

    // 1. Validar id_asesor
    const parsedIdAsesor = Number(id_asesor);
    if (id_asesor === undefined || isNaN(parsedIdAsesor) || !Number.isInteger(parsedIdAsesor) || parsedIdAsesor <= 0) {
      return res.status(400).json({
        mensaje: "El id_asesor es obligatorio y debe ser un número entero positivo",
      });
    }

    // 2. Validar fecha_programada
    if (!fecha_programada || isNaN(Date.parse(fecha_programada))) {
      return res.status(400).json({
        mensaje: "La fecha_programada es obligatoria y debe ser una fecha válida (YYYY-MM-DD)",
      });
    }

    // 3. Validar clientes (paradas)
    if (!clientes || !Array.isArray(clientes) || clientes.length === 0) {
      return res.status(400).json({
        mensaje: "El campo clientes es obligatorio, debe ser un arreglo y contener al menos una parada",
      });
    }

    // Validar formato de cada parada
    const paradasValidas = clientes.every((c) => {
      const idClienteValido = c.id_cliente !== undefined && !isNaN(Number(c.id_cliente)) && Number.isInteger(Number(c.id_cliente)) && Number(c.id_cliente) > 0;
      const secuenciaValida = c.secuencia !== undefined && !isNaN(Number(c.secuencia)) && Number.isInteger(Number(c.secuencia)) && Number(c.secuencia) >= 0;
      return idClienteValido && secuenciaValida;
    });

    if (!paradasValidas) {
      return res.status(400).json({
        mensaje: "Cada parada en la lista de clientes debe contener un id_cliente (entero positivo) y una secuencia (entero mayor o igual a 0)",
      });
    }

    // Validar duplicados de clientes en el controlador
    const clientIds = clientes.map((c) => Number(c.id_cliente));
    const uniqueClientIds = new Set(clientIds);
    if (uniqueClientIds.size !== clientIds.length) {
      return res.status(400).json({
        mensaje: "No se permiten clientes duplicados en la misma ruta",
      });
    }

    // Validar duplicados de secuencias en el controlador
    const secuencias = clientes.map((c) => Number(c.secuencia));
    const uniqueSecuencias = new Set(secuencias);
    if (uniqueSecuencias.size !== secuencias.length) {
      return res.status(400).json({
        mensaje: "No se permiten secuencias o posiciones duplicadas en la misma ruta",
      });
    }

    // 4. Llamar al servicio
    const resultado = await rutasService.crearRuta({
      id_asesor: parsedIdAsesor,
      fecha_programada,
      clientes: clientes.map((c) => ({
        id_cliente: Number(c.id_cliente),
        secuencia: Number(c.secuencia),
      })),
    });

    // 5. Responder (HTTP 201)
    return res.status(201).json(resultado);
  } catch (error) {
    console.error("Error en crearRuta:", error);

    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      mensaje: error.statusCode ? error.message : "Error al crear la planificación de ruta",
      ...(error.statusCode ? {} : { error: error.message }),
    });
  }
}

/**
 * Controlador para obtener la lista de rutas con filtros y paginación.
 * 
 * @param {import("express").Request} req 
 * @param {import("express").Response} res 
 */
async function obtenerRutas(req, res) {
  try {
    const { id_asesor, fecha_inicio, fecha_fin, estado, page, limit } = req.query;
    const { id } = req.params;

    // 1. Validar id_asesor si está presente en query o si viene en los path params
    let parsedIdAsesor = undefined;
    const targetIdAsesor = id !== undefined ? id : id_asesor;

    if (targetIdAsesor !== undefined && String(targetIdAsesor).trim() !== "") {
      parsedIdAsesor = Number(targetIdAsesor);
      if (isNaN(parsedIdAsesor) || !Number.isInteger(parsedIdAsesor) || parsedIdAsesor <= 0) {
        return res.status(400).json({
          mensaje: "El id_asesor proporcionado no es válido",
        });
      }
    }

    // 2. Validar fechas si están presentes
    if (fecha_inicio && isNaN(Date.parse(fecha_inicio))) {
      return res.status(400).json({
        mensaje: "La fecha_inicio proporcionada no es una fecha válida",
      });
    }
    if (fecha_fin && isNaN(Date.parse(fecha_fin))) {
      return res.status(400).json({
        mensaje: "La fecha_fin proporcionada no es una fecha válida",
      });
    }

    // 3. Normalizar estado
    let estadoNorm = undefined;
    if (estado && String(estado).trim() !== "") {
      estadoNorm = String(estado).trim().toUpperCase();
    }

    // 4. Validar y normalizar parámetros de paginación
    let parsedPage = parseInt(page, 10);
    if (isNaN(parsedPage) || parsedPage < 1) {
      parsedPage = 1;
    }

    let parsedLimit = parseInt(limit, 10);
    if (isNaN(parsedLimit) || parsedLimit < 1) {
      parsedLimit = 12;
    } else if (parsedLimit > 100) {
      parsedLimit = 100;
    }

    // 5. Llamar al servicio
    const resultado = await rutasService.obtenerRutas({
      id_asesor: parsedIdAsesor,
      fecha_inicio,
      fecha_fin,
      estado: estadoNorm,
      page: parsedPage,
      limit: parsedLimit,
    });

    // 6. Responder
    return res.status(200).json(resultado);
  } catch (error) {
    console.error("Error en obtenerRutas:", error);

    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      mensaje: error.statusCode ? error.message : "Error al obtener la lista de rutas",
      ...(error.statusCode ? {} : { error: error.message }),
    });
  }
}

/**
 * Controlador para obtener el detalle de una ruta específica por su ID.
 * 
 * @param {import("express").Request} req 
 * @param {import("express").Response} res 
 */
async function obtenerRutaPorId(req, res) {
  try {
    const { id } = req.params;

    // 1. Validar ID en parámetro
    const parsedIdRuta = Number(id);
    if (isNaN(parsedIdRuta) || !Number.isInteger(parsedIdRuta) || parsedIdRuta <= 0) {
      return res.status(400).json({
        mensaje: "El id de la ruta no es válido",
      });
    }

    // 2. Llamar al servicio
    const resultado = await rutasService.obtenerRutaPorId(parsedIdRuta);

    // 3. Si no existe, responder 404
    if (!resultado) {
      return res.status(404).json({
        mensaje: "Ruta no encontrada",
      });
    }

    // 4. Responder
    return res.status(200).json(resultado);
  } catch (error) {
    console.error("Error en obtenerRutaPorId:", error);

    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      mensaje: error.statusCode ? error.message : "Error al obtener el detalle de la ruta",
      ...(error.statusCode ? {} : { error: error.message }),
    });
  }
}

/**
 * Controlador para actualizar únicamente el estado y las fechas de ejecución real de una ruta.
 * 
 * @param {import("express").Request} req 
 * @param {import("express").Response} res 
 */
async function actualizarEstadoRuta(req, res) {
  try {
    const { id } = req.params;

    // Trabajar sobre una copia del body para no mutar el objeto recibido
    const datos = { ...req.body };
    const { estado, fecha_inicio_real, fecha_fin_real } = datos;

    // 1. Validar ID en parámetro
    const parsedIdRuta = Number(id);
    if (isNaN(parsedIdRuta) || !Number.isInteger(parsedIdRuta) || parsedIdRuta <= 0) {
      return res.status(400).json({
        mensaje: "El id de la ruta no es válido",
      });
    }

    // 2. Validar que el estado sea obligatorio y pertenezca a la lista de estados válidos
    if (!estado || String(estado).trim() === "") {
      return res.status(400).json({
        mensaje: "El campo estado es requerido",
      });
    }

    const estadoNorm = String(estado).trim().toUpperCase();
    const estadosValidos = ["PROGRAMADA", "EN_PROCESO", "FINALIZADA", "CANCELADA"];
    if (!estadosValidos.includes(estadoNorm)) {
      return res.status(400).json({
        mensaje: `El estado proporcionado no es válido (Debe ser: ${estadosValidos.join(", ")})`,
      });
    }

    // 3. Validar fechas de ejecución real si están presentes en la petición
    if (fecha_inicio_real && isNaN(Date.parse(fecha_inicio_real))) {
      return res.status(400).json({
        mensaje: "La fecha_inicio_real no es una fecha válida",
      });
    }
    if (fecha_fin_real && isNaN(Date.parse(fecha_fin_real))) {
      return res.status(400).json({
        mensaje: "La fecha_fin_real no es una fecha válida",
      });
    }

    // 4. Llamar al servicio
    const resultado = await rutasService.actualizarEstadoRuta(parsedIdRuta, {
      estado: estadoNorm,
      fecha_inicio_real,
      fecha_fin_real,
    });

    // 5. Responder
    return res.status(200).json(resultado);
  } catch (error) {
    console.error("Error en actualizarEstadoRuta:", error);

    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      mensaje: error.statusCode ? error.message : "Error al actualizar el estado de la ruta",
      ...(error.statusCode ? {} : { error: error.message }),
    });
  }
}

export default {
  crearRuta,
  obtenerRutas,
  obtenerRutaPorId,
  actualizarEstadoRuta,
};
