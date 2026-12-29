// Candado de permisos: corre solo antes de cada publicacion (npm "prebuild"). Si recepcion o un profesional vuelven a
// poder abrir una pantalla privada, o una ruta con montos del negocio deja de exigir administrador, la publicacion FALLA.
// (1 dic 2026: recepcion veia el Dashboard con las ventas.) No quitar ni aflojar sin que lo pida el dueño.
import { readFileSync } from "node:fs";
import ts from "typescript";

const js = ts.transpileModule(readFileSync("src/lib/permissions.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const { canAccessRoute } = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));

const fallas = [];
const privadas = ["/dashboard", "/dashboard/finanzas", "/dashboard/reportes", "/dashboard/comisiones", "/dashboard/arriendo",
  "/dashboard/remuneraciones", "/dashboard/superadmin/tenants", "/dashboard/ocupacion", "/dashboard/demanda", "/dashboard/interesados"];
for (const rol of ["receptionist", "barber", "client"]) for (const r of privadas) if (canAccessRoute(rol, r)) fallas.push(`El rol "${rol}" puede abrir ${r}`);

const soloAdmin = ["dashboard", "dashboard/frecuencia", "dashboard/novedades", "comisiones", "arriendo", "reportes/comparison",
  "reportes/monthly", "reportes/pdf", "profesionales/libro", "profesionales/libro/detalle", "profesionales/libro/liquidacion", "agente/anuncios"];
for (const ruta of soloAdmin) {
  const src = readFileSync(`src/app/api/${ruta}/route.ts`, "utf8");
  const i = src.indexOf("export async function GET");
  const inicio = src.slice(i, i + 700);
  const protegido = /requireRole\(\["admin", "super_admin"\]\)/.test(inicio) || /role !== "admin" && (\w+\.)?role !== "super_admin"/.test(inicio);
  if (i < 0 || !protegido) fallas.push(`/api/${ruta} (GET) no exige administrador`);
}

// Oti inteligente: las herramientas con plata o de administración nunca se entregan a recepción ni a profesionales.
const oti = ts.transpileModule(readFileSync("src/lib/oti/ia/herramientas.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const { herramientasDe } = await import("data:text/javascript;base64," + Buffer.from(oti).toString("base64"));
for (const rol of ["receptionist", "barber", "client"]) for (const h of herramientasDe(rol)) if (["ver_cifras", "ver_notas", "crear_nota", "revisar_reservas"].includes(h.nombre)) fallas.push(`Oti entrega «${h.nombre}» al rol "${rol}"`);

if (fallas.length) {
  console.error("\nCANDADO DE PERMISOS: no se publica.\n- " + fallas.join("\n- ") + "\n");
  process.exit(1);
}
console.log("Candado de permisos: OK");
