// Botones y listas del agente: qué opciones se muestran en cada momento, a qué texto equivale cada una y con qué nombre se cuentan.
// Límites de WhatsApp (documentación de Meta, dic 2026): 3 botones de 20 caracteres, o una lista de 10 filas de 24. El mensaje, 1024.
// Nada de un negocio va escrito aquí salvo las opciones del curso, que solo se usan con negocioConArchivos().
import { normalizar, type DatosFaq } from "./faq-fija";
import { DIAS, MESES } from "./disponibilidad";
import type { ListaReserva } from "./reserva-chat";

export interface Fila { id: string; title: string; description?: string }
/** `texto` es el respaldo numerado (también es lo que queda guardado: con eso se entiende quien responde con el número). */
export interface Opciones { texto: string; lista: ListaReserva }
const PIE = "Responde con el número o escríbelo con tus palabras.";
export function armarOpciones(encabezado: string, filas: readonly Fila[], boton = "Ver opciones"): Opciones {
  return { texto: `${encabezado}\n\n${filas.map((f, i) => `${i + 1}. ${f.title}`).join("\n")}\n\n${PIE}`, lista: { cuerpo: encabezado, boton, filas: filas.slice(0, 10).map((f) => ({ ...f })), propio: true } };
}

// ---------- horas: otro día, otra franja u otro profesional
export const FILA_OTRO_DIA: Fila = { id: "h_mas", title: "Otro día u hora" };
const sumar = (f: string, n: number) => new Date(Date.parse(`${f}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const diaMes = (f: string) => `${Number(f.slice(8, 10))} de ${MESES[Number(f.slice(5, 7)) - 1]}`;
const FRANJAS = { am: "en la mañana", pm: "en la tarde", no: "en la noche" } as const;
const minutosDe = (h: string | null | undefined) => (h && /^\d{2}:\d{2}/.test(h) ? Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5)) : null);

/** Franjas de hoy y mañana en que el negocio atiende, los próximos días abiertos y, si hay más de uno, elegir profesional. */
export function opcionesDeDia(datos: DatosFaq | null, hoy: string, minutos: number, encabezado = "¿Qué te acomoda más?"): Opciones {
  const horario = (f: string) => (datos?.horario ?? []).find((h: any) => h.dia === new Date(`${f}T12:00:00Z`).getUTCDay()) as { cerrado?: boolean; abre?: string | null; cierra?: string | null } | undefined;
  const filas: Fila[] = [];
  for (const [f, nombre, desde] of [[hoy, "Hoy", minutos], [sumar(hoy, 1), "Mañana", 0]] as const) {
    const h = horario(f); if (h?.cerrado) continue;
    const abre = minutosDe(h?.abre) ?? 0, cierra = minutosDe(h?.cierra) ?? 20 * 60;
    if (abre < 11 * 60 && desde < 11 * 60) filas.push({ id: `h_am_${f}`, title: `${nombre} ${FRANJAS.am}` });
    if (cierra > 13 * 60 && desde < 18 * 60) filas.push({ id: `h_pm_${f}`, title: `${nombre} ${FRANJAS.pm}` });
    if (nombre === "Hoy" && cierra > 19 * 60 && desde < cierra - 45) filas.push({ id: `h_no_${f}`, title: `${nombre} ${FRANJAS.no}` });
  }
  for (let i = 2, n = 0; i <= 9 && n < 4 && filas.length < 9; i++) {
    const f = sumar(hoy, i); if (horario(f)?.cerrado) continue;
    const d = DIAS[new Date(`${f}T12:00:00Z`).getUTCDay()]; n++;
    filas.push({ id: `d_${f}`, title: `${d[0].toUpperCase()}${d.slice(1, 3)} ${diaMes(f)}` });
  }
  if ((datos?.profesionales ?? []).filter((p) => p.id).length > 1) filas.push({ id: "h_prof", title: "Elegir profesional" });
  return armarOpciones(encabezado, filas, "Elegir");
}
const corta = (n: string) => { const t = n.trim().split(/\s+/).slice(0, 3).join(" "); return t.length <= 24 ? t : `${t.slice(0, 23).trimEnd()}…`; };
/** `conHoras`: ids de quienes tienen horas ese día; van primero. */
export function opcionesDeProfesional(datos: DatosFaq | null, conHoras: readonly string[] = []): Opciones | null {
  const ps = (datos?.profesionales ?? []).filter((p): p is typeof p & { id: string } => typeof p.id === "string" && /^[A-Za-z0-9-]{1,60}$/.test(p.id));
  if (ps.length < 2) return null;
  const orden = [...ps].sort((a, b) => Number(conHoras.includes(b.id)) - Number(conHoras.includes(a.id)));
  return armarOpciones(orden.length > 10 ? "¿Con quién te gustaría? Si no aparece aquí, escríbeme su nombre." : "¿Con quién te gustaría?", orden.slice(0, 10).map((p) => ({ id: `q_${p.id}`, title: corta(p.nombre) })), "Elegir");
}

/** Las horas de la persona elegida, sin repetirlas escritas. null = la oferta trae a alguien más o varios días: se deja el mensaje completo. */
export function horasDeUno(l: ListaReserva, nombre: string): Opciones | null {
  const horas = l.filas.filter((f) => /^r[1-8]$/.test(f.id)), cuando = horas[0]?.description?.split(" con ")[0];
  if (!cuando || horas.some((f) => f.description !== horas[0].description) || !horas[0].description!.endsWith(nombre.trim())) return null;
  return armarOpciones(`*${nombre.trim()}* tiene estas horas ${cuando}. ¿Cuál te acomoda?`, l.filas, "Elegir hora");
}

// ---------- "Otras preguntas": lo que más se escribe después de tocar ese botón (dic 2026: llegadas, atrasos, cambiar o cancelar)
export const FILAS_OTRAS: readonly Fila[] = [
  { id: "o_mihora", title: "Ver mi hora" }, { id: "o_cambiar", title: "Cambiar mi hora" }, { id: "o_cancelar", title: "Cancelar mi hora" },
  { id: "o_afuera", title: "Ya llegué" }, { id: "o_atraso", title: "Voy con atraso" }, { id: "o_llegar", title: "Cómo llegar" },
  { id: "o_persona", title: "Tengo otra pregunta" },
];
/** Antes de cancelar se muestra la hora y se pregunta: un toque confirma, otro la mueve. null = el mensaje no era esa pregunta. */
export function opcionesCancelar(texto: string): Opciones | null {
  if (!/Si quieres que la cancele, responde \*cancelar\*/.test(texto)) return null;
  return armarOpciones(texto.replace(/\n*Si quieres que la cancele, responde \*cancelar\*[^]*$/, "\n\n¿Quieres cancelarla?"), FILAS_CANCELAR);
}
const FILAS_CANCELAR: Fila[] = [{ id: "o_si_cancelar", title: "Sí, cancelarla" }, { id: "o_cambiar", title: "Cambiar mi hora" }, { id: "o_mantener", title: "No, la mantengo" }];
export const opcionesOtras = () => armarOpciones("Claro, ¿qué necesitas?", FILAS_OTRAS);
export const TEXTO_CUENTAME = "Cuéntame en un mensaje qué necesitas 🙌 Si no puedo resolverlo yo, te responde una persona del equipo por aquí.";

// ---------- curso
const CUPO: Fila = { id: "c_cupo", title: "Reservar mi cupo" }, MAS: Fila = { id: "c_mas", title: "Tengo una duda" };
export const FILAS_CURSO: readonly Fila[] = [
  CUPO, { id: "c_valor", title: "Valor y formas de pago" }, { id: "c_fechas", title: "Fechas y horarios" }, { id: "c_malla", title: "Malla del curso" },
  { id: "c_llevar", title: "Qué debo llevar" }, { id: "c_lugar", title: "Dónde son las clases" }, { id: "c_video", title: "Video explicativo" },
  { id: "c_persona", title: "Hablar con el equipo" }, { id: "c_menu", title: "Volver al menú" },
];
export const opcionesDudaCurso = () => armarOpciones("¿Qué te gustaría saber? Si no está en la lista, escríbeme tu duda y te la respondo por aquí.", FILAS_CURSO);
export const opcionesCupo = () => armarOpciones("¡Buenísimo! 🙌 Tu cupo queda reservado con el abono de *$100.000*, que se descuenta del total.\n\n¿Cómo prefieres pagarlo?", [
  { id: "c_tarjeta", title: "Con tarjeta" }, { id: "c_transf", title: "Por transferencia" }, { id: "c_persona", title: "Hablar con el equipo" },
]);
/** Tras cada respuesta del curso, el siguiente paso a un toque. No repite lo que se acaba de contestar. */
export function botonesTrasCurso(id: string | null, respuesta: string): Fila[] {
  if (id === "c_tarjeta" || /^💳 Paga aquí/.test(respuesta)) return [{ id: "c_transf", title: "Prefiero transferir" }, MAS];
  if (/tómate tu tiempo/.test(respuesta)) return [CUPO, { id: "c_malla", title: "Ver la malla" }, MAS];
  const dioPago = /cuotas/i.test(respuesta) && !/INSCR[IÍ]BETE/.test(respuesta), dioFechas = /19:00/.test(respuesta);
  return [CUPO, !dioPago ? { id: "c_valor", title: "Formas de pago" } : !dioFechas ? { id: "c_fechas", title: "Fechas y horarios" } : { id: "c_malla", title: "Ver la malla" }, MAS];
}

// ---------- a qué equivale cada botón
const TEXTOS: Record<string, string> = {
  h_mas: "otro día u hora", h_prof: "elegir profesional",
  o_mihora: "¿cuándo es mi hora?", o_si_cancelar: "cancelar mi hora", o_mantener: "no quiero cancelar mi hora", o_cambiar: "quiero cambiar mi hora", o_cancelar: "quiero cancelar mi hora", o_afuera: "ya llegué, estoy afuera", o_atraso: "voy atrasado", o_llegar: "¿dónde están ubicados?", o_persona: "tengo otra pregunta",
  c_cupo: "quiero reservar mi cupo del curso de barbería", c_tarjeta: "quiero pagar el abono del curso con tarjeta", c_transf: "quiero transferir el abono del curso", c_mas: "tengo una duda del curso de barbería",
  c_llevar: "qué herramientas necesito para el curso de barbería", c_lugar: "dónde son las clases del curso de barbería", c_persona: "quiero hablar con el equipo por el curso de barbería", c_nogracias: "no gracias, por ahora no el curso",
};
const FECHA = "\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])";
export function textoDeBotonNuevo(id: string): string | null {
  if (Object.prototype.hasOwnProperty.call(TEXTOS, id)) return TEXTOS[id];
  const d = new RegExp(`^(?:d|h_(am|pm|no))_(${FECHA})$`).exec(id);
  if (d) return `tienen horas el ${diaMes(d[2])}${d[1] ? ` ${FRANJAS[d[1] as "am"]}` : ""}`;
  return /^q_[A-Za-z0-9-]{1,60}$/.test(id) ? "horas con un profesional" : null;
}
/** Después de ver horas: "otro día", "¿qué horas más tienes?", "más tarde no hay?", "otro barbero". null = trae algo concreto (un día, una hora) y lo busca la agenda. */
export function pideOtraHora(texto: unknown): "h_mas" | "h_prof" | null {
  if (typeof texto !== "string" || texto.length > 70) return null;
  const limpio = normalizar(texto).replace(/[!¡¿?.,]+/g, " ").replace(/\s+/g, " ").trim(), t = limpio.replace(/^(?:(?:no|mm+|hola|y|pero|ya|gracias|oye) )+/, "").replace(/ (?:por favor|porfa|porfavor|amigo|gracias)$/, "");
  if (/^(?:(?:con|hay|tienen?|prefiero|quiero|puede ser|puedo elegir|elegir|cambiar(?: de)?) )*(?:otro|otra persona|algun otro)(?: (?:barbero|profesional|estilista|persona))?$/.test(t) && /barbero|profesional|estilista|persona/.test(t)) return "h_prof";
  return /^(?:(?:tienen?|hay|para|prefiero|quiero|quisiera|puede ser|mejor|seria|ver|me sirve|no me sirven?|no puedo(?: a esas horas| en esas)?|ninguna(?: me sirve)?) ?)*(?:otr[oa]s? (?:dias?|horas?|horarios?)(?: (?:u|o) (?:hora|horario|dia))?|mas horas?|mas horarios|(?:que|k|q) (?:otras? )?(?:horas?|horarios) (?:mas )?(?:tienes?|tienen|hay|quedan)(?: mas)?|(?:que|cuales) otr[oa]s? (?:horas?|horarios|dias) (?:tienes?|tienen|hay))$/.test(t) || /^(?:ninguna|no me sirven?|no puedo(?: a esas horas| en esas)?|ninguna me sirve)$/.test(limpio) ? "h_mas" : null;
}
export const esBotonDeAgenda = (id: string | null) => !!id && /^(?:h|d|q)_/.test(id);

/** Quien responde con el número a una lista que salió como texto (o que prefirió no tocar): la opción de ESE mensaje, no la del menú. */
export function filaPorNumero(ultimo: string | null, texto: string, hoy: string, datos: DatosFaq | null): string | null {
  const n = /^\s*(\d{1,2})\s*[.)]?\s*$/.exec(texto);
  if (!n || !ultimo?.includes(PIE)) return null;
  const titulo = new RegExp(`^${Number(n[1])}\\. (.+)$`, "m").exec(ultimo)?.[1].trim();
  if (!titulo) return null;
  if (/^\d{2}:\d{2} [AP]M · /.test(titulo)) return Number(n[1]) <= 8 ? `r${Number(n[1])}` : null;
  const fija = [FILA_OTRO_DIA, ...FILAS_CANCELAR, ...FILAS_OTRAS, ...FILAS_CURSO, ...opcionesCupo().lista.filas, { id: "h_prof", title: "Elegir profesional" }, { id: "c_valor", title: "Formas de pago" }, { id: "c_malla", title: "Ver la malla" }, { id: "c_transf", title: "Prefiero transferir" }, MAS].find((f) => f.title === titulo);
  if (fija) return fija.id;
  const franja = /^(Hoy|Mañana) en la (mañana|tarde|noche)$/.exec(titulo);
  if (franja) return `h_${franja[2] === "mañana" ? "am" : franja[2] === "tarde" ? "pm" : "no"}_${franja[1] === "Hoy" ? hoy : sumar(hoy, 1)}`;
  for (let i = 0; i <= 10; i++) if (titulo.endsWith(` ${diaMes(sumar(hoy, i))}`)) return `d_${sumar(hoy, i)}`;
  const p = (datos?.profesionales ?? []).find((x) => x.id && corta(x.nombre) === titulo);
  return p?.id ? `q_${p.id}` : null;
}

// ---------- contador de toques
/** Nombre con que se cuenta un botón. Los días, horas y personas se cuentan juntos: nunca queda quién tocó qué. */
export function claveDeBoton(id: string, paso?: "hora" | "confirmar" | "datos" | null): string | null {
  if (/^r[1-8]$/.test(id)) return paso === "confirmar" ? (id === "r1" ? "r_si" : id === "r2" ? "r_servicio" : "r_otra_persona") : paso === "hora" ? "r_hora" : "r_dato";
  if (/^d_/.test(id)) return "d_dia"; if (/^q_/.test(id)) return "q_profesional"; if (/^h_(am|pm|no)_/.test(id)) return "h_franja";
  return /^[a-z]_?[a-z0-9_]{1,20}$/.test(id) ? id : null;
}
/** Ventas que el agente siguió solo aunque el cliente escribió en vez de tocar. Se cuentan igual que los botones: sin quién ni qué escribió. */
export const NOMBRES_ESCRITOS: Record<string, string> = {
  e_hora: "Pidió hora con sus palabras", e_caro: "Le pareció caro", e_pensar: "Lo va a pensar",
  e_c_quiere: "Curso: quiere su cupo", e_c_tarjeta: "Curso: paga con tarjeta", e_c_pago: "Curso: dice que ya pagó", e_c_caro: "Curso: le pareció caro", e_c_pensar: "Curso: lo va a pensar",
};
export const NOMBRES_BOTONES: Record<string, string> = {
  m1: "Menú: Reservar hora", m2: "Menú: Información del curso", m3: "Menú: Precios y horarios", m4: "Menú: Otras preguntas", m5: "Menú: Manicure",
  p1: "Menú propio: Reservar hora", p2: "Menú propio: opción 2", p3: "Menú propio: opción 3", p4: "Menú propio: opción 4", p5: "Menú propio: opción 5",
  r_hora: "Eligió una hora", r_si: "Confirmó la reserva", r_servicio: "Cambiar servicio", r_otra_persona: "Es para otra persona", r_dato: "Eligió servicio o profesional",
  h_mas: "Otro día u hora", h_franja: "Otra parte del día", d_dia: "Otro día", h_prof: "Elegir profesional", q_profesional: "Eligió un profesional",
  o_mihora: "Ver mi hora", o_si_cancelar: "Sí, cancelar mi hora", o_mantener: "No cancelar, la mantengo", o_cambiar: "Cambiar mi hora", o_cancelar: "Cancelar mi hora", o_afuera: "Ya llegué", o_atraso: "Voy con atraso", o_llegar: "Cómo llegar", o_persona: "Tengo otra pregunta",
  c_cupo: "Curso: Reservar mi cupo", c_tarjeta: "Curso: Pagar con tarjeta", c_transf: "Curso: Transferir", c_valor: "Curso: Valor y formas de pago", c_fechas: "Curso: Fechas y horarios", c_malla: "Curso: Malla", c_llevar: "Curso: Qué debo llevar", c_lugar: "Curso: Dónde son las clases", c_video: "Curso: Video", c_persona: "Curso: Hablar con el equipo", c_mas: "Curso: Tengo una duda", c_otras: "Curso: Otras preguntas", c_menu: "Curso: Volver al menú", c_nogracias: "Curso: No, gracias",
  k_reservar: "Manicure: Reservar o precios", k_trabajos: "Manicure: Ver trabajos", k_menu: "Manicure: Volver al menú",
  t_confirmar: "Recordatorio: Confirmo mi cita", t_modificar: "Recordatorio: Modificar mi cita", t_cancelar: "Recordatorio: Cancelo mi cita",
};
