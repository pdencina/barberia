import { accountingColumnsAvailable, fetchMonthTx } from "@/lib/accounting";
import { fetchAbonosRecibidos, sumarAbonos } from "@/lib/abonos-mes";
import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase, resolveTenantForRequest, requireRole } from "@/lib/supabase/server";
import { chileDayBoundsUtc, todayInChile } from "@/lib/utils";

// Reads from the DB and must never be prerendered/baked at build time.
export const dynamic = "force-dynamic";

// GET: Monthly comparison - last 6 months of income/expenses (scoped to the caller's business)
export async function GET(req: NextRequest) {
  // SEGURIDAD: montos de todo el equipo, solo administracion.
  const guard = await requireRole(["admin", "super_admin"]);
  if (!guard.ok) return guard.response;
  const supabase = createAdminSupabase();
  const { searchParams } = new URL(req.url);
  // SEGURIDAD: nunca confiar directo en el tenantId de la URL — resolveTenantForRequest lo
  // reemplaza por el negocio real del usuario logueado salvo que sea super_admin.
  const { tenantId } = await resolveTenantForRequest(searchParams.get("tenantId"));
  // SEGURIDAD: sin sesion valida no hay negocio: antes la consulta salia SIN filtro y devolvia datos de todos los negocios.
  if (!tenantId) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  // Scope every query to the caller's tenant. "ALL" means super_admin (no filter).
  const scoped = (q: any) => (tenantId && tenantId !== "ALL" ? q.eq("tenant_id", tenantId) : q);

  const acc = await accountingColumnsAvailable(supabase);
  const monthNames = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

  // Los 6 meses (ingresos y egresos de cada uno) se piden a la vez; antes eran 12 consultas una tras otra.
  const months = await Promise.all(
    [5, 4, 3, 2, 1, 0].map(async (i) => {
      // Mes calendario de Chile (antes se armaba con la hora del servidor: los límites del mes quedaban corridos 3 horas y,
      // los días 29 a 31, restar meses con setMonth podía repetir o saltarse un mes).
      const [cy, cm] = todayInChile().split("-").map(Number);
      const idx = cy * 12 + (cm - 1) - i;
      const year = Math.floor(idx / 12);
      const month = (idx % 12) + 1;
      const first = `${year}-${String(month).padStart(2, "0")}-01`;
      const last = `${year}-${String(month).padStart(2, "0")}-${String(new Date(Date.UTC(year, month, 0)).getUTCDate()).padStart(2, "0")}`;
      const startDate = chileDayBoundsUtc(first).startUtc;
      const endDate = chileDayBoundsUtc(last).endUtc; // límite superior exclusivo
      const mr = { first, last, startIso: startDate, endIso: endDate };

      const [incomeTx, expenseTx, abonos] = await Promise.all([
        fetchMonthTx(supabase, { select: "total", type: "income", range: mr, scope: scoped, acc }),
        fetchMonthTx(supabase, { select: "total", type: "expense", range: mr, scope: scoped, acc }),
        fetchAbonosRecibidos(supabase, scoped, startDate, endDate), // los abonos son ingreso del mes en que se recibieron
      ]);

      return {
        month,
        year,
        label: `${monthNames[month - 1]} ${year}`,
        income: (incomeTx || []).reduce((s: number, t: any) => s + Number(t.total), 0) + sumarAbonos(abonos),
        expenses: (expenseTx || []).reduce((s: number, t: any) => s + Number(t.total), 0),
      };
    })
  );

  return NextResponse.json(months);
}
