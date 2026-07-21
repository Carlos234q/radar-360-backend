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
 * Normaliza los nombres de encabezado de Excel eliminando acentos, 
 * caracteres especiales de formato, espacios redundantes y convirtiendo a minúsculas.
 * 
 * @param {string} header 
 * @returns {string}
 */
function normalizarHeaderKey(header) {
  if (!header || typeof header !== "string") return "";
  return header
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // Eliminar acentos/diacríticos
    .replace(/[^a-z0-9,\s_]/g, "")   // Mantener alfanuméricos, coma, espacio y guion bajo
    .replace(/\s+/g, " ");           // Espacios simples
}

/**
 * Convierte montos con formatos tipo "S/ 18,944.21" o números a float.
 * 
 * @param {any} val 
 * @returns {number}
 */
function parseMonto(val) {
  if (val === null || val === undefined || val === "") return 0;
  if (typeof val === "number") return isNaN(val) ? 0 : val;

  const str = String(val).trim();
  if (!str) return 0;

  // Remover prefijos de moneda (S/, S/., $, PEN, USD), comas de miles y espacios
  const cleanStr = str
    .replace(/(S\/\.?|\$|PEN|USD)/gi, "")
    .replace(/,/g, "")
    .trim();

  const num = parseFloat(cleanStr);
  return isNaN(num) ? 0 : num;
}

/**
 * Separa la cadena de nombres según el estándar SBS:
 * 1. Si contiene coma (,), todo lo que está antes de la coma son Apellidos y después Nombres.
 *    - Apellidos con >= 2 palabras -> palabra[0] = Paterno, resto = Materno.
 *    - Apellidos con 1 palabra -> palabra[0] = Paterno, Materno = "".
 * 2. Si no contiene coma, asume formato por espacios.
 * 
 * @param {string} nombreCadena 
 * @returns {{ apellido_paterno: string, apellido_materno: string, nombres: string }}
 */
function separarNombreCompleto(nombreCadena) {
  if (!nombreCadena || typeof nombreCadena !== "string") {
    return { apellido_paterno: "", apellido_materno: "", nombres: "" };
  }

  const str = nombreCadena.trim();
  if (!str) {
    return { apellido_paterno: "", apellido_materno: "", nombres: "" };
  }

  // CASO 1: Delimitador por coma (,) -> "APELLIDOS, NOMBRES"
  if (str.includes(",")) {
    const partes = str.split(",");
    const rawApellidos = partes[0] ? partes[0].trim() : "";
    const rawNombres = partes.slice(1).join(",").trim();

    const palabrasApellidos = rawApellidos ? rawApellidos.split(/\s+/).filter(Boolean) : [];

    let apellido_paterno = "";
    let apellido_materno = "";

    if (palabrasApellidos.length >= 2) {
      apellido_paterno = palabrasApellidos[0];
      apellido_materno = palabrasApellidos.slice(1).join(" ");
    } else if (palabrasApellidos.length === 1) {
      apellido_paterno = palabrasApellidos[0];
      apellido_materno = "";
    }

    const nombresFinal = rawNombres || rawApellidos;

    return {
      apellido_paterno,
      apellido_materno,
      nombres: nombresFinal
    };
  }

  // CASO 2: Sin coma -> separación por espacios
  const palabras = str.split(/\s+/).filter(Boolean);

  if (palabras.length >= 3) {
    return {
      apellido_paterno: palabras[0],
      apellido_materno: palabras[1],
      nombres: palabras.slice(2).join(" ")
    };
  } else if (palabras.length === 2) {
    return {
      apellido_paterno: palabras[0],
      apellido_materno: palabras[1],
      nombres: str
    };
  } else if (palabras.length === 1) {
    return {
      apellido_paterno: palabras[0],
      apellido_materno: "",
      nombres: palabras[0]
    };
  }

  return { apellido_paterno: "", apellido_materno: "", nombres: str };
}

/**
 * Extrae latitud y longitud desde una columna unificada (ej: "LATITUD, LONGITUD")
 * o columnas individuales.
 * 
 * @param {Object} rowObj - Objeto con llaves ya normalizadas
 * @returns {{ latitud: number|null, longitud: number|null }}
 */
function extraerCoordenadas(rowObj) {
  // Buscar primero columna combinada (ej: "latitud, longitud", "latitud,longitud")
  let valCombinado = null;
  for (const key of Object.keys(rowObj)) {
    if (key.includes("latitud") && key.includes("longitud")) {
      valCombinado = rowObj[key];
      break;
    }
  }

  if (valCombinado !== null && valCombinado !== undefined && String(valCombinado).trim() !== "") {
    const str = String(valCombinado).trim();
    // Dividir por coma o espacio
    const partes = str.split(/[,;\s]+/).filter(Boolean);
    if (partes.length >= 2) {
      const lat = parseFloat(partes[0]);
      const lng = parseFloat(partes[1]);
      return {
        latitud: isNaN(lat) ? null : lat,
        longitud: isNaN(lng) ? null : lng
      };
    }
  }

  // Buscar columnas individuales
  let latVal = null;
  let lngVal = null;

  for (const key of Object.keys(rowObj)) {
    if (key === "latitud" || key === "lat") latVal = rowObj[key];
    if (key === "longitud" || key === "lng" || key === "long") lngVal = rowObj[key];
  }

  const lat = latVal !== null && latVal !== undefined && latVal !== "" ? parseFloat(latVal) : null;
  const lng = lngVal !== null && lngVal !== undefined && lngVal !== "" ? parseFloat(lngVal) : null;

  return {
    latitud: lat !== null && !isNaN(lat) ? lat : null,
    longitud: lng !== null && !isNaN(lng) ? lng : null
  };
}

