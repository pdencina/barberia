"use client";
import { useEffect, useRef } from "react";
import { animarAnoNuevo } from "@/lib/fiesta-canvas";

// Tema de fiestas del tótem (apagado por defecto: Configuración > Tótem). Solo decoración: guirnalda fina, nieve suave y, en el inicio, un árbol.
// Los colores del tema se aplican con data-tema en la raíz (ver /totems-autoatencion/fiestas.css).
export type TemaTotem = "navidad" | "ano_nuevo" | null;

export function Fiestas({ tema }: { tema: TemaTotem }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!tema) return;
    const c = cv.current; if (!c) return;
    const ctx = c.getContext("2d"); if (!ctx) return;
    let raf = 0;
    const ajustar = () => { c.width = window.innerWidth; c.height = window.innerHeight; };
    ajustar(); window.addEventListener("resize", ajustar);
    const reducir = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const n = reducir ? 0 : tema === "ano_nuevo" ? 45 : 22; // pocos copos: es un adorno, no una tormenta
    const color = "255,255,255";
    const copos = tema === "navidad" ? Array.from({ length: n }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 1.6, v: 0.35 + Math.random() * 0.6, d: Math.random() * 6 })) : [];
    const bucle = () => {
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.fillStyle = `rgba(${color},0.4)`;
      for (const f of copos) {
        f.y += (f.v * 0.8) / c.height; // f.y va de 0 a 1: la velocidad es en píxeles por cuadro (caída lenta, unos 25 s) f.d += 0.01; f.x += Math.sin(f.d) * 0.0004;
        if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
        ctx.beginPath(); ctx.arc(f.x * c.width, f.y * c.height, f.r, 0, 7); ctx.fill();
      }
      raf = requestAnimationFrame(bucle);
    };
    const parar = tema === "ano_nuevo" ? animarAnoNuevo(c, ctx, n) : (bucle(), () => cancelAnimationFrame(raf));
    return () => { parar(); window.removeEventListener("resize", ajustar); };
  }, [tema]);
  if (!tema) return null;

  const colores = ["#C8323C", "#E8C872", "#2E7D5B", "#FFFFFF"];
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[5]">
      <canvas ref={cv} className="absolute inset-0 h-full w-full" />
      {tema === "navidad" && <svg className="absolute left-0 right-0 top-0 h-[70px] w-full" viewBox="0 0 1920 90" preserveAspectRatio="none">
        <path d="M0 8 Q 240 78 480 8 T 960 8 T 1440 8 T 1920 8" fill="none" stroke="#3b6b4f" strokeWidth="5" />
        {Array.from({ length: 30 }, (_, i) => { const x = i * 66 + 20; const t = (x % 480) / 480; return <circle key={i} cx={x} cy={8 + Math.sin(Math.PI * t) * 54 + 8} r="7" fill={colores[i % 4]} opacity=".9" />; })}
      </svg>}
    </div>
  );
}

export const textoFiestas = (tema: TemaTotem) => (tema === "navidad" ? "Felices fiestas" : tema === "ano_nuevo" ? "Feliz 2027" : "");
