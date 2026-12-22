// Asesoría: reglas puras (horas libres, cambio de hora en Chile, ficha previa y horario del consultor).
import { enChile, enlaceValido, horasLibres, instanteDeChile, validarFicha, validarTramos } from "../src/lib/asesoria/logica";
let fallas = 0;
const t = (n: string, ok: boolean, d?: unknown) => { if (!ok) fallas++; console.log(ok ? "ok" : "FALLA", n, ok ? "" : d ?? ""); };

t("verano: 10:00 en Chile son las 13:00 UTC", new Date(instanteDeChile("2026-12-22", "10:00")!).toISOString() === "2026-12-22T13:00:00.000Z");
t("invierno: 10:00 en Chile son las 14:00 UTC", new Date(instanteDeChile("2026-07-01", "10:00")!).toISOString() === "2026-07-01T14:00:00.000Z");
t("la hora que se salta en el cambio de septiembre no existe", instanteDeChile("2026-09-06", "00:20") === null);
t("ida y vuelta", enChile(instanteDeChile("2026-12-31", "23:40")!).dia === "2026-12-31" && enChile(instanteDeChile("2026-12-31", "23:40")!).hora === "23:40");

const ahora = Date.parse("2026-12-22T12:00:00Z");   // martes, 09:00 en Chile
const base = { tramos: [{ weekday: 2, start_time: "09:00", end_time: "12:00" }], diasLibres: [] as string[], ocupadas: [] as string[] };
const hoy = (xs: string[]) => xs.filter((x) => enChile(x).dia === "2026-12-22").map((x) => enChile(x).hora);
t("respeta 2 horas de anticipación y termina dentro del tramo", hoy(horasLibres(base, ahora)).join() === "11:00,11:20,11:40", hoy(horasLibres(base, ahora)));
t("dos semanas: 3 martes", new Set(horasLibres(base, ahora).map((x) => enChile(x).dia)).size === 3);
t("no ofrece una hora ocupada, aunque venga en otro formato", hoy(horasLibres({ ...base, ocupadas: ["2026-12-22T14:20:00+00:00"] }, ahora)).join() === "11:00,11:40");
t("no ofrece los días libres", hoy(horasLibres({ ...base, diasLibres: ["2026-12-22"] }, ahora)).length === 0);
t("sin horario no hay horas", horasLibres({ ...base, tramos: [] }, ahora).length === 0);

const tr = (a: string, b: string, weekday = 1) => ({ weekday, start_time: a, end_time: b });
t("horario correcto", validarTramos([tr("09:00", "13:00"), tr("13:00", "18:00"), tr("09:00", "13:00", 2)]).ok);
t("tramos que se topan", !validarTramos([tr("09:00", "13:00"), tr("12:40", "18:00")]).ok);
t("término antes del inicio", !validarTramos([tr("13:00", "09:00")]).ok);
t("minutos fuera de la grilla", !validarTramos([tr("09:10", "13:00")]).ok);
t("día inexistente", !validarTramos([tr("09:00", "13:00", 7)]).ok && !validarTramos("x").ok);

const ficha = { necesidad: "Me llegó un aviso del SII y no sé qué hacer", situacion: "SpA", contador: "No, lo veo yo", preguntas: ["¿Pago multa?", "", " "] };
const v = validarFicha(ficha);
t("ficha completa, sin preguntas vacías", v.ok && v.ficha.preguntas.length === 1);
t("ficha sin contexto suficiente", !validarFicha({ ...ficha, necesidad: "ayuda" }).ok);
t("ficha sin preguntas", !validarFicha({ ...ficha, preguntas: [] }).ok);
t("ficha con opción inventada", !validarFicha({ ...ficha, situacion: "otra" }).ok && !validarFicha(null).ok);
t("enlace https", enlaceValido("https://meet.google.com/abc") && !enlaceValido("javascript:alert(1)") && !enlaceValido("http://x.cl") && !enlaceValido(""));
console.log(fallas ? `${fallas} fallas` : "TODO OK");
process.exit(fallas ? 1 : 0);
