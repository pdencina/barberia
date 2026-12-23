// Cuando Oti no entiende, pregunta: primero de qué tema es, después qué quiere hacer, y junta las respuestas hasta poder ayudar.
export interface TemaOti { id: string; texto: string; busqueda: string }
export const TEMAS: TemaOti[] = [
  { id: "agenda", texto: "Agenda y reservas", busqueda: "agenda cita reserva horario bloqueo" },
  { id: "ventas", texto: "Ventas, caja y pagos", busqueda: "venta caja cobrar pago propina" },
  { id: "clientes", texto: "Clientes", busqueda: "cliente ficha puntos" },
  { id: "equipo", texto: "Profesionales y servicios", busqueda: "profesional servicio precio comision" },
  { id: "otro", texto: "Otra cosa", busqueda: "" },
];
export const MAX_INTENTOS = 2;
