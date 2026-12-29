// Frases (casi todas reales, dic 2026) que antes terminaban en «lo confirmo con el equipo» y ahora avanzan hacia la reserva o el cupo, sin IA. npx tsx scripts/test-agente-cerrar-ventas.ts
import assert from "node:assert/strict";
import { chat } from "./test-agente-botones";
import { interpretarPedido, posicionElegida } from "../src/lib/agente/pedido-hora";
import { NOMBRES_ESCRITOS } from "../src/lib/agente/botones";
import { sistemaCerebro } from "../src/lib/agente/cerebro";
import { momentoDelCurso } from "../src/lib/agente/curso-cierre";
import { responderPrecioServicio } from "../src/lib/agente/precio-servicio";
import { pideDatosTransferencia } from "../src/lib/agente/transferencia";
import { responderCursoInstagram } from "../src/lib/agente/curso-instagram";

const datos: any = { negocio: {}, servicios: [{ id: "c", nombre: "Corte de cabello", precio: 17000, duracionMin: 45 }, { id: "cb", nombre: "Corte + Barba simple", precio: 24000, duracionMin: 60 }, { id: "cb2", nombre: "Corte + Barba simple", precio: 24000, duracionMin: 60 }, { id: "v", nombre: "Visos", precio: 85000, duracionMin: 180 }], profesionales: [{ id: "p0", nombre: "Javier García" }, { id: "p1", nombre: "Pablo Yañez" }, { id: "p2", nombre: "Enzo Pérez" }] };
const HOY = "2026-12-29", previo: any = { horaExacta: null, opciones: [{ id: "p0", nombre: "Javier García", duracionMin: 45, fecha: HOY, horas: ["13:00"] }, { id: "p1", nombre: "Pablo Yañez", duracionMin: 45, fecha: HOY, horas: ["17:15"] }], sugeridas: [{ id: "p0", hora: "13:00" }, { id: "p1", hora: "17:15" }] };
const horas = (c: ReturnType<typeof chat>) => c.ids().some((x) => x === "r1");

