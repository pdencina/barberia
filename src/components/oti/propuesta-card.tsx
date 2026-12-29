"use client";

// Tarjeta de lo que Oti propone hacer: qué cambia, qué avisos hay y los botones. Nada se hace hasta tocar el botón (o decir que sí en el chat).
export interface PropuestaOti { id: string; titulo: string; detalle: string[]; avisos: string[]; riesgo: "normal" | "alto"; boton: string }
type Estado = "pendiente" | "hecho" | "cancelado" | "deshecho" | "fallo";
const FIN: Record<Estado, string> = { pendiente: "", hecho: "Hecho.", cancelado: "Sin cambios.", deshecho: "Deshecho.", fallo: "No se hizo." };

export function PropuestaCard({ p, estado, seDeshace, ocupado, onAccion }: { p: PropuestaOti; estado: Estado; seDeshace: boolean; ocupado: boolean; onAccion: (a: "confirmar" | "cancelar" | "deshacer") => void }) {
  return (
    <div className="max-w-[92%] space-y-2 rounded-2xl border border-brand-blue/30 bg-white px-3 py-3 text-sm dark:bg-gray-900">
      <p className="font-bold text-brand-dark dark:text-gray-100">{p.titulo}</p>
      <div className="space-y-0.5 text-brand-dark dark:text-gray-200">{p.detalle.map((d, i) => <p key={i}>{d}</p>)}</div>
      {p.avisos.map((a, i) => <p key={i} className="rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">{a}</p>)}
      {estado === "pendiente" ? (
        <div className="flex gap-2">
          <button type="button" disabled={ocupado} onClick={() => onAccion("confirmar")} className={`rounded-xl px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50 ${p.riesgo === "alto" ? "bg-red-600" : "bg-brand-blue"}`}>{p.boton}</button>
          <button type="button" disabled={ocupado} onClick={() => onAccion("cancelar")} className="rounded-xl border border-gray-200 px-3 py-1.5 text-xs font-semibold text-brand-gray disabled:opacity-50 dark:border-gray-700">No</button>
        </div>
      ) : (
        <div className="flex items-center gap-2 text-xs text-brand-gray">
          <span>{FIN[estado]}</span>
          {estado === "hecho" && seDeshace && <button type="button" disabled={ocupado} onClick={() => onAccion("deshacer")} className="rounded-xl border border-brand-blue/40 px-3 py-1 font-semibold text-brand-blue disabled:opacity-50">Deshacer</button>}
        </div>
      )}
    </div>
  );
}
