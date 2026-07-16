import prisma from "../config/prisma.js";

/**
 * @param {Object} params
 * @param {number} params.id_asesor - ID del asesor asignado.
 * @param {string} params.fecha_programada - Fecha en formato ISO string (YYYY-MM-DD).
 * @param {Array<{id_cliente: number, secuencia: number}>} params.clientes - Paradas programadas de clientes.
 * @returns {Promise<Object>} Cabecera de la ruta creada con posible advertencia.
 */
async function crearRuta({ id_asesor, fecha_programada, clientes } = {}) {
  // 1. Validar existencia y estado activo del Asesor (solo al crear)
  const asesor = await prisma.asesor.findUnique({
    where: { id_asesor },
  });

  if (!asesor) {
    const error = new Error("El asesor no existe");
    error.statusCode = 404;
    throw error;
  }

  if (asesor.estado !== "ACTIVO") {
    const error = new Error("No se puede crear una ruta para un asesor inactivo");
    error.statusCode = 400;
    throw error;
  }

  // 2. Validar que no existan clientes ni secuencias duplicadas en el payload
  const clientIds = clientes.map((c) => c.id_cliente);
  const uniqueClientIds = new Set(clientIds);
  if (uniqueClientIds.size !== clientIds.length) {
    const error = new Error("No se permiten clientes duplicados en la misma ruta");
    error.statusCode = 400;
    throw error;
  }

  const secuencias = clientes.map((c) => c.secuencia);
  const uniqueSecuencias = new Set(secuencias);
  if (uniqueSecuencias.size !== secuencias.length) {
    const error = new Error("No se permiten secuencias o posiciones duplicadas en la misma ruta");
    error.statusCode = 400;
    throw error;
  }

  // 3. Validar que todos los clientes pertenezcan a la cartera ACTIVA del asesor
  const totalAsignadosActivos = await prisma.asignacionCliente.count({
    where: {
      id_asesor,
      id_cliente: { in: clientIds },
      estado: "ACTIVA",
    },
  });

  if (totalAsignadosActivos !== clientIds.length) {
    const error = new Error("Uno o más clientes no pertenecen a la cartera activa de este asesor");
    error.statusCode = 400;
    throw error;
  }

  // 4. Buscar duplicados por fecha para emitir advertencia (sin bloquear)
  const targetDate = new Date(fecha_programada);
  const startOfDay = new Date(Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth(), targetDate.getUTCDate(), 0, 0, 0, 0));
  const endOfDay = new Date(Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth(), targetDate.getUTCDate(), 23, 59, 59, 999));

  const rutaPrevia = await prisma.ruta.findFirst({
    where: {
      id_asesor,
      fecha_programada: {
        gte: startOfDay,
        lte: endOfDay,
      },
      estado: { in: ["PROGRAMADA", "EN_PROCESO"] },
    },
  });

  const advertenciaObj = {
    existe: !!rutaPrevia,
    mensaje: rutaPrevia ? "Existe otra ruta activa programada o en proceso para este asesor y fecha" : null,
  };

  // 5. Inserción atómica en transacción Prisma
  const rutaGuardada = await prisma.$transaction(async (tx) => {
    // Crear cabecera
    const nuevaRuta = await tx.ruta.create({
      data: {
        id_asesor,
        fecha_programada: new Date(fecha_programada),
        estado: "PROGRAMADA",
      },
    });

    // Crear paradas en RutaCliente (prioridad no es enviada y usará su valor por defecto 'MEDIA')
    await tx.rutaCliente.createMany({
      data: clientes.map((c) => ({
        id_ruta: nuevaRuta.id_ruta,
        id_cliente: c.id_cliente,
        secuencia: c.secuencia ?? 0,
        estado_visita: "PENDIENTE",
      })),
    });

    return nuevaRuta;
  });

  return {
    mensaje: "Ruta creada con éxito",
    advertencia: advertenciaObj,
    data: {
      id: rutaGuardada.id_ruta,
      id_asesor: rutaGuardada.id_asesor,
      fecha_programada: rutaGuardada.fecha_programada,
      estado: rutaGuardada.estado,
      total_paradas: clientIds.length,
    },
  };
}

/**
 * Obtiene la lista de rutas registradas con paginación y filtros.
 * 
 * @param {Object} params
 * @param {number} [params.id_asesor] - Filtrar por asesor.
 * @param {string} [params.fecha_inicio] - Rango fecha inicio (ISO).
 * @param {string} [params.fecha_fin] - Rango fecha fin (ISO).
 * @param {string} [params.estado] - Estado de la ruta.
 * @param {number} params.page
 * @param {number} params.limit
 * @returns {Promise<Object>} Rutas paginadas.
 */
