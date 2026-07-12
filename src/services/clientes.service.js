import prisma from "../config/prisma.js";

/**
 * Obtiene la lista de todos los clientes ordenada por id_cliente de forma ascendente.
 * Convierte los campos Decimal de Prisma a Number y calcula la deuda_total en el backend.
 * 
 * @returns {Promise<Array>} Lista de clientes con deuda_total calculada.
 */
async function obtenerClientes() {
  const clientes = await prisma.cliente.findMany({
    orderBy: {
      id_cliente: "asc",
    },
  });

  return clientes.map((cliente) => {
    // Convertir deudas de Decimal a Number de forma segura
    const deudaCastigada = cliente.deuda_castigada ? Number(cliente.deuda_castigada) : 0;
    const deudaVigente = cliente.deuda_vigente ? Number(cliente.deuda_vigente) : 0;
    const otrasDeudas = cliente.otras_deudas ? Number(cliente.otras_deudas) : 0;

    // Calcular la deuda total
    const deudaTotal = deudaCastigada + deudaVigente + otrasDeudas;

    return {
      ...cliente,
      deuda_castigada: deudaCastigada,
      deuda_vigente: deudaVigente,
      otras_deudas: otrasDeudas,
      deuda_total: deudaTotal,
    };
  });
}

export default {
  obtenerClientes,
};