async function main() {
  // 1. Pedir hora con palabras propias muestra horas para tocar, sin avisar a nadie.
  for (const t of ["hola quiero corte y barba para hoy en la tarde", "necesito un corte para mañana", "tienes para corte el viernes?", "hola, me puedo cortar el pelo hoy?", "corte de pelo mañana a las 5", "quiero agendar para mi hijo", "quiero reservar para mi hermano mañana", "hay hora mañana antes de las 11?", "tienen hora después de las 6?"]) {
    const c = chat({ ia: null }); await c.escribe(t); assert.ok(horas(c), `${t} :: ${c.sent.at(-1)}`); assert.equal(c.consultas.length, 0, t);
  }
  assert.match(await chat({ ia: null }).escribe("Que horas mas tienes?"), /Qué te acomoda más/);
  // 2. Lo que ya dijo no se pregunta otra vez: «corte y barba» queda elegido hasta el final.
  { const c = chat({ conocido: true, ia: null }); await c.escribe("corte y barba mañana en la tarde"); const r = await c.escribe("la segunda"); assert.match(r, /Corte \+ Barba simple \(\$24\.000\)[\s\S]*La confirmo/); await c.escribe("si"); assert.equal(c.creadas[0].servicioId, "cb"); assert.equal(c.creadas[0].fecha, "2026-12-30"); }
  // 3. Con horas a la vista: más tarde, después de las 6, otras personas, todas sus horas, la segunda.
  {
    const c = chat({ ia: null }); await c.escribe("quiero reservar"); await c.escribe("tienes mas tarde?"); assert.ok(c.estado().datos.sugeridas.every((s: any) => s.hora > "16:45"));
    const r = await c.escribe("despues de las 6"); assert.deepEqual(c.estado().datos.sugeridas.map((s: any) => s.hora), ["18:00", "19:15"], r);
    const d = chat({ ia: null }); await d.escribe("quiero reservar"); await d.escribe("Y pablo? O enzo?"); assert.deepEqual(Array.from(new Set(d.estado().datos.sugeridas.map((s: any) => s.id))), ["p1", "p2"]); assert.equal(d.consultas.length, 0);
    await d.escribe("Osea javier"); await d.escribe("Que horas tiene?"); assert.equal(d.ids().filter((x) => /^r\d/.test(x)).length, 3, "todas las horas de Javier");
    await d.escribe("algo cerca de las 5"); assert.ok(d.estado().datos.sugeridas.slice(0, 2).some((s: any) => s.hora === "16:45"), "la más cercana queda a la vista"); assert.equal(d.consultas.length, 0);
    const e = chat({ ia: null }); await e.escribe("quiero reservar"); await e.escribe("y mañana temprano?"); await e.escribe("despues de las 6"); assert.equal(e.estado().datos.sugeridas[0].fecha, "2026-12-30", "sigue en el día que estaba viendo");
  }
  // 4. Cambiando su hora, «después de las 6» también busca, y la anterior se reemplaza.
  { const c = chat({ cambiando: true, ia: null }); await c.plantilla("Modificar mi cita"); await c.escribe("despues de las 6"); const r = await c.escribe("la primera"); assert.match(r, /Cambié tu hora/); assert.deepEqual(c.reemplazos, ["reemplazada"]); }
  // 5. Nombre y correo de una vez, y el número del servicio (el «2» abría el curso y se perdía la reserva).
  { const c = chat({ ia: null }); await c.escribe("Javier garcia 16:45"); let r = await c.escribe("ana soto ana@correo.cl"); assert.match(r, /qué servicio quieres/); r = await c.escribe("2"); assert.match(r, /¡Listo, Ana!/); assert.equal(c.creadas[0].servicioId, "cb"); assert.equal(c.creadas[0].hora, "16:45"); }
  { const c = chat({ ia: null, sinBotones: true }); await c.escribe("quiero reservar"); assert.match(await c.escribe("2"), /nombre completo/); }
  assert.match(await chat({ ia: null }).escribe("2"), /CURSO DE BARBER/, "sin reserva en curso, el 2 sigue siendo el curso");
  // 6. Lo que no calza por completo no se adivina.
  for (const t of ["quiero cancelar mi corte de mañana", "tengo hora mañana a las 5", "mi hora es mañana?", "para 2 personas mañana", "corte mañana cuanto sale", "que horario tiene javier", "pablo atiende el martes", "quiero visos mañana", "hoy fui a cortarme y quedó mal", "gracias por el corte de hoy", "llego tarde a mi corte de hoy", "https://x.cl corte mañana"]) assert.equal(interpretarPedido(t, datos, null, HOY), null, t);
  for (const t of ["a las 5", "con pablo a las 5", "la de las 13:00", "si", "gracias"]) assert.equal(interpretarPedido(t, datos, previo, HOY), null, t);
  assert.equal(interpretarPedido("corte y barba mañana", datos, null, HOY)?.servicioId, "cb"); assert.equal(interpretarPedido("después de las 7 y media", datos, previo, HOY)?.rango?.desde, 19 * 60 + 30); assert.equal(interpretarPedido("después de las 9 de la mañana", datos, previo, HOY)?.rango?.desde, 9 * 60);
  assert.equal(posicionElegida("la segunda porfa", 2), 1); assert.equal(posicionElegida("la tercera", 2), null); assert.equal(posicionElegida("la última hora", 2), 1); assert.equal(posicionElegida("la primera vez que voy", 2), null);
  // 7. Precios: «vale», «valor» y «precio» nunca calzaban. Con un enlace pegado no se contesta.
  for (const t of ["cuanto vale corte y barba", "valor corte y barba", "precio de corte y barba", "cuanto cuesta corte y barba"]) assert.match(responderPrecioServicio(t, datos) ?? "", /24\.000/, t);
  assert.equal(responderPrecioServicio("precio de corte y barba https://x.cl", datos), null);
  // 8. Curso: el sí, la duda por el precio, «lo voy a pensar» y «ya pagué».
  {
    const c = chat({ ia: null }); await c.escribe("info del curso"); let r = await c.escribe("ya, quiero"); assert.match(r, /Cómo prefieres pagarlo/); assert.equal(c.consultas.length, 1); r = await c.escribe("con tarjeta"); assert.match(r, /estudiolevels\.cl\/cursos/); assert.deepEqual(c.botones(), ["Prefiero transferir", "Tengo una duda"]);
    r = await c.escribe("está caro"); assert.match(r, /12 cuotas/); assert.ok(!/descuento|%/.test(r)); assert.ok(c.ids().includes("c_cupo")); r = await c.escribe("lo voy a pensar y te aviso"); assert.match(r, /tómate tu tiempo/); assert.ok(!/quedan \d/.test(r)); assert.equal(c.consultas.length, 1, "ninguna de estas molesta al equipo");
    r = await c.escribe("hice la transferencia"); assert.match(r, /comprobante/); assert.match(c.consultas.at(-1)!, /dice que ya pagó/);
    r = await c.escribe("se puede pagar en cuotas?"); assert.ok(c.ids().includes("c_cupo"), "toda respuesta del curso deja el siguiente paso");
    r = await c.escribe("Buena nico necesito mas info precio formas de pago malla"); assert.match(r, /390\.000/); assert.ok(!/RUT/.test(r), "pide información, no la cuenta");
  }
  for (const [t, m] of [["me anoto", "quiere"], ["lo quiero", "quiere"], ["¿cómo lo hago?", "quiere"], ["uf es muy caro para mi", "caro"], ["no me alcanza", "caro"], ["lo converso con mi mama", "pensar"], ["después te aviso", "pensar"], ["ya transferí", "pago"]] as const) assert.equal(momentoDelCurso(t), m, t);
  for (const t of ["quiero saber el precio", "quiero un corte", "no quiero", "transferí por error", "¿cuándo transfiero?", "no he hecho el pago", "con tarjeta", "por qué es tan caro el corte?", "voy atrasado", "quiero cancelar", "todavía no hice la transferencia"]) assert.equal(momentoDelCurso(t), null, t);
  assert.equal(pideDatosTransferencia("cuales son los datos para transferir", true), true);
  // 9. Instagram: lo mismo, con enlaces.
  { const ia = async () => { throw new Error("gastó IA"); }; let r = await responderCursoInstagram("me anoto", ia, "• RUT: 1"); assert.match(r.texto, /abono de \*\$100\.000/); assert.equal(r.avisar, true); r = await responderCursoInstagram("está muy caro", ia); assert.match(r.texto, /12 cuotas/); assert.equal(r.avisar, false); }
  // 10. Fuera del curso: sin presión ni descuentos.
  { const c = chat({ ia: null }); await c.escribe("cuanto sale el corte?"); assert.match(await c.escribe("uy es caro"), /17\.000[\s\S]*24\.000/); assert.match(await c.escribe("lo voy a pensar"), /sin apuro/); assert.equal(c.consultas.length, 0); }
  // 11. Otro negocio: mismas mejoras en horas, y nada del curso.
  { const o = { link: "https://www.re-booking.cl/otro", ia: null }; const c = chat(o); await c.escribe("necesito un corte para mañana"); assert.ok(horas(c)); const d = chat(o); for (const t of ["ya, quiero", "está caro", "lo voy a pensar"]) assert.ok(!/curso|cupo|390|abono/i.test(await d.escribe(t)), t); }
  // 12. Todo esto se cuenta (sin quién ni qué escribió) y si el contador falla, no se nota.
  { const c = chat({ ia: null }); await c.escribe("necesito un corte para mañana"); assert.deepEqual(c.toques, ["e_hora"]); const d = chat({ ia: null }); for (const t of ["info del curso", "está caro", "ya, quiero", "con tarjeta"]) await d.escribe(t); assert.deepEqual(d.toques, ["e_c_caro", "e_c_quiere", "e_c_tarjeta"]); for (const k of [...c.toques, ...d.toques]) assert.ok(NOMBRES_ESCRITOS[k] && /^[a-z0-9_]{1,24}$/.test(k), k); assert.ok(horas(await (async () => { const x = chat({ ia: null, contadorCae: true }); await x.escribe("necesito un corte para mañana"); return x; })())); }
  // 13. El tono lo elige cada negocio; sin elegir, igual que siempre.
  { const x = "contexto"; assert.equal(sistemaCerebro(x, datos), sistemaCerebro(x, datos, "cercano")); assert.match(sistemaCerebro(x, datos), /español de Chile, cercana, breve y clara\. Tienes dos metas/); assert.match(sistemaCerebro(x, datos, "formal"), /trata siempre de usted/); }
  console.log("OK cerrar ventas");
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