/**
 * Procesa la importación del archivo Excel en la base de datos adaptando la estructura SBS de la Caja Huancayo.
 * Extrae únicamente los campos necesarios y los mapea a la tabla clientes.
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
    const rawRow = rows[i];
    
    // Normalizar llaves de la fila (ignorar mayúsculas/minúsculas, espacios adicionales y tildes)
    const rowObj = {};
    for (const key of Object.keys(rawRow)) {
      const normKey = normalizarHeaderKey(key);
      if (normKey) {
        rowObj[normKey] = rawRow[key];
      }
    }

    // Mapeo flexible de atributos (prioriza SBS, cae en formato interno)
    const rawDni = rowObj.documento ?? rowObj.dni ?? rowObj.doc_identidad ?? rowObj.num_doc;
    const rawNombres = rowObj.nombres ?? rowObj.nombre_completo ?? rowObj.cliente;
    const rawApPaterno = rowObj.apellido_paterno ?? rowObj.paterno ?? rowObj.ap_paterno;
    const rawApMaterno = rowObj.apellido_materno ?? rowObj.materno ?? rowObj.ap_materno;
    const rawDireccion = rowObj.direccion ?? rowObj.dir_domi ?? rowObj.domicilio;
    const rawDistrito = rowObj.dist_domi ?? rowObj.distrito ?? rowObj.dis_domi;
    const rawDeudaCastigada = rowObj["deuda castigada"] ?? rowObj.deuda_castigada ?? rowObj.castigada;
    const rawDeudaVigente = rowObj["deuda vigentes"] ?? rowObj["deuda vigente"] ?? rowObj.deuda_vigente ?? rowObj.vigente;
    const rawOtrasDeudas = rowObj["otras deudas"] ?? rowObj.otras_deudas ?? rowObj.otra_deuda;
    const rawTelefono = rowObj.telefono ?? rowObj.telef ?? rowObj.celular;
    const rawEstado = rowObj.estado;
    const rawUltimaGestion = rowObj.ultima_gestion ?? rowObj["ultima gestion"] ?? rowObj.fec_gestion;

    const dni = rawDni !== null && rawDni !== undefined ? String(rawDni).trim() : null;

    // Procesamiento de nombres y apellidos
    let nombres = rawNombres !== null && rawNombres !== undefined ? String(rawNombres).trim() : "";
    let apellido_paterno = rawApPaterno !== null && rawApPaterno !== undefined ? String(rawApPaterno).trim() : "";
    let apellido_materno = rawApMaterno !== null && rawApMaterno !== undefined ? String(rawApMaterno).trim() : "";

    if (nombres && (!apellido_paterno || apellido_paterno === "")) {
      const parsed = separarNombreCompleto(nombres);
      nombres = parsed.nombres;
      apellido_paterno = parsed.apellido_paterno;
      apellido_materno = parsed.apellido_materno;
    }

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

    // Coordenadas (LATITUD, LONGITUD)
    const { latitud, longitud } = extraerCoordenadas(rowObj);

    // Montos
    const deuda_castigada = parseMonto(rawDeudaCastigada);
    const deuda_vigente = parseMonto(rawDeudaVigente);
    const otras_deudas = parseMonto(rawOtrasDeudas);

    // Campos secundarios
    const telefono = rawTelefono !== null && rawTelefono !== undefined && String(rawTelefono).trim() !== "" 
      ? String(rawTelefono).trim() 
      : null;
    const direccion = rawDireccion !== null && rawDireccion !== undefined && String(rawDireccion).trim() !== "" 
      ? String(rawDireccion).trim() 
      : null;
    const distrito = rawDistrito !== null && rawDistrito !== undefined && String(rawDistrito).trim() !== "" 
      ? String(rawDistrito).trim() 
      : null;
    const estado = rawEstado !== null && rawEstado !== undefined && String(rawEstado).trim() !== "" 
      ? String(rawEstado).trim() 
      : "ACTIVO";
    const ultima_gestion = rawUltimaGestion ? new Date(rawUltimaGestion) : null;

    try {
      await prisma.cliente.create({
        data: {
          dni,
          nombres,
          apellido_paterno: apellido_paterno || "",
          apellido_materno: apellido_materno || "",
          telefono,
          direccion,
          distrito,
          estado,
          deuda_castigada,
          deuda_vigente,
          otras_deudas,
          ultima_gestion: (ultima_gestion && !isNaN(ultima_gestion.getTime())) ? ultima_gestion : null,
          latitud,
          longitud,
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

