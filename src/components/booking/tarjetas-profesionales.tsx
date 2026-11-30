"use client";

import { TARJETAS_DEFECTO, textoSobre, type Tarjetas } from "@/lib/diseno-agenda";

// Tarjetas para elegir profesional. Celular: cuadrícula (1 a 3 por fila). PC: carrusel horizontal. La forma, tamaño, colores y etiquetas
// los define el super admin en «Diseño de agenda». Las clases van completas para que Tailwind las incluya.
const FORMA = {
  redondeada: "border rounded-xl md:rounded-2xl",
  recta: "border rounded-none",
  muy_redondeada: "border rounded-3xl md:rounded-[2.5rem]",
  sin_borde: "border border-transparent rounded-2xl",
};
const TAMANO = {
  chica: { tarjeta: "md:w-[8.5rem] md:px-2 md:py-3", foto: "md:h-16 md:w-16", letras: "md:text-base", nombre: "md:text-xs" },
  mediana: { tarjeta: "md:w-[10.5rem] md:px-2.5 md:py-4", foto: "md:h-24 md:w-24", letras: "md:text-2xl", nombre: "md:text-sm" },
  grande: { tarjeta: "md:w-[12.75rem] md:px-3 md:py-6", foto: "md:h-32 md:w-32", letras: "md:text-3xl", nombre: "md:text-base" },
  muy_grande: { tarjeta: "md:w-[17rem] md:px-4 md:py-7", foto: "md:h-44 md:w-44", letras: "md:text-4xl", nombre: "md:text-lg" },
};
const MOVIL = {
  "4": { grilla: "grid-cols-4", tarjeta: "min-w-0 flex-col px-0.5 py-2 text-center", foto: "h-14 w-14 max-w-full", nombre: "text-[11px]", texto: "items-center" },
  "3": { grilla: "grid-cols-3", tarjeta: "flex-col px-1.5 py-2.5 text-center", foto: "h-14 w-14", nombre: "text-xs", texto: "items-center" },
  "2": { grilla: "grid-cols-2", tarjeta: "flex-col px-2 py-4 text-center", foto: "h-24 w-24", nombre: "text-sm", texto: "items-center" },
  "1": { grilla: "grid-cols-1", tarjeta: "flex-row gap-3 px-3 py-2.5 text-left", foto: "h-16 w-16", nombre: "text-sm", texto: "items-start" },
};
const FOTO = { circulo: "rounded-full", redondeada: "rounded-2xl", cuadrada: "rounded-none", retrato: "rounded-lg" };

interface Pro { id: string; name: string; avatar_url: string | null; specialties: string[] | null }

export function TarjetasProfesionales<T extends Pro>({ barbers, config = TARJETAS_DEFECTO, carrusel, onElegir }: {
  barbers: T[]; config?: Tarjetas; carrusel?: React.RefObject<HTMLDivElement>; onElegir: (b: T) => void;
}) {
  const c = config.colores;
  const t = TAMANO[config.tamano], m = MOVIL[config.columnasMovil];
  const retrato = config.foto === "retrato";
  // Retrato: ocupa el ancho de la tarjeta (en la lista de 1 por fila en celular queda como miniatura alta).
  const foto = retrato ? `${config.columnasMovil === "1" ? "h-20 w-16" : "aspect-[4/5] w-full"} md:h-auto md:aspect-[4/5] md:w-full` : `${m.foto} ${t.foto}`;
  const estiloTarjeta: React.CSSProperties = {
    ...(c.tarjeta ? { backgroundColor: c.tarjeta } : {}),
    ...(c.borde && config.forma !== "sin_borde" ? { borderColor: c.borde } : {}),
  };
  const colorNombre = c.nombre || (c.tarjeta ? textoSobre(c.tarjeta) : undefined);
  const claseEtiqueta = c.etiqueta ? "border border-transparent"
    : config.estiloEtiqueta === "solida" ? "border border-transparent bg-brand-blue text-white"
    : config.estiloEtiqueta === "borde" ? "border border-brand-blue text-brand-blue"
    : "border border-transparent bg-brand-blue/10 text-brand-blue";
  const estiloEtiqueta: React.CSSProperties | undefined = !c.etiqueta ? undefined
    : config.estiloEtiqueta === "solida" ? { backgroundColor: c.etiqueta, color: textoSobre(c.etiqueta) }
    : config.estiloEtiqueta === "borde" ? { borderColor: c.etiqueta, color: c.etiqueta }
    : { backgroundColor: `${c.etiqueta}22`, color: c.etiqueta };
  const veEtiquetas = config.etiquetasMovil ? (config.etiquetasPc ? "flex" : "flex md:hidden") : config.etiquetasPc ? "hidden md:flex" : "hidden";
  return (
    <div ref={carrusel} className={`rb-d-grilla grid ${m.grilla} gap-2 md:flex md:snap-x md:snap-mandatory md:gap-3 md:overflow-x-auto md:scroll-smooth md:pb-1 md:[scrollbar-width:none] md:[&::-webkit-scrollbar]:hidden`}>
      {barbers.map((b) => (
        <button key={b.id} type="button" onClick={() => onElegir(b)} style={estiloTarjeta}
          className={`rb-d-tarjeta group flex items-center transition-all hover:shadow-md md:shrink-0 md:snap-start md:flex-col md:justify-start md:gap-0 md:text-center ${m.tarjeta} ${t.tarjeta} ${FORMA[config.forma]} ${config.forma === "sin_borde" ? "" : "border-gray-200 hover:border-brand-blue"}`}>
          {b.avatar_url ? (
            <img src={b.avatar_url} alt={b.name} className={`rb-d-foto shrink-0 border-2 border-gray-100 object-cover transition-colors group-hover:border-brand-blue/50 ${FOTO[config.foto]} ${foto}`} />
          ) : (
            <div className={`rb-d-foto flex shrink-0 items-center justify-center bg-gray-100 text-base font-bold text-brand-gray transition-colors group-hover:bg-brand-blue/10 group-hover:text-brand-blue ${t.letras} ${FOTO[config.foto]} ${foto}`}>
              {b.name.split(" ").map((n) => n[0]).join("").slice(0, 2)}
            </div>
          )}
          <span className={`flex min-w-0 max-w-full flex-col md:items-center ${m.texto}`}>
            <span style={colorNombre ? { color: colorNombre } : undefined} className={`rb-d-nombre mt-1.5 line-clamp-2 font-semibold leading-tight text-brand-dark md:mt-3 ${m.nombre} ${t.nombre}`}>{b.name}</span>
            {!!b.specialties?.length && (
              <span className={`mt-1 max-w-full flex-wrap gap-1 md:justify-center ${config.columnasMovil === "1" ? "justify-start" : "justify-center"} ${veEtiquetas}`}>
                {b.specialties.slice(0, Number(config.cantidadEtiquetas)).map((e) => (
                  <span key={e} style={estiloEtiqueta} className={`max-w-full truncate rounded-full px-2 py-0.5 text-[10px] md:text-xs ${claseEtiqueta}`}>{e}</span>
                ))}
              </span>
            )}
          </span>
        </button>
      ))}
    </div>
  );
}
