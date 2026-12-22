import { NextResponse } from "next/server";
import { exigirNegocio } from "@/lib/asesoria/servidor";

export const dynamic = "force-dynamic";

// Para el menú: ¿se muestra la asesoría? y cuántos mensajes hay sin leer. Quien no la tiene recibe "apagada", no un error.
export async function GET() {
  const g = await exigirNegocio();
  if (!g.ok) return NextResponse.json({ enabled: false, unread: 0 });
  const { data } = await g.db.from("advisory_cases").select("tenant_unread").eq("tenant_id", g.tenantId).gt("tenant_unread", 0);
  return NextResponse.json({ enabled: true, unread: (data || []).reduce((s: number, c: any) => s + c.tenant_unread, 0) });
}
