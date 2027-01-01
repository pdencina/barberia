"use client";

import { useEffect, useRef } from "react";
import { animarAnoNuevo } from "@/lib/fiesta-canvas";

// «Año Nuevo» de la página de reservas, igual al del tótem: brillo dorado en los bordes, confeti, fuegos y un 2027 muy tenue al fondo.
export function FiestaAnoNuevo({ opacidad, movimiento, contenido, dorado }: { opacidad: number; movimiento: boolean; contenido: boolean; dorado: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = cv.current, ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    let parar = () => {};
    const quieto = !movimiento || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const empezar = () => {
      parar();
      c.width = c.clientWidth; c.height = c.clientHeight;
      if (quieto) return;
      // En fondo claro el blanco no se ve: dorados más oscuros.
      const oscuro = document.documentElement.classList.contains("dark");
      parar = animarAnoNuevo(c, ctx, c.width < 640 ? 28 : 45, oscuro ? undefined : ["176,137,48", "214,170,70", "130,130,145"]);
    };
    empezar(); window.addEventListener("resize", empezar);
    return () => { parar(); window.removeEventListener("resize", empezar); };
  }, [movimiento]);
  const f = opacidad / 55; // 55 % = como viene la época
  return (
    <div aria-hidden="true" className={`pointer-events-none inset-0 overflow-hidden ${contenido ? "absolute" : "fixed -z-10"}`} style={{ boxShadow: "inset 0 0 160px rgba(232, 200, 114, 0.18)" }}>
      {/* Sobre el dorado el texto va oscuro, como en el tótem. */}
      {dorado && !contenido && <style>{`.bg-brand-blue.text-white,.bg-brand-blue .text-white{color:#111!important}`}</style>}
      <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 select-none font-black leading-none tracking-tighter"
        style={{ fontSize: contenido ? 140 : "min(36vw, 520px)", color: "#C9A445", opacity: Math.min(0.3, 0.11 * f) }}>2027</span>
      <canvas ref={cv} className="absolute inset-0 h-full w-full" style={{ opacity: Math.min(1, 0.8 * f) }} />
    </div>
  );
}
