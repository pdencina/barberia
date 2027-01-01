"use client";

import { FiestaAnoNuevo } from "@/components/booking/fiesta-ano-nuevo";
import { normalizarDiseno, temaPorId, type DisenoAgenda, type TipoForma } from "@/lib/diseno-agenda";

// Decoración detrás de la página de reservas: formas que flotan despacio (diseño clásico, con el color del negocio) o elementos de la época
// elegida por el super admin. Solo decoración: no recibe clics y no se mueve si la persona prefiere menos movimiento.
type Forma = { tipo: TipoForma; color?: string; x: number; y: number; t: number; o: number; dur: number; delay: number; dx: number; dy: number; giro: number };

const FORMAS: Forma[] = [
  { tipo: "circulo", x: 6, y: 9, t: 64, o: 0.28, dur: 34, delay: -6, dx: 26, dy: 34, giro: 40 },
  { tipo: "cuadrado", x: 78, y: 14, t: 34, o: 0.3, dur: 28, delay: -14, dx: -22, dy: 30, giro: -70 },
  { tipo: "triangulo", x: 44, y: 5, t: 46, o: 0.2, dur: 38, delay: -20, dx: 30, dy: 22, giro: 90 },
  { tipo: "asterisco", x: 90, y: 38, t: 52, o: 0.32, dur: 30, delay: -9, dx: -26, dy: -24, giro: 120 },
  { tipo: "cruz", x: 8, y: 46, t: 28, o: 0.4, dur: 26, delay: -3, dx: 22, dy: -30, giro: 90 },
  { tipo: "cuadradoRelleno", x: 70, y: 58, t: 26, o: 0.2, dur: 32, delay: -17, dx: -30, dy: 26, giro: -50 },
  { tipo: "asterisco", x: 12, y: 74, t: 64, o: 0.26, dur: 36, delay: -12, dx: 28, dy: -22, giro: -100 },
  { tipo: "arco", x: 52, y: 84, t: 150, o: 0.32, dur: 40, delay: -24, dx: 34, dy: -14, giro: 14 },
  { tipo: "circulo", x: 88, y: 80, t: 40, o: 0.24, dur: 29, delay: -5, dx: -24, dy: -32, giro: 60 },
  { tipo: "cruz", x: 34, y: 38, t: 22, o: 0.28, dur: 27, delay: -11, dx: 20, dy: 28, giro: 180 },
];

function Dibujo({ tipo }: { tipo: Forma["tipo"] }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (tipo) {
    case "circulo": return <svg viewBox="0 0 80 80" width="100%" height="100%"><circle cx="40" cy="40" r="35" {...p} /></svg>;
    case "cuadrado": return <svg viewBox="0 0 80 80" width="100%" height="100%"><rect x="6" y="6" width="68" height="68" rx="12" {...p} /></svg>;
    case "triangulo": return <svg viewBox="0 0 80 80" width="100%" height="100%"><path d="M40 8 L74 68 L6 68 Z" fill="currentColor" stroke="currentColor" strokeWidth="6" strokeLinejoin="round" /></svg>;
    case "asterisco": return <svg viewBox="0 0 80 80" width="100%" height="100%"><g {...p}><path d="M40 6 V74" /><path d="M6 40 H74" /><path d="M16 16 L64 64" /><path d="M64 16 L16 64" /></g></svg>;
    case "cruz": return <svg viewBox="0 0 80 80" width="100%" height="100%"><g {...p}><path d="M40 12 V68" /><path d="M12 40 H68" /></g></svg>;
    case "arco": return <svg viewBox="0 0 160 50" width="100%" height="100%"><path d="M6 8 Q80 52 154 8" {...p} strokeDasharray="7 9" /></svg>;
    case "cuadradoRelleno": return <svg viewBox="0 0 80 80" width="100%" height="100%"><rect x="8" y="8" width="64" height="64" rx="18" fill="currentColor" /></svg>;
    default: return <svg viewBox="0 0 80 80" width="100%" height="100%">{DE_EPOCA[tipo]}</svg>;
  }
}

