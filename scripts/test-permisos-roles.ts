import { canAccessRoute } from "../src/lib/permissions";
import { ROLE_MENU_ACCESS, resolveTabs } from "../src/lib/mobile-tabs";
let bad = 0;
const ok = (n: string, c: boolean) => { if (!c) { bad++; console.log("FALLA", n); } };
const privadas = ["/dashboard", "/dashboard/finanzas", "/dashboard/reportes", "/dashboard/comisiones", "/dashboard/arriendo", "/dashboard/remuneraciones", "/dashboard/superadmin/tenants", "/dashboard/ocupacion", "/dashboard/demanda"];
for (const rol of ["receptionist", "barber"] as const) {
  for (const r of privadas) ok(`${rol} NO abre ${r}`, !canAccessRoute(rol, r));
  for (const r of ROLE_MENU_ACCESS[rol]) ok(`${rol} abre lo de su menu ${r}`, canAccessRoute(rol, r));
  const plan = { hasPlanFeature: () => true, plan: "pro" };
  for (const t of resolveTabs(rol, null, plan)) ok(`${rol} atajo ${t.href}`, canAccessRoute(rol, t.href));
}
ok("admin abre el inicio", canAccessRoute("admin", "/dashboard"));
console.log(bad ? `${bad} fallas` : "OK permisos por rol");
process.exit(bad ? 1 : 0);
