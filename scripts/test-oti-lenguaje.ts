// Cómo escribe la gente de verdad: faltas de ortografía, SMS, chilenismos, frases a medias y quejas («no me deja…») en vez de preguntas.
// Cada frase debe llevar a una de las respuestas esperadas. Uso: npx tsx scripts/test-oti-lenguaje.ts
import { buscarAyuda } from "../src/lib/oti/buscar";
let mal = 0, total = 0;
const caso = (frase: string, ...ok: string[]) => {
  total++;
  const r = buscarAyuda(frase);
  const top = r[0]?.entrada.id ?? null;
  if (!top || !ok.includes(top)) { mal++; console.log(`MAL «${frase}» -> ${top ?? "sin respuesta"} (esperaba ${ok.join(" | ")})`); }
};
const sinRespuesta = (frase: string) => { total++; const r = buscarAyuda(frase); if (r.length) { mal++; console.log(`MAL «${frase}» debía quedar sin respuesta y dio ${r[0].entrada.id}`); } };

// --- Agenda y citas ---
caso("kiero agendar a un cliente q llamo", "t-agendar-cita");
caso("como le doy hora a un cliente", "t-agendar-cita");
caso("no me deja agendar", "t-agendar-cita", "k-no-hay-profesionales", "t-cliente-no-puede-reservar", "k-clientes-no-reservan", "k-no-aparecen-horas");
caso("necesito cambiarle la hora a una clienta", "t-cancelar-mover-cita", "k-cliente-cambia-hora");
caso("el cliente cancelo y no se como sacarlo", "t-cancelar-mover-cita", "k-cliente-cambia-hora");
caso("el wn no llego a su hora", "t-cliente-no-llego");
caso("cliente no vino y ya habia pagado", "k-cita-no-asistio-cobro", "t-cliente-no-llego");
caso("tengo dos citas a la misma hora", "k-cita-doble");
caso("no me aparece una cita q agende ayer", "k-agenda-vacia");
caso("mi agenda sale vacia", "k-agenda-vacia");
// --- Cobros ---
caso("como cobro a un cliente", "k-cobrar-cliente", "t-cobrar-cita", "pos");
caso("kiero cobrar con la maquinita", "k-maquina-tarjeta", "k-cobrar-cliente", "pos", "mercadopago");
caso("el cliente paga mitad en efectivo y mitad con tarjeta", "t-pago-dividido");
caso("me pagaron la mitad con tarjeta y la otra mitad en luca", "t-pago-dividido");
caso("se me olvido anotar la propina", "t-propina", "k-propinas");
caso("donde veo mis propinas", "k-propinas", "t-propina", "mi-billetera");
caso("me equivoque en una venta como la borro", "t-devolver-venta");
caso("cobre mal un corte", "t-devolver-venta");
caso("como le pongo un descuento a un cliente", "k-descuento-cupon", "k-crear-cupon", "cupones");
caso("el cliente ya habia pagado un abono", "t-abono-cita", "k-devolver-abono");
caso("como devuelvo la plata de un abono", "k-devolver-abono");
caso("mis clientes no pueden pagar el abono", "k-abono-no-funciona");
// --- Caja y plata ---
caso("la caja no me cuadra", "t-caja-descuadre");
caso("falta plata en la caja", "t-caja-descuadre");
caso("como abro la caja", "k-abrir-cerrar-caja", "caja");
caso("saque plata de la caja pa comprar cafe", "k-retiro-caja");
caso("kiero anotar un gasto", "k-registrar-gasto", "finanzas");
caso("cuanto le debo a los barberos", "comisiones", "k-ganancias-profesional", "t-comision-arriendo", "k-comision-arriendo");
caso("cuanto gano cada profesional este mes", "k-ganancias-profesional", "comisiones", "t-comision-arriendo");
caso("quiero bajar mis ventas a excel", "k-excel");
caso("como cierro el mes", "cierre-mensual", "k-informe-fin-de-mes");
// --- Servicios, equipo y horarios ---
caso("kiero subir el precio de los cortes", "k-subir-precios", "t-crear-servicio");
caso("como cambio el valor de un servicio", "t-crear-servicio", "k-subir-precios");
caso("el corte dura menos de lo q dice", "t-cambiar-tiempo-servicio");
caso("a q hora trabaja el pablo", "t-horario-profesional", "k-horario-negocio-vs-profesional");
caso("cambiar el horario de un barbero", "t-horario-profesional");
caso("el javier no trabaja los lunes", "k-dias-libres", "t-horario-profesional");
caso("como le pongo la hora de almuerzo", "k-colacion", "t-horario-profesional");
caso("se va de vacaciones el nico", "t-vacaciones-bloqueos", "vacaciones", "k-bloqueo-puntual");
caso("necesito cerrar el sabado", "k-bloqueo-puntual", "bloquear", "t-vacaciones-bloqueos");
caso("quiero abrir un domingo", "t-dia-extra");
caso("como agrego a un nuevo barbero", "k-agregar-profesional", "equipo");
caso("no puedo agregar mas profesionales", "k-limite-profesionales");
caso("un barbero ya no trabaja aca", "k-desactivar-reactivar");
// --- Reserva online ---
caso("donde esta mi link pa que reserven", "t-reserva-online-link", "k-compartir-link");
caso("como le paso el link a mis clientes", "k-compartir-link", "t-reserva-online-link");
caso("mis clientes dicen q no pueden reservar", "t-cliente-no-puede-reservar", "k-clientes-no-reservan", "k-no-aparecen-horas");
caso("no aparecen horas", "k-no-aparecen-horas", "t-cliente-no-puede-reservar");
caso("sale q no hay profesionales disponibles", "k-no-hay-profesionales");
caso("un servicio no sale en la reserva", "k-servicio-no-aparece");
caso("cuantos dias adelante pueden reservar", "k-dias-anticipacion");
caso("el cliente no recibio el correo", "k-cliente-no-recibe-correo");
// --- Cuenta y plan ---
caso("olvide mi contraseña", "t-iniciar-sesion", "k-cambiar-clave");
caso("no puedo entrar a mi cuenta", "t-iniciar-sesion");
caso("kiero cambiar mi clave", "k-cambiar-clave", "t-iniciar-sesion");
caso("por q me sale pro en el menu", "t-plan-modulos");
caso("como cancelo mi plan", "k-cambiar-plan", "plan");
caso("como instalo la app en el cel", "k-instalar-app", "t-celular");
caso("quiero eliminar mi cuenta", "k-eliminar-cuenta");
// --- Clientes ---
caso("tengo mis clientes en un excel", "t-importar-clientes", "k-importar-clientes");
caso("necesito cambiar el telefono de un cliente", "k-ficha-cliente", "clientes");
caso("como hago pa q vuelvan los clientes q no vienen", "k-recuperar-clientes", "t-mas-clientes", "retencion");
caso("tengo horas libres como las lleno", "t-mas-clientes", "k-horas-flojas");
caso("como consigo mas resenas", "k-resenas-google", "t-resenas", "resenas");
// --- Problemas/soporte ---
caso("tengo un problema", "k-reportar-problema", "soporte");
caso("hablar con una persona", "k-reportar-problema", "soporte");
// --- Faltas de ortografía y letras cambiadas ---
caso("como agnedar una cita", "t-agendar-cita");
caso("kiero cancelra una cita", "t-cancelar-mover-cita");
caso("donde veo las comisoines", "comisiones");
caso("como uso el inventairo", "inventario", "k-inventario-insumos");
caso("no pudeo entrar a mi cuenta", "t-iniciar-sesion");
caso("como cobrar con targeta", "k-maquina-tarjeta", "k-cobrar-cliente", "pos", "mercadopago");
// --- Dictado por voz (sin puntuación, todo seguido) ---
caso("oye como hago para cambiar el precio de un corte", "t-crear-servicio", "k-subir-precios");
caso("hola buenas tardes necesito saber donde esta el link de reservas", "t-reserva-online-link", "k-compartir-link");
// --- Fuera de tema: no inventar ---
sinRespuesta("cual es la capital de francia");
sinRespuesta("receta de empanadas");
sinRespuesta("jajaja");

console.log(`\n${total - mal}/${total} bien (${Math.round(((total - mal) / total) * 100)}%)`);
process.exit(mal ? 1 : 0);
