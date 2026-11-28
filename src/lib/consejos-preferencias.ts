"use client";

import { createClient } from "@/lib/supabase/client";
import type { PreferenciasConsejos } from "@/lib/consejos";

// Se guarda en la cuenta (vale en todos sus equipos) y también en este equipo por si no hay conexión.
const LOCAL = "rb_consejos";
const VENTANA_ANTIGUA = "rb_popup_config_dia"; // quien la vio con la versión anterior ya la vio
const local = (): PreferenciasConsejos => {
  try {
    const g = JSON.parse(localStorage.getItem(LOCAL) || "{}");
    return { popupVisto: !!g.popupVisto || !!localStorage.getItem(VENTANA_ANTIGUA), ocultos: Array.isArray(g.ocultos) ? g.ocultos : [] };
  } catch { return { popupVisto: false, ocultos: [] }; }
};

export async function leerPreferencias(): Promise<PreferenciasConsejos> {
  const l = local();
  try {
    const { data } = await createClient().auth.getUser();
    const m: any = data?.user?.user_metadata?.consejos;
    if (m) return { popupVisto: l.popupVisto || !!m.popupVisto, ocultos: Array.isArray(m.ocultos) ? m.ocultos : l.ocultos };
  } catch { /* sin conexión: vale lo de este equipo */ }
  return l;
}

export async function guardarPreferencias(p: PreferenciasConsejos): Promise<void> {
  try { localStorage.setItem(LOCAL, JSON.stringify(p)); } catch { /* sin almacenamiento */ }
  try { await createClient().auth.updateUser({ data: { consejos: p } }); } catch { /* se reintenta la próxima vez que cambie */ }
}
