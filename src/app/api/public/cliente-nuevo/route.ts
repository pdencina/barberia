import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { personaConocida } from "@/lib/cliente-existente";
import { esUuid } from "@/lib/diseno-agenda";

// ¿Hay que preguntarle «¿Cómo nos conociste?» a esta persona? Solo si es realmente nueva (ninguna ficha del negocio con su celular o correo).
// Responde únicamente sí/no. Para que no sirva de buscador de clientes, tiene tope por IP y negocio y no devuelve ningún dato de la ficha.
export const dynamic = "force-dynamic";
const visitas = new Map<string, { n: number; desde: number }>();

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const tenantId = q.get("tenantId");
  const phone = q.get("phone") || "";
  const email = q.get("email") || "";
  if (!esUuid(tenantId)) return NextResponse.json({ preguntar: true });
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "x";
  const clave = `${ip}|${tenantId}`; const ahora = Date.now(); const v = visitas.get(clave);
  if (!v || ahora - v.desde > 10 * 60_000) visitas.set(clave, { n: 1, desde: ahora });
  else if (++v.n > 12) return NextResponse.json({ preguntar: true }); // pasado el tope se sigue preguntando: el servidor igual filtra al guardar
  try {
    const conocida = await personaConocida(createAdminSupabase(), tenantId, { phone, email });
    return NextResponse.json({ preguntar: !conocida });
  } catch {
    return NextResponse.json({ preguntar: true });
  }
}
