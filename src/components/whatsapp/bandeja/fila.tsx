"use client";

import { memo } from "react";
import { Megaphone } from "lucide-react";
import { horasParaRetomar } from "@/lib/agente/bandeja";
import { CanalIcono } from "@/components/canal-icono";
import { contactoConv, ETIQUETAS, hace, nombreConv, type Conv } from "./comun";

interface Props {
  c: Conv; elegida: boolean; ocupada: boolean; tieneCurso: boolean; resultado: { texto: string; ok: boolean } | null;
  /** Cambia una vez por minuto, para que «hace 5 min» avance. */
  minuto: number;
  onAbrir: (c: Conv) => void; /** El cursor se posó en la fila (o salió, con null): se adelanta la carga. */
  onAnticipar: (c: Conv | null) => void; onEjecutar: (c: Conv, tipo: "cerrar" | "redisparar") => void;
}

/** Una conversación de la lista. Solo se vuelve a dibujar si cambió esa conversación. */
export const FilaConv = memo(function FilaConv({ c, elegida, ocupada, tieneCurso, resultado, onAbrir, onAnticipar, onEjecutar }: Props) {
  return (
      <div>
      <button onClick={() => onAbrir(c)} onPointerEnter={(e) => { if (e.pointerType === "mouse") onAnticipar(c); }} onPointerLeave={() => onAnticipar(null)} className={`w-full rounded-xl border px-3 py-2.5 text-left active:bg-brand-blue/5 lg:py-2 ${elegida ? "border-brand-blue bg-brand-blue/5" : "border-gray-100 hover:border-brand-blue/40 dark:border-white/10"}`}>
        <div className="flex items-baseline justify-between gap-2"><span className="flex min-w-0 items-center gap-1.5"><CanalIcono canal={c.canal ?? "whatsapp"} className="h-4 w-4 flex-shrink-0" /><span className="truncate text-sm font-semibold text-brand-dark">{nombreConv(c)}</span></span><span className="flex-shrink-0 text-[11px] text-brand-gray">{hace(c.ultimo.created_at)}</span></div>
        {c.cliente && <p className="text-[11px] text-brand-gray">{contactoConv(c)}</p>}
        {c.etiquetas?.includes("persona") && c.espera
          ? <p className="mt-0.5 line-clamp-2 text-xs text-brand-dark">{c.espera.urgente ? "🚨 " : ""}{c.espera.motivo}</p>
          : <p className="mt-0.5 truncate text-xs text-brand-gray">{c.ultimo.direccion === "saliente" ? "🤖 " : ""}{c.ultimo.texto}</p>}
        {(c.publicidad || c.tema || (c.etiquetas && c.etiquetas.length > 0)) && <div className="mt-1 flex flex-wrap gap-1">{c.caliente && <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-semibold text-orange-800">🔥 Quiere su cupo</span>}{(() => { const h = horasParaRetomar(c); return h === null ? null : <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${h > 0 ? "bg-amber-100 text-amber-900" : "bg-gray-100 text-brand-gray"}`}>{h > 0 ? `Escríbele: quedan ${h} h` : "Quedó sin seguimiento"}</span>; })()}{c.publicidad && <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-semibold text-violet-800"><Megaphone className="h-3 w-3 flex-shrink-0" /><span className="truncate">{c.publicidad.tipo === "anuncio" ? "Anuncio" : "Publicación"}</span></span>}{c.tema && !c.caliente && tieneCurso && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-brand-gray">{c.tema === "curso" ? "Curso" : "Cita"}</span>}{ETIQUETAS.filter((e) => c.etiquetas?.includes(e.clave) && (e.clave === "persona" || e.clave === "confuso")).map((e) => <span key={e.clave} className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${e.color}`}>{e.clave === "persona" && c.espera ? `Te espera ${hace(c.espera.desde)}` : e.corto}</span>)}</div>}
      </button>
      {(c.porConfirmar || c.etiquetas?.includes("persona")) && (
        <div className="flex flex-wrap justify-end gap-2 px-1 pt-1">
          {c.porConfirmar && <button disabled={ocupada} onClick={() => onEjecutar(c, "redisparar")} className="rounded-lg border border-brand-blue/40 px-3 py-1 text-xs font-semibold text-brand-blue hover:bg-brand-blue/5 disabled:opacity-50">Re-disparar</button>}
          {c.etiquetas?.includes("persona") && <button disabled={ocupada} onClick={() => onEjecutar(c, "cerrar")} className="rounded-lg border border-gray-200 px-3 py-1 text-xs font-semibold text-brand-dark hover:border-brand-blue/50 disabled:opacity-50">Cerrar caso</button>}
        </div>
      )}
      {resultado && <p role="status" className={`px-2 pt-1 text-right text-xs ${resultado.ok ? "text-emerald-700" : "text-red-600"}`}>{resultado.texto}</p>}
      </div>
  );
});
