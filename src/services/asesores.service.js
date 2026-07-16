import prisma from "../config/prisma.js";

/**
 * Mapea un registro de asesor de base de datos al formato requerido por la API.
 * 
 * @param {Object} asesor - Registro de asesor de Prisma.
 * @returns {Object|null} Asesor mapeado o null.
 */
function mapearAsesor(asesor) {
  if (!asesor) return null;
  
  const apellidos = `${asesor.apellido_paterno ?? ""} ${asesor.apellido_materno ?? ""}`.trim();
  
  return {
    id: asesor.id_asesor,
    dni: asesor.dni,
    nombres: asesor.nombres,
    apellidos,
    apellido_paterno: asesor.apellido_paterno,
    apellido_materno: asesor.apellido_materno,
    telefono: asesor.telefono,
    correo: asesor.correo,
    estado: asesor.estado,
  };
}

/**
 * Obtiene la lista de asesores con paginación, filtros y formato exacto.
 * 
 * @param {Object} params
 * @param {number} params.page
 * @param {number} params.limit
 * @param {string} [params.search]
 * @param {string} [params.estado]
 * @returns {Promise<Object>} Resultado con data paginada y objeto pagination.
 */
async function obtenerAsesores({ page = 1, limit = 12, search = "", estado } = {}) {
  const where = {};

  if (search && search.trim() !== "") {
    const trimmedSearch = search.trim();
    where.OR = [
      { dni: { contains: trimmedSearch, mode: "insensitive" } },
      { nombres: { contains: trimmedSearch, mode: "insensitive" } },
      { apellido_paterno: { contains: trimmedSearch, mode: "insensitive" } },
      { apellido_materno: { contains: trimmedSearch, mode: "insensitive" } },
      { telefono: { contains: trimmedSearch, mode: "insensitive" } },
    ];
  }

  // Normalizar el estado antes de pasarlo a Prisma
  if (estado && estado.trim() !== "") {
    where.estado = estado.trim().toUpperCase();
  }

  const skip = (page - 1) * limit;
  const take = limit;

  const [total, asesores] = await Promise.all([
    prisma.asesor.count({ where }),
    prisma.asesor.findMany({
      where,
      skip,
      take,
      orderBy: [
        { apellido_paterno: "asc" },
        { apellido_materno: "asc" },
        { nombres: "asc" },
      ],
    }),
  ]);

  const data = asesores.map(mapearAsesor);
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
 * Obtiene un asesor por su id_asesor.
 * 
 * @param {number} id - El ID del asesor a buscar.
 * @returns {Promise<Object|null>} Objeto con la propiedad data conteniendo el asesor transformado, o null si no se encuentra.
 */
async function obtenerAsesorPorId(id) {
  const asesor = await prisma.asesor.findUnique({
    where: {
      id_asesor: id,
    },
  });

  if (!asesor) {
    return null;
  }

  return {
    data: mapearAsesor(asesor),
  };
}

/**
 * Obtiene un asesor por su DNI.
 * 
 * @param {string} dni - El DNI del asesor a buscar.
 * @returns {Promise<Object|null>} Registro del asesor o null.
 */
async function obtenerAsesorPorDni(dni) {
  // Confirmado: el campo "dni" mantiene la restricción @unique en schema.prisma, por lo que findUnique es idóneo.
  return prisma.asesor.findUnique({
    where: {
      dni,
    },
  });
}

/**
 * Crea un nuevo asesor.
 * 
 * @param {Object} datos
 * @param {string} datos.dni
 * @param {string} datos.nombres
 * @param {string} datos.apellido_paterno
 * @param {string} datos.apellido_materno
 * @param {string} [datos.telefono]
 * @param {string} [datos.correo]
 * @returns {Promise<Object>} Asesor creado.
 */
async function crearAsesor(datos) {
  const asesor = await prisma.asesor.create({
    data: {
      dni: datos.dni,
      nombres: datos.nombres,
      apellido_paterno: datos.apellido_paterno,
      apellido_materno: datos.apellido_materno,
      telefono: datos.telefono || null,
      correo: datos.correo || null,
      estado: "ACTIVO",
    },
  });

  return {
    data: mapearAsesor(asesor),
  };
}

/**
 * Actualiza parcialmente los datos de un asesor.
 * 
 * @param {number} id - El ID del asesor.
 * @param {Object} datos - Campos a actualizar.
 * @returns {Promise<Object>} Asesor actualizado.
 */
async function actualizarAsesor(id, datos) {
  const updateData = {};
  if (datos.dni !== undefined) updateData.dni = datos.dni;
  if (datos.nombres !== undefined) updateData.nombres = datos.nombres;
  if (datos.apellido_paterno !== undefined) updateData.apellido_paterno = datos.apellido_paterno;
  if (datos.apellido_materno !== undefined) updateData.apellido_materno = datos.apellido_materno;
  if (datos.telefono !== undefined) updateData.telefono = datos.telefono;
  if (datos.correo !== undefined) updateData.correo = datos.correo;
  if (datos.estado !== undefined) updateData.estado = datos.estado;

  const asesor = await prisma.asesor.update({
    where: {
      id_asesor: id,
    },
    data: updateData,
  });

  return {
    data: mapearAsesor(asesor),
  };
}

/**
 * Actualiza el estado de un asesor.
 * 
 * @param {number} id - El ID del asesor.
 * @param {string} estado - Nuevo estado ("ACTIVO" o "INACTIVO").
 * @returns {Promise<Object>} Asesor actualizado.
 */
async function actualizarEstado(id, estado) {
  const asesor = await prisma.asesor.update({
    where: {
      id_asesor: id,
    },
    data: {
      estado,
    },
  });

  return {
    data: mapearAsesor(asesor),
  };
}

export default {
  obtenerAsesores,
  obtenerAsesorPorId,
  obtenerAsesorPorDni,
  crearAsesor,
  actualizarAsesor,
  actualizarEstado,
};
