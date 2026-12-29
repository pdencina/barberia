// Une todo con la base, la IA y las rutas reales. Solo servidor.
import { NextRequest } from "next/server";
import { publicAvailability } from "@/lib/public-availability";
import { ahoraChile } from "@/lib/agente/disponibilidad";
import { lineaError } from "@/lib/agente/ia-cache";
import { POST as crearCita } from "@/app/api/appointments/route";
import { PATCH as cambiarCita } from "@/app/api/appointments/[id]/route";
import { POST as crearCliente } from "@/app/api/clients/route";
import { POST as crearBloqueo, DELETE as borrarBloqueo } from "@/app/api/barber/blocks/route";
import { POST as cambiarDiaExtra } from "@/app/api/oti/dia-extra/route";
import { POST as crearNota, DELETE as borrarNota } from "@/app/api/notas/route";
import { Boveda } from "./tapar";
import { Refs, cargarNegocio, type Ctx } from "./contexto";
import { herramientasDe, paraElModelo, type RolOti } from "./herramientas";
import { leer } from "./lecturas";
import { proponer } from "./propuestas";
import { conversar, momento, sistemaOti, type Respuesta, type Turno } from "./motor";
import { anotarTokensOti } from "./uso";
import type { Llamada, Rutas } from "./acciones";

// Modelo propio (no el del agente de WhatsApp): así el costo de Oti es predecible.
export const MODELO_OTI = process.env.OTI_IA_MODELO?.trim() || "claude-haiku-5-5";
export const hayLlave = () => !!process.env.ANTHROPIC_API_KEY;

const interna = (f: (req: NextRequest) => Promise<Response>): Llamada => async (metodo, url, cuerpo) => {
  const res = await f(new NextRequest(`https://interno.invalid${url}`, { method: metodo, ...(cuerpo !== undefined ? { body: JSON.stringify(cuerpo), headers: { "Content-Type": "application/json" } } : {}) }));
  return { status: res.status, d: await res.json().catch(() => ({})) };
};
const segun = (m: Record<string, (req: NextRequest) => Promise<Response>>): Llamada => (metodo, url, cuerpo) => interna(m[metodo])(metodo, url, cuerpo);
/** Las mismas rutas que usan las pantallas: cada una vuelve a revisar la sesión. */
export const rutasReales: Rutas = {
  citas: interna(crearCita), cita: (id) => interna((r) => cambiarCita(r, { params: { id } })), clientes: interna(crearCliente),
  bloqueos: segun({ POST: crearBloqueo, DELETE: borrarBloqueo }), diaExtra: interna(cambiarDiaExtra), notas: segun({ POST: crearNota, DELETE: borrarNota }),
};

const libresDe = (tenantId: string): Ctx["libres"] => async (barberId, fecha, duracion, excepto) => {
  const res = await publicAvailability(new NextRequest(`https://interno.invalid/api/public/availability?barberId=${barberId}&date=${fecha}&duration=${duracion}`), excepto ? { appointmentId: excepto, tenantId } : undefined);
  if (!res.ok) throw new Error("Disponibilidad no disponible");
  const j: any = await res.json();
  return { horas: (j.slots || []).map((s: string) => s.slice(11, 16)), motivo: j.vacation ? "vacaciones" : j.blocked ? "bloqueado" : j.closed ? "cerrado" : j.outOfWindow ? "fuera_de_plazo" : null };
};

function modelo(sb: any, tenantId: string, sistema: string, tools: any[]) {
  const limite = Date.now() + 50_000;
  return async (mensajes: any[]): Promise<any | null> => {
    const pedir = () => fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", headers: { "x-api-key": process.env.ANTHROPIC_API_KEY as string, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: MODELO_OTI, max_tokens: 4000, thinking: { type: "adaptive" }, output_config: { effort: "medium" }, tools, system: [{ type: "text", text: sistema, cache_control: { type: "ephemeral" } }], messages: mensajes }),
      signal: AbortSignal.timeout(Math.max(1000, limite - Date.now())),
    });
    try {
      if (limite - Date.now() < 3000) return null;
      let res = await pedir();
      if ((res.status === 429 || res.status >= 500) && limite - Date.now() > 8000) { await new Promise((r) => setTimeout(r, 800)); res = await pedir(); }
      if (!res.ok) { console.error(lineaError("oti", res.status, await res.text().catch(() => ""))); return null; }
      const j = await res.json();
      await anotarTokensOti(sb, tenantId, j);
      return j;
    } catch (e: any) { console.error("[oti ia] modelo:", e?.name || "error"); return null; }
  };
}

const ROL: Record<RolOti, string> = { super_admin: "administración de re-booking", admin: "administrador", receptionist: "recepción", barber: "profesional" };

export async function preguntarAOti(p: { sb: any; tenantId: string; userId: string; rol: RolOti; texto: string; historial: Turno[] }): Promise<Respuesta | null> {
  const { sb, tenantId, userId, rol } = p;
  const [negocio, t, yo] = await Promise.all([cargarNegocio(sb, tenantId), sb.from("tenants").select("name").eq("id", tenantId).maybeSingle(), sb.from("profiles").select("name").eq("id", userId).maybeSingle()]);
  const ahora = ahoraChile(Date.now()), boveda = new Boveda();
  const c: Ctx = { sb, tenantId, userId, rol, hoy: ahora.fecha, ahoraMin: ahora.minutos, ...negocio, refs: new Refs(), boveda, libres: libresDe(tenantId) };
  const hs = herramientasDe(rol);
  const sistema = sistemaOti({ negocio: t.data?.name || "el negocio", rol: ROL[rol], equipo: c.equipo.filter((m) => m.atiende).map((m) => m.nombre), servicios: c.servicios.slice(0, 120).map((s) => `${s.nombre} ($${s.precio}, ${s.duracion} min)`), puedeCifras: rol === "admin" || rol === "super_admin" });
  return conversar({
    texto: p.texto, historial: p.historial, momento: momento(c.hoy, c.ahoraMin, String(yo.data?.name || ROL[rol]).slice(0, 60)), herramientas: hs,
    uso: { lee: (n, e) => leer(c, n, e), propone: (n, e) => proponer(c, n, e) },
    llamar: modelo(sb, tenantId, sistema, paraElModelo(hs)), tapar: (x) => boveda.tapar(x), destapar: (x) => boveda.destapar(x),
  });
}
