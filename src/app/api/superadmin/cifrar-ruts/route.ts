import { NextResponse } from "next/server";
import { createAdminSupabase, getCurrentUserRoleAndTenant } from "@/lib/supabase/server";
import { cifrarRut, rutCifrado } from "@/lib/rut-cifrado";
import { secretBoxReady } from "@/lib/secret-box";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Cifra los RUT que quedaron en texto (clientes y fichas de trabajadores). Solo super_admin.
// GET = cuántos faltan (no cambia nada). POST = cifra hasta 2.000 por tabla en cada llamada; repetir hasta que queden 0.
const TABLAS = ["clients", "employee_files"] as const;

async function pendientes(sb: any, tabla: string, limite: number) {
  const { data, error } = await sb.from(tabla).select("id, rut").not("rut", "is", null).not("rut", "like", "enc1:%").neq("rut", "").limit(limite);
  if (error) return { filas: [] as any[], error: error.message };
  return { filas: (data || []) as { id: string; rut: string }[], error: null };
}

async function guard() {
  const { role } = await getCurrentUserRoleAndTenant();
  if (role !== "super_admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  if (!secretBoxReady()) return NextResponse.json({ error: "Falta SECRET_BOX_KEY en Vercel" }, { status: 500 });
  return null;
}

export async function GET() {
  const no = await guard(); if (no) return no;
  const sb = createAdminSupabase();
  const out: Record<string, number | string> = {};
  for (const t of TABLAS) {
    const { count, error } = await sb.from(t).select("id", { count: "exact", head: true }).not("rut", "is", null).not("rut", "like", "enc1:%").neq("rut", "");
    out[t] = error ? `error: ${error.message}` : count || 0;
  }
  return NextResponse.json({ pendientes: out });
}

export async function POST() {
  const no = await guard(); if (no) return no;
  const sb = createAdminSupabase();
  const out: Record<string, { cifrados: number; errores: number; error?: string }> = {};
  for (const t of TABLAS) {
    const { filas, error } = await pendientes(sb, t, 2000);
    let cifrados = 0, errores = 0;
    for (const f of filas) {
      const c = cifrarRut(f.rut);
      if (!c || !rutCifrado(c)) { errores++; continue; }
      // Solo si sigue igual (no pisa un cambio hecho mientras tanto).
      const { error: e } = await sb.from(t).update({ rut: c }).eq("id", f.id).eq("rut", f.rut);
      if (e) errores++; else cifrados++;
    }
    out[t] = { cifrados, errores, ...(error ? { error } : {}) };
  }
  return NextResponse.json({ resultado: out });
}
