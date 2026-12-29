"use client";
import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Panel } from "@/components/ui/premium";

type Boton = { titulo: string; respuesta: string };
const MAX = 3, MAX_TITULO = 24;

// Menú de WhatsApp de este negocio: "Reservar hora" y "Otras preguntas" van siempre; en medio, hasta 3 botones propios.
export default function Botones() {
  const [botones, setBotones] = useState<Boton[]>([]);
  const [estado, setEstado] = useState<{ ok: boolean; t: string } | null>(null);
  const [cargado, setCargado] = useState(false);
  const [sugeridos, setSugeridos] = useState<string[]>([]);
  useEffect(() => {
    fetch("/api/agente/botones", { cache: "no-store" }).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setEstado({ ok: false, t: j.error || "No se pudo cargar" });
      else { setBotones(j.botones ?? []); if (!j.conectado) setEstado({ ok: false, t: "Este negocio todavía no tiene su WhatsApp conectado." }); }
      setCargado(true);
    });
    // Botones que suelen servir en el rubro. Quien ya tiene el menú con curso no los necesita: agregar uno se lo cambiaría.
    fetch("/api/agente/activacion", { cache: "no-store" }).then(async (r) => { const j = await r.json().catch(() => ({})); if (r.ok && !j.tieneCurso) setSugeridos(j.botonesSugeridos ?? []); }).catch(() => {});
  }, []);
  const libres = sugeridos.filter((s) => !botones.some((b) => b.titulo.trim().toLowerCase() === s.toLowerCase()));
  const sinRespuesta = botones.filter((b) => b.titulo.trim() && !b.respuesta.trim() && !/^(?:precios|horarios|informaci[oó]n)/i.test(b.titulo.trim()));
  const cambiar = (i: number, k: keyof Boton, v: string) => setBotones((b) => b.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const guardar = async () => {
    setEstado(null);
    const r = await fetch("/api/agente/botones", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ botones }) });
    const j = await r.json().catch(() => ({}));
    setEstado(r.ok ? { ok: true, t: botones.length ? "Guardado. Tus clientes ya ven este menú." : "Guardado. Volviste al menú de siempre." } : { ok: false, t: j.error || "No se pudo guardar" });
  };
  if (!cargado) return null;
  const fila = "rounded-lg border border-gray-200 px-3 py-2 text-sm dark:border-white/10 dark:bg-transparent";
  return (
    <Panel title="Botones del menú" subtitle="Lo primero que ve tu cliente al escribir. «Reservar hora» y «Otras preguntas» van siempre. En medio puedes poner hasta 3 botones tuyos. Sin botones, se usa el menú de siempre.">
      <div className="space-y-3">
        <div className={`${fila} text-brand-gray`}>1. Reservar hora</div>
        {botones.map((b, i) => (
          <div key={i} className="space-y-2 rounded-lg border border-brand-blue/30 p-3">
            <div className="flex gap-2">
              <span className="pt-2 text-sm font-semibold">{i + 2}.</span>
              <input className={`${fila} flex-1`} maxLength={MAX_TITULO} placeholder="Nombre del botón (ej: Cursos de barbería)" value={b.titulo} onChange={(e) => cambiar(i, "titulo", e.target.value)} />
              <button onClick={() => setBotones((x) => x.filter((_, j) => j !== i))} className="text-red-500" aria-label="Quitar"><Trash2 size={16} /></button>
            </div>
            <textarea className={`${fila} w-full`} rows={3} maxLength={1000} placeholder="Qué responde (opcional). Vacío = el agente responde con lo que sabe de tu negocio." value={b.respuesta} onChange={(e) => cambiar(i, "respuesta", e.target.value)} />
          </div>
        ))}
        {botones.length < MAX && (
          <button onClick={() => setBotones((b) => [...b, { titulo: "", respuesta: "" }])} className="flex items-center gap-1 text-sm font-semibold text-brand-blue"><Plus size={16} /> Agregar botón ({botones.length}/{MAX})</button>
        )}
        {botones.length < MAX && libres.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs"><span className="text-brand-gray">Suelen servir en tu rubro:</span>
            {libres.map((s) => <button key={s} onClick={() => setBotones((b) => [...b, { titulo: s, respuesta: "" }])} className="rounded-full border border-brand-blue/40 px-3 py-1 font-semibold text-brand-blue hover:bg-brand-blue/5">+ {s}</button>)}
          </div>
        )}
        {sinRespuesta.length > 0 && <p className="text-xs text-amber-700">Escribe qué responde «{sinRespuesta[0].titulo.trim()}». Si lo dejas vacío y el agente no tiene ese dato, te avisará a ti.</p>}
        <div className={`${fila} text-brand-gray`}>{botones.length + 2}. Otras preguntas</div>
        <button onClick={guardar} className="rounded-full bg-brand-blue px-4 py-1.5 text-sm font-semibold text-white">Guardar botones</button>
        {estado && <p className={`text-sm ${estado.ok ? "text-green-600" : "text-red-500"}`}>{estado.t}</p>}
      </div>
    </Panel>
  );
}
