// Bandeja de Mensajes: filtros, tema y botones legibles. npx tsx scripts/test-agente-bandeja.ts
import assert from "node:assert/strict";
import { agruparPorAnuncio, ordenarPor, pasaEstado, horasParaRetomar, clasificar, opcionesEnviadas, ordenarBandeja, publicidadPorTelefono, pasaFiltro, textoTocado } from "../src/lib/agente/bandeja";
let n = 0; const m = (direccion: any, texto: string, tipo = "texto") => ({ direccion, texto, tipo, created_at: new Date(1e12 + ++n * 1000).toISOString() });
const e = (t: string, tipo?: string) => m("entrante", t, tipo), s = (t: string, tipo?: string) => m("saliente", t, tipo);
const conf = [s("Hola Ana! Te escribimos desde Levels para confirmar", "plantilla"), e("confirmo mi cita", "boton"), s("Tu cita está confirmada.")];
assert.deepEqual(clasificar(conf, true), { tema: null, soloConfirmacion: true, caliente: false, retomar: null });
assert.equal(clasificar([...conf, e("voy atrasado")], true).soloConfirmacion, false); assert.equal(clasificar([...conf, e("voy atrasado")], true).tema, "cita");
assert.equal(clasificar([s("Hola, te escribimos", "plantilla"), s("[manual] Hola")], true).soloConfirmacion, false, "si alguien del equipo le escribió, se ve");
const curso = [e("Hola, quiero información sobre el curso de barbería"), s("🎓 *CURSO*")];
assert.deepEqual(clasificar(curso, true), { tema: "curso", soloConfirmacion: false, caliente: false, retomar: curso[0].created_at }); assert.equal(clasificar([...curso, e("quiero reservar mi cupo del curso de barbería", "boton")], true).caliente, true);
assert.notEqual(clasificar(curso, false).tema, "curso", "un negocio sin curso no ve esa etiqueta"); assert.equal(clasificar([...curso, e("tienen hora para cortarme hoy?")], true).tema, "cita");
const menu = s("Claro, ¿qué necesitas?\n\n1. Ver mi hora\n2. Cambiar mi hora\n\nResponde con el número o escríbelo con tus palabras.", "lista");
assert.deepEqual(opcionesEnviadas(menu), { cuerpo: "Claro, ¿qué necesitas?", opciones: ["Ver mi hora", "Cambiar mi hora"] }); assert.equal(opcionesEnviadas(s("1. hola")), null);
const horas = s("Hoy tengo estas horas:\n1. *10:00 AM* con Vicente\n2. *15:15 PM* con Javier\n\n¿Cuál te acomoda?\nO reserva tú aquí: https://x.cl/a", "lista");
assert.deepEqual(opcionesEnviadas(horas), { cuerpo: "Hoy tengo estas horas:\n\n¿Cuál te acomoda?", opciones: ["10:00 AM con Vicente", "15:15 PM con Javier"] });
assert.equal(textoTocado([horas, e("2", "boton")], 1), "15:15 PM con Javier"); assert.equal(textoTocado([e("2", "boton")], 0), "2"); assert.equal(textoTocado([horas, e("hola")], 1), "hola"); assert.equal(textoTocado([horas, e("9")], 1), "9");
const c = (x: any) => x, solo = c({ soloConfirmacion: true, etiquetas: ["confirmacion"], tema: null }), espera = c({ soloConfirmacion: true, etiquetas: ["persona"], tema: null }), cur = c({ tema: "curso", soloConfirmacion: false });
assert.equal(pasaFiltro(solo, "conversaciones"), false); assert.equal(pasaFiltro(solo, "todas"), true); assert.equal(pasaFiltro(solo, "confirmaciones"), true); assert.equal(pasaFiltro(espera, "conversaciones"), true, "quien espera nunca se esconde"); assert.equal(pasaFiltro(espera, "confirmaciones"), false); assert.equal(pasaFiltro(cur, "curso"), true); assert.equal(pasaFiltro(cur, "cita"), false);
// Quién vino por publicidad: se marca, se ordena y se agrupa por anuncio.
const ad = (telefono: string | null, anuncio_id: string, titular: string | null, llegada: string, tipo = "ad") => ({ telefono, anuncio_id, titular, llegada, tipo });
const pub = publicidadPorTelefono([ad("56911111111", "1", "Curso de barbería", "2026-12-20T10:00:00Z"), ad("+56 9 1111 1111", "2", "Corte y barba", "2026-12-28T10:00:00Z"), ad("56922222222", "", null, "2026-12-28T10:00:00Z", "post"), ad("56933333333", "", null, "2026-12-28T10:00:00Z", "seguimiento"), ad(null, "1", "x", "2026-12-28T10:00:00Z")]);
assert.equal(pub.size, 2, "los recordatorios no son publicidad"); assert.equal(pub.get("56911111111")?.nombre, "Corte y barba", "vale el último anuncio"); assert.deepEqual([pub.get("56922222222")?.tipo, pub.get("56922222222")?.nombre], ["publicacion", "Publicación sin título"]);
const AH = Date.parse("2026-12-29T12:00:00Z"), hace = (h: number) => new Date(AH - h * 3600000).toISOString(), an = (clave: string) => ({ clave, nombre: `A${clave}`, tipo: "anuncio" as const, llegada: hace(1) });
const v = (id: string, h: number, x: any = {}) => ({ id, ultimo: { created_at: hace(h) }, ...x }), esp = (h: number, urgente = false) => ({ etiquetas: ["persona"], espera: { desde: hace(h), urgente } });
const todas = [v("nuevo", 1), v("adHoy", 5, { publicidad: an("1") }), v("adViejo", 50, { publicidad: an("2") }), v("medio", 30), v("espera", 9, esp(9)), v("esperaAd", 2, { ...esp(2), publicidad: an("1") }), v("urgente", 1, esp(1, true)), v("espera2", 20, esp(20))];
assert.deepEqual(ordenarBandeja(todas, AH).map((x) => x.id), ["urgente", "esperaAd", "espera2", "espera", "adHoy", "nuevo", "medio", "adViejo"]);
assert.deepEqual(agruparPorAnuncio(todas, AH).map((g) => [g.nombre, g.personas.map((p) => p.id)]), [["A1", ["esperaAd", "adHoy"]], ["A2", ["adViejo"]]]);
assert.equal(pasaFiltro({ publicidad: an("1"), soloConfirmacion: true }, "publicidad"), true); assert.equal(pasaFiltro({ tema: "curso" }, "publicidad"), false);
// Quien preguntó por el curso y quedó sin que nadie lo siguiera (Hernán, 26 dic 2026).
assert.equal(clasificar([...curso, s("[manual] Hola, te ayudo")], true).retomar, null, "ya le escribió alguien"); assert.equal(clasificar([...curso, e("no gracias"), s("Sin problema")], true).retomar, null, "se despidió"); assert.equal(clasificar([...curso, e("y los cupos?")], true).retomar, null, "falta que conteste el agente"); assert.equal(clasificar(curso, false).retomar, null);
assert.deepEqual([0.5, 1.5, 20, 23.5, 30].map((x) => horasParaRetomar({ retomar: hace(x) }, AH)), [null, 22, 4, 1, 0]); assert.equal(horasParaRetomar({ retomar: hace(5), etiquetas: ["persona"] }, AH), null, "ya figura como que espera");
assert.deepEqual(ordenarBandeja([v("nuevo", 1), v("r5", 5, { retomar: hace(5) }), v("r20", 20, { retomar: hace(20) }), v("viejo", 40, { retomar: hace(40) }), v("espera", 9, esp(9))], AH).map((x) => x.id), ["espera", "r20", "r5", "nuevo", "viejo"]);
// Ordenar y filtrar a mano (Nico, 1 ene 2027).
const tres = [v("viejo", 40), v("espera", 9, esp(9)), v("nuevo", 1)];
assert.deepEqual(ordenarPor(tres, "nuevos", AH).map((x) => x.id), ["nuevo", "espera", "viejo"]); assert.deepEqual(ordenarPor(tres, "antiguos", AH).map((x) => x.id), ["viejo", "espera", "nuevo"]); assert.deepEqual(ordenarPor(tres, "prioridad", AH).map((x) => x.id), ["espera", "nuevo", "viejo"]);
const cli = { ultimo: { direccion: "entrante" as const }, ultimoCliente: hace(3) }, bot = { ultimo: { direccion: "saliente" as const }, ultimoCliente: hace(30), etiquetas: ["persona"], caliente: true };
assert.deepEqual((["todos", "ayuda", "sin_ayuda", "sin_respuesta", "ventana", "cupo"] as const).map((k) => [pasaEstado(cli, k, AH), pasaEstado(bot, k, AH)]), [[true, true], [false, true], [true, false], [true, false], [true, false], [false, true]]);
console.log("bandeja de mensajes: OK");
