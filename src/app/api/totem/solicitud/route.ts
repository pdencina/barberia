import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { negocioDelTotem, normalizarCodigo, soloDiaDelTotem, primerNombre, demasiadosIntentos, ipDe, avisoReciente, registrarAviso } from "@/lib/totem";
import { notify } from "@/lib/notify";

// POST {codigo, tipo: "pago"|"producto", code?, productos?: [{id, cantidad}]}: el cliente pide pagar o llevarse un producto.
// El totem NO cobra todavia: avisa al equipo para que lo cobre (mismo POS de siempre). Los precios los toma el servidor.
export async function POST(req: NextRequest) {
  if (demasiadosIntentos(`solicitud:${ipDe(req)}`, 10)) return NextResponse.json({ error: "Muchos intentos. Espera un momento." }, { status: 429 });
  const supabase = createAdminSupabase();
  const body = await req.json().catch(() => ({}));
  const t = await negocioDelTotem(supabase, body.codigo);
  if (!t) return NextResponse.json({ error: "Totem no disponible" }, { status: 404 });

  let quien = "Un cliente";
  let barberId: string | null = null;
  const code = normalizarCodigo(body.code);
  if (code.length === 5) {
    const { data: a } = await soloDiaDelTotem(supabase.from("appointments").select("barber_id, client:clients(name)").eq("tenant_id", t.id).eq("checkin_code", code)).order("date").limit(1).maybeSingle();
    if (a) { quien = primerNombre((a as any).client?.name) || quien; barberId = (a as any).barber_id || null; }
  }

  const quienClave = code.length === 5 ? code : ipDe(req);
  if (body.tipo === "pago") {
    // Si el mismo cliente ya pidió pagar hace menos de 3 minutos, no se vuelve a avisar al equipo.
    const clave = `pago:${quienClave}`;
    if (await avisoReciente(supabase, t.id, clave, 3)) return NextResponse.json({ ok: true, repetido: true });
    await registrarAviso(supabase, t.id, clave);
    await notify({ tenantId: t.id, kind: "client_arrived", roles: ["admin", "receptionist"], userIds: barberId ? [barberId] : [], title: "Cliente quiere pagar", body: `${quien} pidió pagar desde el tótem.${code.length === 5 && quien === "Un cliente" ? ` No encontró su cita con el código ${code}.` : ""}`, url: "/dashboard/pos", professionalId: barberId }).catch(() => {});
    return NextResponse.json({ ok: true });
  }
  if (body.tipo === "maquina") {
    const clave = `maquina:${ipDe(req)}`;
    if (await avisoReciente(supabase, t.id, clave, 5)) return NextResponse.json({ ok: true, repetido: true });
    await registrarAviso(supabase, t.id, clave);
    await notify({ tenantId: t.id, kind: "client_arrived", roles: ["admin", "receptionist"], userIds: barberId ? [barberId] : [], title: "Un cobro en la máquina no avanza", body: `${quien} lleva un rato intentando pagar con tarjeta en el tótem. Revisa la máquina.`, url: "/dashboard/pos", professionalId: barberId }).catch(() => {});
    return NextResponse.json({ ok: true });
  }
  if (body.tipo === "producto") {
    const pedidos: Array<{ id: string; cantidad: number }> = (Array.isArray(body.productos) ? body.productos : []).slice(0, 10).map((p: any) => ({ id: String(p?.id || ""), cantidad: Math.max(1, Math.min(10, Math.floor(Number(p?.cantidad) || 1))) }));
    if (pedidos.length === 0) return NextResponse.json({ error: "Elige un producto" }, { status: 400 });
    const { data: prods } = await supabase.from("products").select("id, name, price").eq("tenant_id", t.id).eq("active", true).in("id", pedidos.map((p) => p.id));
    const mapa = new Map((prods || []).map((p: any) => [p.id, p]));
    const lineas = pedidos.filter((p) => mapa.has(p.id)).map((p) => `${p.cantidad} x ${(mapa.get(p.id) as any).name}`);
    if (lineas.length === 0) return NextResponse.json({ error: "Producto no disponible" }, { status: 400 });
    const total = pedidos.reduce((s, p) => s + (mapa.has(p.id) ? Number((mapa.get(p.id) as any).price) * p.cantidad : 0), 0);
    // Mismo pedido repetido en menos de 2 minutos: un solo aviso.
    const claveProd = `prod:${quienClave}:${lineas.join("|")}`.slice(0, 200);
    if (await avisoReciente(supabase, t.id, claveProd, 2)) return NextResponse.json({ ok: true, total, repetido: true });
    await registrarAviso(supabase, t.id, claveProd);
    // Quién vendió: el de la cita de hoy (por código) o el que el cliente eligió en la lista.
    let vendedor = "";
    let vendedorId = barberId;
    const elegido = String(body.barberId || "");
    if (!vendedorId && /^[0-9a-f-]{36}$/i.test(elegido)) {
      const { data: b } = await supabase.from("profiles").select("id, name").eq("id", elegido).eq("tenant_id", t.id).eq("role", "barber").maybeSingle();
      if (b) vendedorId = (b as any).id;
    }
    if (vendedorId) { const { data: v } = await supabase.from("profiles").select("name").eq("id", vendedorId).maybeSingle(); vendedor = (v as any)?.name || ""; }
    await notify({ tenantId: t.id, kind: "client_arrived", roles: ["admin", "receptionist"], userIds: vendedorId ? [vendedorId] : [], professionalId: vendedorId, title: "Producto pedido en el tótem", body: `${quien} quiere: ${lineas.join(", ")} ($${total.toLocaleString("es-CL")})${vendedor ? `, vendido por ${vendedor}` : ""}. Cóbraselo en el POS.`, url: "/dashboard/pos" }).catch(() => {});
    return NextResponse.json({ ok: true, total });
  }
  return NextResponse.json({ error: "Solicitud no válida" }, { status: 400 });
}
