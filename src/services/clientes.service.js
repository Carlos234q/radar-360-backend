import prisma from "../config/prisma.js";
import xlsx from "xlsx";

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
      latitud: cliente.latitud !== null && cliente.latitud !== undefined ? Number(cliente.latitud) : null,
      longitud: cliente.longitud !== null && cliente.longitud !== undefined ? Number(cliente.longitud) : null,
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
      latitud: cliente.latitud !== null && cliente.latitud !== undefined ? Number(cliente.latitud) : null,
      longitud: cliente.longitud !== null && cliente.longitud !== undefined ? Number(cliente.longitud) : null,
    },
  };
}

/**
 * Procesa la importación del archivo Excel en la base de datos de manera básica para esta etapa estructural.
 * Lee las columnas necesarias del archivo y persiste la información en la tabla clientes.
 *
 * @param {Buffer} fileBuffer - El buffer binario del archivo Excel.
 * @returns {Promise<Object>} Resumen del procesamiento con totales.
 */
async function importarClientes(fileBuffer) {
  const workbook = xlsx.read(fileBuffer, { type: "buffer", cellDates: true });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const rows = xlsx.utils.sheet_to_json(sheet);

  let insertados = 0;
  let errores = 0;
  const detalleErrores = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    
    // Normalizar llaves a minúsculas
    const normalizedRow = {};
    for (const key of Object.keys(row)) {
      normalizedRow[key.trim().toLowerCase()] = row[key];
    }

    const dni = normalizedRow.dni ? String(normalizedRow.dni).trim() : null;
    const nombres = normalizedRow.nombres ? String(normalizedRow.nombres).trim() : null;

    // Validación básica mandatoria de la fila
    if (!dni || !nombres) {
      errores++;
      detalleErrores.push({
        fila: i + 2, // Fila 1 es la cabecera
        dni: dni || "",
        errores: ["El DNI y los Nombres son campos obligatorios"]
      });
      continue;
    }

    try {
      // Guardar información en la tabla clientes (incluyendo latitud y longitud)
      await prisma.cliente.create({
        data: {
          dni,
          nombres,
          apellido_paterno: normalizedRow.apellido_paterno ? String(normalizedRow.apellido_paterno).trim() : "",
          apellido_materno: normalizedRow.apellido_materno ? String(normalizedRow.apellido_materno).trim() : "",
          telefono: normalizedRow.telefono ? String(normalizedRow.telefono).trim() : null,
          direccion: normalizedRow.direccion ? String(normalizedRow.direccion).trim() : null,
          distrito: normalizedRow.distrito ? String(normalizedRow.distrito).trim() : null,
          estado: normalizedRow.estado ? String(normalizedRow.estado).trim() : "ACTIVO",
          deuda_castigada: normalizedRow.deuda_castigada ? Number(normalizedRow.deuda_castigada) : 0,
          deuda_vigente: normalizedRow.deuda_vigente ? Number(normalizedRow.deuda_vigente) : 0,
          otras_deudas: normalizedRow.otras_deudas ? Number(normalizedRow.otras_deudas) : 0,
          ultima_gestion: normalizedRow.ultima_gestion ? new Date(normalizedRow.ultima_gestion) : null,
          latitud: normalizedRow.latitud ? Number(normalizedRow.latitud) : null,
          longitud: normalizedRow.longitud ? Number(normalizedRow.longitud) : null,
        }
      });
      insertados++;
    } catch (err) {
      errores++;
      detalleErrores.push({
        fila: i + 2,
        dni,
        errores: [err.message]
      });
    }
  }

  return {
    insertados,
    actualizados: 0,
    errores,
    detalleErrores
  };
}

export default {
  obtenerClientes,
  obtenerClientePorId,
  importarClientes,
};