async function obtenerRutas({ id_asesor, fecha_inicio, fecha_fin, estado, page = 1, limit = 12 } = {}) {
  const where = {};

  if (id_asesor) {
    where.id_asesor = Number(id_asesor);
  }

  if (estado && estado.trim() !== "") {
    where.estado = estado.trim().toUpperCase();
  }

  if (fecha_inicio || fecha_fin) {
    where.fecha_programada = {};
    if (fecha_inicio) {
      where.fecha_programada.gte = new Date(fecha_inicio);
    }
    if (fecha_fin) {
      where.fecha_programada.lte = new Date(fecha_fin);
    }
  }

  const skip = (page - 1) * limit;
  const take = limit;

  const [total, rutas] = await Promise.all([
    prisma.ruta.count({ where }),
    prisma.ruta.findMany({
      where,
      skip,
      take,
      include: {
        asesor: true,
        _count: {
          select: { rutas_clientes: true },
        },
      },
      orderBy: {
        fecha_programada: "desc",
      },
    }),
  ]);

  const data = rutas.map((r) => {
    const apellidosAsesor = `${r.asesor.apellido_paterno ?? ""} ${r.asesor.apellido_materno ?? ""}`.trim();
    return {
      id: r.id_ruta,
      id_asesor: r.id_asesor,
      asesor: {
        dni: r.asesor.dni,
        nombres: r.asesor.nombres,
        apellidos: apellidosAsesor,
      },
      fecha_programada: r.fecha_programada,
      fecha_inicio_real: r.fecha_inicio_real,
      fecha_fin_real: r.fecha_fin_real,
      estado: r.estado,
      total_paradas: r._count.rutas_clientes,
    };
  });

  const totalPages = Math.ceil(total / limit);

  return {
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  };
}

/**
 * Obtiene el detalle de una ruta específica incluyendo sus paradas de RutaCliente mapeadas al formato de Cliente.
 * 
 * @param {number} id_ruta - ID de la ruta a buscar.
 * @returns {Promise<Object|null>} Detalle completo de la ruta o null si no existe.
 */
async function obtenerRutaPorId(id_ruta) {
  const ruta = await prisma.ruta.findUnique({
    where: { id_ruta },
    include: {
      asesor: true,
      rutas_clientes: {
        include: {
          cliente: true,
        },
        orderBy: {
          secuencia: "asc",
        },
      },
    },
  });

  if (!ruta) {
    return null;
  }

  const apellidosAsesor = `${ruta.asesor.apellido_paterno ?? ""} ${ruta.asesor.apellido_materno ?? ""}`.trim();

  const clientesMapeados = ruta.rutas_clientes.map((rc) => {
    const deuda_total =
      Number(rc.cliente.deuda_castigada ?? 0) +
      Number(rc.cliente.deuda_vigente ?? 0) +
      Number(rc.cliente.otras_deudas ?? 0);
    const apellidosCliente = `${rc.cliente.apellido_paterno ?? ""} ${rc.cliente.apellido_materno ?? ""}`.trim();

    return {
      id_ruta_cliente: rc.id_ruta_cliente,
      id_cliente: rc.id_cliente,
      secuencia: rc.secuencia,
      estado_visita: rc.estado_visita,
      cliente: {
        id: rc.cliente.id_cliente,
        dni: rc.cliente.dni,
        nombres: rc.cliente.nombres,
        apellidos: apellidosCliente,
        telefono: rc.cliente.telefono,
        direccion: rc.cliente.direccion,
        distrito: rc.cliente.distrito,
        deuda_total,
        estado: rc.cliente.estado,
        fecha_gestion: rc.cliente.ultima_gestion,
      },
    };
  });

  return {
    data: {
      id: ruta.id_ruta,
      id_asesor: ruta.id_asesor,
      asesor: {
        dni: ruta.asesor.dni,
        nombres: ruta.asesor.nombres,
        apellidos: apellidosAsesor,
      },
      fecha_programada: ruta.fecha_programada,
      fecha_inicio_real: ruta.fecha_inicio_real,
      fecha_fin_real: ruta.fecha_fin_real,
      estado: ruta.estado,
      clientes: clientesMapeados,
    },
  };
}

/**
 * Actualiza el estado de una ruta y registra marcas temporales de ejecución real.
 * 
 * @param {number} id_ruta - ID de la ruta.
 * @param {Object} datos
 * @param {string} datos.estado - Nuevo estado de la ruta (PROGRAMADA, EN_PROCESO, FINALIZADA, CANCELADA).
 * @param {string} [datos.fecha_inicio_real] - Fecha real de inicio (opcional, defaults a now()).
 * @param {string} [datos.fecha_fin_real] - Fecha real de fin (opcional, defaults a now()).
 * @returns {Promise<Object>} Datos actualizados de la ruta.
 */
async function actualizarEstadoRuta(id_ruta, { estado, fecha_inicio_real, fecha_fin_real } = {}) {
  const rutaExistente = await prisma.ruta.findUnique({
    where: { id_ruta },
  });

  if (!rutaExistente) {
    const error = new Error("La ruta no existe");
    error.statusCode = 404;
    throw error;
  }

  const updateData = { estado };

  if (estado === "EN_PROCESO") {
    updateData.fecha_inicio_real = fecha_inicio_real ? new Date(fecha_inicio_real) : new Date();
  } else if (estado === "FINALIZADA" || estado === "CANCELADA") {
    updateData.fecha_fin_real = fecha_fin_real ? new Date(fecha_fin_real) : new Date();
    // Si se pasa directamente a FINALIZADA sin marcar inicio previo, se inicializa la fecha de inicio también
    if (rutaExistente.fecha_inicio_real === null && estado === "FINALIZADA") {
      updateData.fecha_inicio_real = new Date();
    }
  }

  const rutaActualizada = await prisma.ruta.update({
    where: { id_ruta },
    data: updateData,
  });

  return {
    mensaje: "Estado de ruta actualizado con éxito",
    data: {
      id: rutaActualizada.id_ruta,
      estado: rutaActualizada.estado,
      fecha_inicio_real: rutaActualizada.fecha_inicio_real,
      fecha_fin_real: rutaActualizada.fecha_fin_real,
    },
  };
}

export default {
  crearRuta,
  obtenerRutas,
  obtenerRutaPorId,
  actualizarEstadoRuta,
};