const linea = { fill: "none", stroke: "currentColor", strokeWidth: 4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const lleno = { fill: "currentColor" };
const DE_EPOCA: Record<string, React.ReactNode> = {
  copo: <g {...linea} strokeWidth={3.2}>{[0, 60, 120, 180, 240, 300].map((g) => <path key={g} transform={`rotate(${g} 40 40)`} d="M40 40V8M40 18l-8-7M40 18l8-7M40 28l-6-5M40 28l6-5" />)}</g>,
  pino: <g {...lleno}><path d="M40 6 58 28H49L65 48H53L72 66H8L27 48H15L31 28H22Z" /><rect x="35" y="66" width="10" height="10" rx="2" /></g>,
  regalo: <g {...lleno}><path d="M10 28h26v12H10zM44 28h26v12H44zM14 44h22v28H14zM44 44h22v28H44z" /><path d="M40 26C30 26 22 20 26 13s13 1 14 13c1-12 10-20 14-13s-4 13-14 13Z" /></g>,
  esfera: <g><circle cx="40" cy="48" r="26" {...lleno} /><rect x="33" y="14" width="14" height="10" rx="2" {...lleno} /><path d="M40 14V6" {...linea} /><path d="M20 42q20 10 40 0" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="5" strokeLinecap="round" /></g>,
  estrella: <path {...lleno} d="M40 6l9.5 22 23.9 2.2-18 15.9 5.3 23.4L40 57.2 19.3 69.5l5.3-23.4-18-15.9L30.5 28Z" />,
  baston: <g fill="none" strokeLinecap="round"><path d="M30 74V28c0-24 34-24 34 0v6" stroke="currentColor" strokeWidth="12" /><path d="M30 74V28c0-24 34-24 34 0v6" stroke="#fff" strokeWidth="12" strokeDasharray="1 17" strokeOpacity=".8" /></g>,
  campana: <g {...lleno}><path d="M40 8c-14 0-20 12-20 26 0 14-4 20-10 26h60c-6-6-10-12-10-26 0-14-6-26-20-26Z" /><circle cx="40" cy="68" r="7" /></g>,
  corazon: <path {...lleno} d="M40 70C18 54 8 42 8 28a16 16 0 0 1 32-5 16 16 0 0 1 32 5c0 14-10 26-32 42Z" />,
  sol: <g><circle cx="40" cy="40" r="16" {...lleno} /><g {...linea} strokeWidth={5}>{[0, 45, 90, 135, 180, 225, 270, 315].map((g) => <path key={g} transform={`rotate(${g} 40 40)`} d="M40 6v10" />)}</g></g>,
  hoja: <g><path {...lleno} d="M66 10C30 10 12 28 14 52c1 8 6 14 14 14 24 2 40-20 38-56Z" /><path d="M10 72 48 32" {...linea} /></g>,
  flor: <g {...lleno}>{[0, 72, 144, 216, 288].map((g) => <ellipse key={g} transform={`rotate(${g} 40 40)`} cx="40" cy="20" rx="12" ry="17" />)}<circle cx="40" cy="40" r="9" fill="var(--rb-detalle, #FFE08A)" /></g>,
  calabaza: <g><path {...lleno} d="M40 22c20-8 34 4 34 24S60 76 40 70C20 76 6 66 6 46s14-32 34-24Z" /><path d="M40 22c0-8 3-12 10-14" {...linea} strokeWidth={6} /><path d="M22 40l8-6 4 10ZM58 40l-8-6-4 10ZM22 54q18 14 36 0l-8 2-4-4-6 6-6-6-4 4Z" fill="#241405" fillOpacity=".75" /></g>,
  murcielago: <path {...lleno} d="M40 30l5-10 2 12c8-8 20-10 31-4-8 2-12 8-12 16-6-5-11-4-15 2-4-3-7 2-11 12-4-10-7-15-11-12-4-6-9-7-15-2 0-8-4-14-12-16 11-6 23-4 31 4l2-12Z" />,
  volantin: <g><path {...lleno} d="M40 4 66 30 40 58 14 30Z" /><path d="M40 4v54M14 30h52" stroke="#fff" strokeOpacity=".6" strokeWidth="2.5" /><path d="M40 58q12 6 0 12t4 8" {...linea} strokeWidth={2.5} /></g>,
  fuego: <g {...linea}>{[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((g, i) => <path key={g} transform={`rotate(${g} 40 40)`} d={i % 2 ? "M40 24v-8" : "M40 26V6"} />)}</g>,
  gota: <path {...lleno} d="M40 8c12 20 20 30 20 42a20 20 0 0 1-40 0c0-12 8-22 20-42Z" />,
  paraguas: <g><path {...lleno} d="M6 40a34 32 0 0 1 68 0q-8-8-17 0-8-8-17 0-9-8-17 0-9-8-17 0Z" /><path d="M40 40v26c0 10-14 10-14 0" {...linea} /></g>,
};

// Posiciones de los elementos de época: sobre todo en los costados, para no tapar la agenda.
const LUGARES = [[3, 8], [91, 6], [14, 24], [82, 22], [5, 42], [93, 40], [17, 58], [80, 56], [4, 76], [89, 74], [24, 90], [70, 88], [48, 3], [58, 94], [11, 66], [85, 90], [33, 14], [66, 32]];

function deEpoca(piezas: { tipo: TipoForma; color?: string }[]): Forma[] {
  return LUGARES.map(([x, y], i) => {
    const p = piezas[i % piezas.length];
    return { ...p, x, y, t: 30 + ((i * 17) % 40), o: 1 - (i % 4) * 0.08, dur: 24 + ((i * 7) % 18), delay: -((i * 5) % 23), dx: (i % 2 ? -1 : 1) * (14 + (i % 5) * 4), dy: (i % 3 ? 1 : -1) * (16 + (i % 4) * 5), giro: (i % 2 ? -1 : 1) * (8 + (i % 4) * 6) };
  });
}

const DEFECTO: DisenoAgenda = normalizarDiseno(null);

/** `contenido` dibuja la decoración dentro de su caja (vista previa del super admin) en vez de cubrir la pantalla. */
export function FormasFlotantes({ diseno = DEFECTO, contenido = false }: { diseno?: DisenoAgenda; contenido?: boolean }) {
  const tema = temaPorId(diseno.tema);
  if (tema.id === "ano_nuevo") return <FiestaAnoNuevo opacidad={diseno.opacidad} movimiento={diseno.movimiento} contenido={contenido} dorado={!diseno.tarjetas.colores.principal} />;
  const clasico = tema.id === "clasico";
  const formas = clasico ? FORMAS : deEpoca(tema.piezas);
  // «Sin color»: todo en un mismo gris; «Color del negocio»: todo con su color principal. Si no, los colores de la época.
  const unico = diseno.colorAdornos === "plano" ? "#9CA3AF" : diseno.colorAdornos === "negocio" ? "hsl(var(--brand-blue))" : null;
  const pintar = (color?: string) => unico || color || "hsl(var(--brand-blue))";
  // Clásico: 30 % es exactamente el diseño original. En las épocas el porcentaje es la opacidad de cada elemento.
  const opacidad = (o: number) => Math.min(1, clasico ? o * (diseno.opacidad / 30) : o * (diseno.opacidad / 100));
  const caen = tema.cae ? Array.from({ length: 22 }, (_, i) => ({ x: (i * 47 + 3) % 100, t: 9 + ((i * 7) % 13), dur: 14 + ((i * 11) % 16), delay: -((i * 13) % 29), dx: ((i % 5) - 2) * 18 })) : [];
  const colorCae = tema.piezas.find((p) => p.tipo === tema.cae)?.color;
  const css = formas.map((f, i) => `@keyframes rb-flota-${i}{0%{transform:translate3d(0,0,0) rotate(0deg)}50%{transform:translate3d(${f.dx}px,${f.dy}px,0) rotate(${f.giro}deg)}100%{transform:translate3d(0,0,0) rotate(0deg)}}`).join("")
    + caen.map((c, i) => `@keyframes rb-cae-${i}{0%{transform:translate3d(0,0,0) rotate(0deg)}100%{transform:translate3d(${c.dx}px,${contenido ? "380px" : "112vh"},0) rotate(${c.dx * 4}deg)}}`).join("");
  return (
    <div aria-hidden="true" style={unico ? ({ "--rb-detalle": "#fff" } as React.CSSProperties) : undefined} className={`rb-formas pointer-events-none inset-0 overflow-hidden ${contenido ? "absolute" : "fixed -z-10"}`}>
      <style>{css + `.rb-forma{animation-timing-function:ease-in-out;animation-iteration-count:infinite;will-change:transform}.rb-cae{animation-timing-function:linear;animation-iteration-count:infinite;will-change:transform}@media (prefers-reduced-motion:reduce){.rb-forma{animation:none!important}.rb-cae{display:none}}@media (max-width:640px){.rb-forma.rb-solo-grande,.rb-cae.rb-solo-grande{display:none}}`}</style>
      {formas.map((f, i) => (
        <div key={`${tema.id}-${i}`} className={`rb-forma absolute ${i % 3 === 2 ? "rb-solo-grande" : ""}`}
          style={{ left: `${f.x}%`, top: `${f.y}%`, width: f.t, height: f.tipo === "arco" ? f.t / 3.2 : f.t, opacity: opacidad(f.o), color: pintar(f.color), animationName: diseno.movimiento ? `rb-flota-${i}` : "none", animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s` }}>
          <Dibujo tipo={f.tipo} />
        </div>
      ))}
      {diseno.movimiento && caen.map((c, i) => (
        <div key={`cae-${tema.id}-${i}`} className={`rb-cae absolute ${i % 2 ? "rb-solo-grande" : ""}`}
          style={{ left: `${c.x}%`, top: -30, width: c.t, height: c.t, opacity: opacidad(0.85), color: pintar(colorCae), animationName: `rb-cae-${i}`, animationDuration: `${c.dur}s`, animationDelay: `${c.delay}s` }}>
          <Dibujo tipo={tema.cae!} />
        </div>
      ))}
    </div>
  );
}
