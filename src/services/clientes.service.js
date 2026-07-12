import prisma from "../config/prisma.js";

/**
 * Obtiene la lista de clientes con paginación, filtros y formato exacto.
 * 
 * @param {Object} params
 * @param {number} params.page
 * @param {number} params.limit
 * @param {string} [params.search]
 * @param {string} [params.distrito]
 * @param {string} [params.estado]
 * @param {string} [params.fecha_pago]
 * @returns {Promise<Object>} Resultado con data paginada y objeto pagination.
 */
async function obtenerClientes({ page = 1, limit = 12, search = "", distrito, estado, fecha_pago } = {}) {
  const where = {};

  if (search && search.trim() !== "") {
    const trimmedSearch = search.trim();
    where.OR = [
      { dni: { contains: trimmedSearch, mode: "insensitive" } },
      { nombres: { contains: trimmedSearch, mode: "insensitive" } },
      { apellido_paterno: { contains: trimmedSearch, mode: "insensitive" } },
      { apellido_materno: { contains: trimmedSearch, mode: "insensitive" } },
    ];
  }

  const skip = (page - 1) * limit;
  const take = limit;

  const [total, clientes] = await Promise.all([
    prisma.cliente.count({ where }),
    prisma.cliente.findMany({
      where,
      skip,
      take,
      orderBy: {
        id_cliente: "asc",
      },
    }),
  ]);

  const data = clientes.map((cliente) => {
    const deuda_total =
      Number(cliente.deuda_castigada ?? 0) +
      Number(cliente.deuda_vigente ?? 0) +
      Number(cliente.otras_deudas ?? 0);

    const apellidos = `${cliente.apellido_paterno ?? ""} ${cliente.apellido_materno ?? ""}`.trim();

    return {
      id: cliente.id_cliente,
      dni: cliente.dni,
      nombres: cliente.nombres,
      apellidos,
      telefono: cliente.telefono,
      direccion: cliente.direccion,
      distrito: cliente.distrito,
      deuda_total,
      dias_retraso: 0,
      estado: cliente.estado,
      fecha_gestion: cliente.ultima_gestion,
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
 * Obtiene un cliente por su id_cliente y lo devuelve con el formato y transformaciones requeridos.
 * 
 * @param {number} id - El ID del cliente a buscar (id_cliente).
 * @returns {Promise<Object|null>} Objeto con la propiedad data conteniendo el cliente transformado, o null si no se encuentra.
 */
async function obtenerClientePorId(id) {
  const cliente = await prisma.cliente.findUnique({
    where: {
      id_cliente: id,
    },
  });

  if (!cliente) {
    return null;
  }

  const deuda_castigada = Number(cliente.deuda_castigada ?? 0);
  const deuda_vigente = Number(cliente.deuda_vigente ?? 0);
  const otras_deudas = Number(cliente.otras_deudas ?? 0);
  const deuda_total = deuda_castigada + deuda_vigente + otras_deudas;

  const apellidos = `${cliente.apellido_paterno ?? ""} ${cliente.apellido_materno ?? ""}`.trim();

  return {
    data: {
      id: cliente.id_cliente,
      dni: cliente.dni,
      nombres: cliente.nombres,
      apellidos,
      apellido_paterno: cliente.apellido_paterno,
      apellido_materno: cliente.apellido_materno,
      telefono: cliente.telefono,
      direccion: cliente.direccion,
      distrito: cliente.distrito,
      deuda_castigada,
      deuda_vigente,
      otras_deudas,
      deuda_total,
      estado: cliente.estado,
      fecha_gestion: cliente.ultima_gestion,
    },
  };
}

export default {
  obtenerClientes,
  obtenerClientePorId,
};
