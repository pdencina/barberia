// npx tsx scripts/test-agente-menu-propio.ts — botones propios del menú, por negocio.
import assert from "node:assert/strict";
import { botonesValidos, opcionPropia, lineasMenuPropio, filasDesdeTexto } from "../src/lib/agente/menu-propio";
import { textoMenu, esTextoMenu, listaDeMenu, textoDeBoton } from "../src/lib/agente/menu";

const b = botonesValidos([{ titulo: "Cursos de barbería", respuesta: "" }, { titulo: "Fechas y horarios", respuesta: "Lun a sáb 10 a 20" }, { titulo: "Manicure", respuesta: "" }, { titulo: "Cuarto", respuesta: "" }]);
assert.equal(b.length, 3, "máximo 3");
assert.equal(botonesValidos([{ titulo: "x".repeat(25), respuesta: "" }]).length, 0, "título largo no vale");
assert.deepEqual(opcionPropia(1, b), { tipo: "reservar" });
assert.equal((opcionPropia(3, b) as any).boton.titulo, "Fechas y horarios");
assert.deepEqual(opcionPropia(5, b), { tipo: "otras" });
assert.equal(opcionPropia(2, []), null, "sin botones = menú de siempre");

const datos: any = { negocio: { nombre: "Otro negocio", direccion: null, telefono: null, linkReserva: null }, horario: [], servicios: [], botones: b };
const menu = textoMenu(datos, "saludo");
assert.match(menu, /1\. Deseo reservar\.\n2\. Cursos de barbería\n3\. Fechas y horarios\n4\. Manicure\n5\. Otras preguntas\./);
assert.ok(esTextoMenu(menu));
const lista = listaDeMenu(menu);
assert.deepEqual(lista.filas.map((f) => f.title), ["Reservar hora", "Cursos de barbería", "Fechas y horarios", "Manicure", "Otras preguntas"]);
assert.ok(!/\d\. /.test(lista.cuerpo), "la lista no repite los números en el texto");
assert.equal(textoDeBoton("interactive", "p3"), "3");

// Levels sin botones: menú idéntico al de siempre.
const levels = textoMenu({ ...datos, negocio: { ...datos.negocio, linkReserva: "https://www.re-booking.cl/estudiolevels" }, botones: null }, "saludo");
assert.match(levels, /2\. Quiero información del curso\.\n3\. .*\n4\. Otras preguntas\.\n5\. Manicure\./);
assert.equal(listaDeMenu(levels).filas[1].title, "Información del curso");
assert.equal(filasDesdeTexto(lineasMenuPropio(b)).length, 5);
console.log("OK menú propio");
