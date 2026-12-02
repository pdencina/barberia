// Las 100 preguntas del curso, bien y mal escritas: mientras se habla del curso, la conversación no debe salir a "agendar horas" ni quedar sin entender.
import assert from "node:assert/strict";
import { senalCurso, enConversacionDeCurso } from "../src/lib/agente/curso";
import { PREGUNTAS_CURSO, variaciones } from "./preguntas-curso-100";

const fallas: string[] = [];
PREGUNTAS_CURSO.forEach((q, i) => {
  for (const v of [q, ...variaciones(q, i)]) {
    // 1) Ya conversando del curso: ninguna variación puede sacar al cliente del curso.
    if (!enConversacionDeCurso(["info del curso", v])) fallas.push(`SALE del curso: "${v}"`);
  }
});
// 2) Como primer mensaje, las que nombran el curso o la inscripción deben entrar al modo curso aun con faltas.
PREGUNTAS_CURSO.forEach((q, i) => {
  if (!/curso|inscrib/i.test(q)) return;
  for (const v of variaciones(q, i)) if (senalCurso(v) !== "curso") fallas.push(`NO entra al curso: "${v}"`);
});
console.log(`${fallas.length} fallas en ${PREGUNTAS_CURSO.length} preguntas x 7 formas`);
fallas.slice(0, 60).forEach((f) => console.log(f));
// Faltas típicas de la palabra curso e inscribirse, y palabras parecidas que NO deben entrar al curso.
for (const t of ["info del cuso", "cuanto cuesta el curzo", "kiero el kurso", "ke cursos tienen", "como me inscrivo", "quiero isncribirme"]) assert.equal(senalCurso(t), "curso", t);
for (const t of ["quiero cortarme el pelo", "mi cuota del mes", "tienen hora hoy", "el cursor no se mueve", "una cura para el pelo"]) assert.notEqual(senalCurso(t), "curso", t);
import { quiereInscribirse } from "../src/lib/agente/curso";
for (const t of ["quiero inscrbiirme", "como me inskribo", "kiero isncribirme", "donde abono", "quiero reservar mi cupo"]) assert.equal(quiereInscribirse(t), true, t);
assert.equal(PREGUNTAS_CURSO.length, 100);
assert.equal(fallas.length, 0);
console.log("OK curso-100: todas las variaciones se quedan o entran al curso.");
