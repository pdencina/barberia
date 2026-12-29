// Precios ordenados y mensajes cortos (caso real 29 dic: el botón "Precios" no los mostraba). npx tsx scripts/test-agente-lista-precios.ts
import assert from "node:assert/strict";
import { listaDePrecios, pideListaDePrecios } from "../src/lib/agente/lista-precios";
import { infoGeneral } from "../src/lib/agente/menu";
import { conAmPm } from "../src/lib/hora-ampm";
import { cuerpoConBotones, listaDeHoras } from "../src/lib/agente/reserva-chat";

const s = (nombre: string, precio: number | null) => ({ nombre, precio, duracionMin: 45 });
const levels: any = {
  negocio: { nombre: "Estudio Levels", direccion: "Juan de Dios Malebrán 1889", telefono: null, linkReserva: "https://www.re-booking.cl/estudiolevels/whatsapp" },
  horario: [0, 1, 2, 3, 4, 5, 6].map((dia) => ({ dia, cerrado: false, abre: dia === 0 ? "12:00" : dia === 6 ? "09:00" : "10:00", cierra: dia === 0 ? "18:00" : dia === 6 ? "17:00" : "20:00" })),
  profesionales: ["Nicolás Levels", "Javier García"].map((nombre) => ({ nombre, link: "https://x.cl" })),
  servicios: [s("Solo Cejas ", 1000), s("Solo Cejas ", 1000), s("Solo Cejas Nicolas ", 2000), s("Arreglo de barba simple", 15000), s("Corte de cabello ", 17000), s("Corte de cabello ", 17000), s("Corte + Cejas", 18000), s("Solo corte Nicolas", 18000), s("Corte solo tijeras", 18000), s("Ritual de barba paños calientes.", 18000), s("Corte + Barba simple ", 24000), s("Corte + Barba + Cejas ", 26000), s("Corte + Barba + Cejas Nicolás", 28000), s("Rizos/Ondulación permanentes", 80000), s("Permanente de rizos", 80000), s("Visos", 85000), s("abono curso barbería", 100000), s("Color Global ", 100000), s("Sin precio", null), { ...s("Corte del equipo", 5000), interno: true }],
};
const l = listaDePrecios(levels)!;
assert.equal(l, `*Cortes*
• Corte de cabello: *$17.000*
• Corte + Cejas: *$18.000*
• Corte solo tijeras: *$18.000*

*Corte + barba*
• Corte + Barba simple: *$24.000*
• Corte + Barba + Cejas: *$26.000*

*Barba y cejas*
• Solo Cejas: *$1.000*
• Arreglo de barba simple: *$15.000*
• Ritual de barba paños calientes: *$18.000*

*Color y rizos*
• Rizos/Ondulación permanentes: *$80.000*
• Visos: *$85.000*
• Color Global: *$100.000*

Nicolás Levels tiene precios propios. Pregúntame y te los digo.`);
const info = conAmPm(infoGeneral(levels)!);
assert.ok(info.startsWith(l), "la opción Precios y horarios parte por los precios");
assert.ok(info.endsWith("*Horario*\n• Lunes a viernes: 10:00 AM a 20:00 PM\n• Sábado: 09:00 AM a 17:00 PM\n• Domingo: 12:00 PM a 18:00 PM\n\n*Dirección*\nJuan de Dios Malebrán 1889"), info);
assert.equal(listaDePrecios({ ...levels, servicios: [s("Manicure", 12000), s("Pedicure", 15000), s("Pedicure", 18000)] }), "*Precios*\n• Manicure: *$12.000*\n• Pedicure: desde *$15.000*");
assert.equal(listaDePrecios({ ...levels, servicios: [] }), null);
for (const t of ["Y los precios?", "precios", "Hola, me das los precios porfa", "¿Cuáles son los precios?", "lista de precios", "qué valores tienen", "valores", "me envias la lista de precios por favor", "precios de los cortes"]) assert.ok(pideListaDePrecios(t), t);
for (const t of ["precio del curso", "cuanto vale el corte", "los precios de los visos", "no que el corte vale 17.000?", "qué valor tiene", "precios y horas para mañana"]) assert.ok(!pideListaDePrecios(t), t);

const oferta = (...x: [string, string][]): any => ({ horaExacta: null, opciones: [], sugeridas: x.map(([hora, nombre], i) => ({ id: String(i), nombre, duracionMin: 45, fecha: "2026-12-29", hora })) });
const texto = (...x: [string, string][]) => `Hoy tengo estas horas:\n${x.map(([h, n], i) => `${i + 1}. *${h}* con ${n}`).join("\n")}\n\n¿Cuál te acomoda? Si prefieres otro día, hora o profesional, dímelo.\nO reserva tú aquí: https://x.cl/w`;
const corto = (...x: [string, string][]) => cuerpoConBotones(texto(...x), listaDeHoras(oferta(...x), "2026-12-29")!);
assert.equal(corto(["10:00", "Vicente Espinosa"], ["15:15", "Javier García"], ["20:00", "Javier García"]), "Hoy tengo estas horas:\n\n¿Cuál te acomoda? Si prefieres otro día, hora o profesional, dímelo.");
const iguales: [string, string][] = [["10:00", "Javier García"], ["11:00", "Javier Soto"]];
assert.equal(corto(...iguales), texto(...iguales), "dos con el mismo nombre: se deja la lista con apellidos");
console.log("lista de precios: OK");
