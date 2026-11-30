// «Lo que te falta»: guías paso a paso que avanzan solas según lo que el negocio ya hizo. Puro (se prueba sin base de datos).
export interface PasoGuia { id: string; titulo: string; como: string; hecho: boolean; ruta?: string }
export interface Guia { id: "negocio" | "terminal" | "abono"; titulo: string; pasos: PasoGuia[] }

export interface EstadoTerminal { tokenGuardado: boolean; proveedor: string | null; maquinas: number; cobros: number; pdv?: boolean }
const TERMINAL = "/dashboard/terminal-pos";

/** Máquina Mercado Pago. null si usa TUU. `cobros` = cobros aprobados en la máquina (confirman todo); `pdv` = Mercado Pago aceptó el modo. */
export function guiaTerminal(e: EstadoTerminal): Guia | null {
  if (e.proveedor === "tuu") return null;
  const cobro = e.cobros > 0;
  const paso = (id: string, titulo: string, como: string, hecho: boolean): PasoGuia => ({ id, titulo, como, hecho: hecho || cobro, ruta: TERMINAL });
  return {
    id: "terminal", titulo: "Conecta tu máquina Mercado Pago",
    pasos: [
      paso("token", "Conecta tu cuenta de Mercado Pago", "En Terminal POS pega tu Access Token de producción y aprieta «Guardar Token». La guía de esa pantalla muestra dónde sacarlo. No se lo mandes a nadie.", e.tokenGuardado),
      paso("activa", "Elige Mercado Pago como máquina activa", "Arriba, en «Máquina activa para cobrar con tarjeta», deja marcado MercadoPago.", e.tokenGuardado && e.proveedor === "mercadopago"),
      paso("maquina", "Registra tu máquina con su número de serie", "Aprieta «+ Añadir terminal», escribe el S/N de la etiqueta trasera, ponle un nombre y guarda.", e.maquinas > 0),
      paso("pdv", "Activa el modo Punto de Venta", "En tu máquina registrada, aprieta «Activar modo Punto de Venta» (se pide solo al agregarla). Después actualízala si lo ofrece y reiníciala. Si Mercado Pago no lo acepta, usa la etapa 3 de la guía de abajo.", !!e.pdv),
      paso("probar", "Haz un cobro de prueba", "Aprieta «Cobrar $100 de prueba» en tu máquina y pasa una tarjeta.", false),
    ],
  };
}

export function guiaAbono(e: { activado: boolean; conectado: boolean }): Guia {
  return {
    id: "abono", titulo: "Abono al reservar",
    pasos: [
      { id: "conectar", titulo: "Conecta Mercado Pago para recibir los abonos", como: "En Configuración, abre «Cobros en línea» y conecta tu cuenta (sirve también el token de Terminal POS).", hecho: e.conectado, ruta: "/dashboard/configuracion" },
      { id: "activar", titulo: "Activa el abono", como: "En «Abono para Reservas» elige monto fijo o porcentaje, la política de devolución, y guarda.", hecho: e.activado, ruta: "/dashboard/configuracion" },
    ],
  };
}

/** La guía del negocio sale del mismo checklist de «Consejos»: solo los pasos que el sistema puede comprobar. */
export function guiaNegocio(checklist: { id: string; nivel: string; titulo: string; consejo: string; detalle: string; hecho: boolean; manual?: boolean; ruta?: string }[]): Guia {
  return {
    id: "negocio", titulo: "Deja tu negocio listo",
    pasos: checklist.filter((p) => !p.manual && p.nivel !== "opcional").map((p) => ({ id: p.id, titulo: p.titulo, como: p.hecho ? p.detalle : `${p.detalle} ${p.consejo}`, hecho: p.hecho, ruta: p.ruta })),
  };
}

export const faltan = (g: Guia) => g.pasos.filter((p) => !p.hecho);

/** Qué guías se muestran en cada pantalla. En Inicio solo lo imprescindible o lo que ya empezó. */
export function guiasDePantalla(ruta: string, guias: Guia[]): Guia[] {
  const negocio = /^\/dashboard\/(servicios|barberos|configuracion(\/reservas)?)(\/|$)/.test(ruta) && !ruta.startsWith("/dashboard/configuracion/facturacion");
  return guias.filter((g) => {
    if (!faltan(g).length) return false;
    const empezada = g.pasos.some((p) => p.hecho);
    if (g.id === "terminal") return ruta === TERMINAL || (ruta === "/dashboard" && empezada);
    if (g.id === "abono") return ruta === "/dashboard/configuracion" && empezada;
    return negocio || (ruta === "/dashboard" && g.pasos.some((p) => !p.hecho && ["servicios", "atiende", "horario-negocio"].includes(p.id)));
  });
}
