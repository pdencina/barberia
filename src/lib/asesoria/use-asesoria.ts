"use client";

import { useEffect, useState } from "react";

// Para el menú del negocio: si la asesoría está disponible y cuántos mensajes hay sin leer. Solo pregunta el administrador.
export function useAsesoria(preguntar: boolean) {
  const [e, setE] = useState({ enabled: false, unread: 0 });
  useEffect(() => {
    if (!preguntar) return;
    const cargar = () => fetch("/api/asesoria/estado", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) setE({ enabled: !!d.enabled, unread: Number(d.unread) || 0 }); }).catch(() => {});
    cargar();
    const t = setInterval(() => { if (document.visibilityState === "visible") cargar(); }, 60_000);
    window.addEventListener("rb:asesoria", cargar);
    return () => { clearInterval(t); window.removeEventListener("rb:asesoria", cargar); };
  }, [preguntar]);
  return e;
}
