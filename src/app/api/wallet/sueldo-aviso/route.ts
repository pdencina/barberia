import { NextResponse } from "next/server";
import { createAdminSupabase, getCurrentUserRoleAndTenant } from "@/lib/supabase/server";
import { sumarMeses } from "@/lib/ganado-mes";

export const dynamic = "force-dynamic";

// Aviso de «tu sueldo ya está disponible». Privado: cada persona ve SOLO lo suyo (el usuario sale de la sesion).
// Ademas deja el monto pagado como sueldo en Mi Billetera / Mis gastos personales, en el mes siguiente al trabajado.
export async function GET() {
  const { userId, tenantId } = await getCurrentUserRoleAndTenant();
  if (!userId) return NextResponse.json({ aviso: null }, { status: 401 });
  const sb = createAdminSupabase();
  const desde = new Date(Date.now() - 30 * 86400000).toISOString();
  const { data, error } = await sb.from("professional_settlements")
    .select("tenant_id, month, amount_paid, paid_at")
    .eq("barber_id", userId).eq("mode", "commission").gt("amount_paid", 0).gte("paid_at", desde)
    .order("paid_at", { ascending: false }).limit(1);
  const pago: any = data?.[0];
  if (error || !pago || (tenantId && tenantId !== "ALL" && pago.tenant_id !== tenantId)) return NextResponse.json({ aviso: null });

  const trabajado = String(pago.month).slice(0, 7);
  const mes = `${sumarMeses(trabajado, 1)}-01`;
  const monto = Math.round(Number(pago.amount_paid));
  let cargado = false;
  const { data: filas, error: errFilas } = await sb.from("personal_budget")
    .select("month, savings_pct, updated_at").eq("user_id", userId).lte("month", mes).order("month", { ascending: false }).limit(1);
  if (!errFilas) {
    const fila: any = filas?.[0];
    const esteMes = fila && String(fila.month).slice(0, 10) === mes ? fila : null;
    // Si la persona corrigio su sueldo DESPUES del pago, se respeta lo suyo.
    if (esteMes && new Date(esteMes.updated_at) >= new Date(pago.paid_at)) cargado = true;
    else {
      const { error: errGuardar } = await sb.from("personal_budget").upsert(
        { user_id: userId, tenant_id: pago.tenant_id, month: mes, salary: monto, savings_pct: Number(fila?.savings_pct ?? 10), updated_at: new Date().toISOString() },
        { onConflict: "user_id,month" });
      cargado = !errGuardar;
    }
  }
  return NextResponse.json({ aviso: { id: `${trabajado}:${pago.paid_at}`, mesTrabajado: trabajado, monto, cargado } });
}
