import { NextRequest, NextResponse } from "next/server";
import { clavePdv, maquinaConToken } from "@/lib/mp-terminal-servidor";

export const dynamic = "force-dynamic";

// POST { terminalId, tenantId }: le pide a Mercado Pago dejar la máquina en modo Punto de Venta (PDV). Solo administrador del negocio.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({} as any));
  const m = await maquinaConToken(body.terminalId, body.tenantId);
  if (!m.ok) return m.response || NextResponse.json({ error: m.error }, { status: m.status });

  const r = await fetch("https://api.mercadopago.com/terminals/v1/setup", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${m.token}` },
    body: JSON.stringify({ terminals: [{ id: m.deviceId, operating_mode: "PDV" }] }),
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  if (!r) return NextResponse.json({ error: "Mercado Pago no respondió. Intenta de nuevo en un minuto." }, { status: 502 });
  const d = await r.json().catch(() => ({} as any));
  if (!r.ok) {
    console.error("[terminal/activar]", r.status, JSON.stringify(d).slice(0, 400));
    const detalle = d?.errors?.[0]?.message || d?.message || d?.error || "";
    const explica = r.status === 412 ? "Ya hay otra máquina en modo Punto de Venta en la misma caja de Mercado Pago. Asígnale a esta otra caja y reintenta."
      : r.status === 401 || r.status === 403 ? "Mercado Pago rechazó el Access Token. Revisa que sea el de producción de la cuenta dueña de la máquina."
      : r.status === 404 || r.status === 400 ? "Mercado Pago no encontró la máquina. Revisa el número de serie y que esté vinculada a esa misma cuenta."
      : "Mercado Pago no aceptó el cambio.";
    return NextResponse.json({ error: `${explica}${detalle ? ` (${detalle})` : ""}` }, { status: 400 });
  }
  await m.sb.from("platform_settings").upsert({ key: clavePdv(m.terminalId), value: { activado: new Date().toISOString() }, updated_at: new Date().toISOString() }, { onConflict: "key" });
  return NextResponse.json({ ok: true });
}
