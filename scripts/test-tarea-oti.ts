import { armarTareaOti, limpiarParaTarea } from "../src/lib/agente/tarea-oti";
let fallos = 0; const ok = (c: boolean, n: string) => { if (!c) { fallos++; console.error("FALLA", n); } };
const t = armarTareaOti("El cliente +56 9 2808 4485 escribió a juan@correo.cl y pidió el video https://x.cl/a?id=9", "Responder el video");
ok(!!t && !/2808|juan@|x\.cl/.test(t!.titulo + t!.cuerpo), "sin datos personales");
ok(!!t && t.titulo.startsWith("OTI: ") && t.cuerpo.includes("No hagas merge"), "título e instrucciones");
ok(armarTareaOti("corto", "x") === null && armarTareaOti(null, null) === null, "problema vacío");
ok(limpiarParaTarea("a".repeat(2000)).length === 600, "largo máximo");
console.log(fallos ? `${fallos} fallas` : "OK tarea OTI"); process.exit(fallos ? 1 : 0);
