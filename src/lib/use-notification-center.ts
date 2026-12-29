"use client";

import { useEffect, useSyncExternalStore } from "react";

// ¿El negocio activó el centro de avisos? y cuántos avisos sin leer tiene la persona. Se consulta al montar y cada
// 60 s mientras la pestaña está visible. Lo comparten la campanita, el menú y el sonido: UNA sola consulta para todos.
interface Estado { enabled: boolean; unread: number; loaded: boolean }
const VACIO: Estado = { enabled: false, unread: 0, loaded: false };
let estado = VACIO, enCamino: Promise<void> | null = null, otraVez = false, reloj: ReturnType<typeof setInterval> | undefined, sesion = 0;
const oyentes = new Set<() => void>();
const poner = (e: Estado) => {
  if (e.enabled === estado.enabled && e.unread === estado.unread && e.loaded === estado.loaded) return;
  estado = e; oyentes.forEach((f) => f());
};

async function consultar(): Promise<void> {
  const mia = sesion;
  try {
    const r = await fetch("/api/notificaciones?count=1", { cache: "no-store" });
    const d = r.ok ? await r.json() : null;
    if (mia === sesion) poner(d ? { enabled: !!d.enabled, unread: Number(d.unread) || 0, loaded: true } : { ...estado, loaded: true });
  } catch {
    if (mia === sesion) poner({ ...estado, loaded: true });
  }
}
/** Si ya hay una consulta en camino, al terminar se hace una más (algo pudo cambiar después de que salió). */
export function refrescarAvisos(): Promise<void> {
  if (enCamino) { otraVez = true; return enCamino; }
  enCamino = (async () => { do { otraVez = false; await consultar(); } while (otraVez); })().finally(() => { enCamino = null; });
  return enCamino;
}
const alVer = () => { if (document.visibilityState === "visible") void refrescarAvisos(); };
const alCambiar = () => { void refrescarAvisos(); };

function suscribir(f: () => void): () => void {
  oyentes.add(f);
  if (oyentes.size === 1) {
    reloj = setInterval(alVer, 60000);
    document.addEventListener("visibilitychange", alVer);
    window.addEventListener("rb:notifications-changed", alCambiar);
  }
  return () => {
    oyentes.delete(f);
    if (oyentes.size) return;
    // Nadie mira (p. ej. se cerró la sesión): se olvida todo, para no mostrarle a otra persona lo de la anterior.
    clearInterval(reloj); document.removeEventListener("visibilitychange", alVer); window.removeEventListener("rb:notifications-changed", alCambiar);
    estado = VACIO; sesion++;
  };
}

export function useNotificationCenter() {
  const s = useSyncExternalStore(suscribir, () => estado, () => VACIO);
  useEffect(() => { if (!estado.loaded && !enCamino) void refrescarAvisos(); }, []);
  return { ...s, refresh: refrescarAvisos };
}
