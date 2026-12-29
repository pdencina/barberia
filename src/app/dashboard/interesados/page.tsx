"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Users } from "lucide-react";
import { PageHeader, Panel } from "@/components/ui/premium";
import AnunciosPanel from "./anuncios-panel";
import EnvioMasivoPanel from "./envio-masivo-panel";

type Estado = "nuevo" | "contactado" | "descartado";
interface Fila { id: string; telefono: string; origen: string | null; primer_mensaje: string | null; tema: string; mensajes: number; primera_vez: string; ultima_vez: string; estado: Estado; acepta_promociones: boolean; no_contactar: boolean; notas: string | null; cliente: string | null }
const TEMAS: Record<string, string> = { curso: "Curso", barberia: "Barbería", otro: "Otro" };
const bonito = (t: string) => { const d = t.replace(/\D/g, ""); return d.startsWith("56") && d.length === 11 ? `+56 ${d[2]} ${d.slice(3, 7)} ${d.slice(7)}` : `+${d}`; };
const fecha = (iso: string) => new Date(iso).toLocaleString("es-CL", { timeZone: "America/Santiago", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export default function InteresadosPage() {
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [error, setError] = useState("");
  const [tema, setTema] = useState("");
  const [estado, setEstado] = useState("");
  const [buscar, setBuscar] = useState("");

  const cargar = useCallback(async () => {
    const r = await fetch("/api/agente/interesados", { cache: "no-store" }); const j = await r.json().catch(() => ({}));
    if (!r.ok) { setError(j.error ?? "No se pudo cargar"); return; }
    setError(""); setFilas(j.interesados ?? []);
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  async function cambiar(f: Fila, c: Partial<Pick<Fila, "estado" | "acepta_promociones" | "no_contactar">> & { notas?: string }) {
    const r = await fetch("/api/agente/interesados", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: f.id, ...c }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setError(j.error ?? "No se pudo guardar"); return; }
    setError(""); setFilas((l) => l && l.map((x) => (x.id === f.id ? { ...x, ...c, ...(c.no_contactar ? { acepta_promociones: false } : {}) } as Fila : x)));
  }
  const visibles = (filas ?? []).filter((f) => (!tema || f.tema === tema) && (!estado || f.estado === estado) && (!buscar.trim() || `${f.telefono} ${f.cliente ?? ""} ${f.primer_mensaje ?? ""}`.toLowerCase().includes(buscar.trim().toLowerCase())));
  const selec = "rounded-xl border border-gray-200 px-3 py-1.5 text-sm";

  return (
    <div className="space-y-4">
      <PageHeader title="Interesados" subtitle="Todas las personas que escribieron por WhatsApp, aunque no hayan reservado. Esta lista no se borra sola." />
      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      <AnunciosPanel />
      <EnvioMasivoPanel />
      <Panel title={`${filas?.length ?? 0} personas`} subtitle="Para escribirles promociones, deben haberte dado permiso (marca «Acepta promociones»). Quien pidió no ser contactado queda excluido.">
        <div className="flex flex-wrap items-center gap-2">
          <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar número, nombre o mensaje…" className={`${selec} min-w-[14rem] flex-1`} />
          <select value={tema} onChange={(e) => setTema(e.target.value)} className={selec}><option value="">Todos los temas</option>{Object.entries(TEMAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <select value={estado} onChange={(e) => setEstado(e.target.value)} className={selec}><option value="">Todos los estados</option><option value="nuevo">Nuevos</option><option value="contactado">Contactados</option><option value="descartado">Descartados</option></select>
          <a href="/api/agente/interesados?csv=1" className="inline-flex items-center gap-1 rounded-xl border border-gray-200 px-3 py-1.5 text-sm font-semibold text-brand-dark hover:border-brand-blue/50"><Download className="h-4 w-4" />Exportar a Excel</a>
        </div>
        {filas && filas.length === 0 && <div className="flex flex-col items-center gap-2 py-10 text-brand-gray"><Users className="h-8 w-8" /><p className="text-sm">Todavía no hay interesados. Aparecen cuando alguien escribe al WhatsApp (con el guardado de conversaciones encendido).</p></div>}
        <div className="mt-3 space-y-2">
          {visibles.map((f) => (
            <div key={f.id} className={`rounded-xl border px-3 py-2 text-sm ${f.no_contactar ? "border-red-200 bg-red-50/50" : "border-gray-100 dark:border-white/10"}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold text-brand-dark">{f.cliente ?? bonito(f.telefono)}{f.cliente && <span className="ml-2 text-xs font-normal text-brand-gray">{bonito(f.telefono)}</span>}</span>
                <span className="text-[11px] text-brand-gray">Escribió {fecha(f.primera_vez)} · última vez {fecha(f.ultima_vez)} · {f.mensajes} mensaje{f.mensajes === 1 ? "" : "s"}</span>
              </div>
              <div className="mt-1 flex flex-wrap gap-1 text-[10px] font-semibold">
                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-sky-800">{TEMAS[f.tema] ?? f.tema}</span>
                {f.origen && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-violet-800">{f.origen}</span>}
                {f.cliente && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-700">Ya es cliente</span>}
                {f.no_contactar && <span className="rounded-full bg-red-100 px-2 py-0.5 text-red-700">No contactar</span>}
              </div>
              {f.primer_mensaje && <p className="mt-1 text-xs text-brand-gray">“{f.primer_mensaje}”</p>}
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                <select value={f.estado} onChange={(e) => cambiar(f, { estado: e.target.value as Estado })} className="rounded-lg border border-gray-200 px-2 py-1"><option value="nuevo">Nuevo</option><option value="contactado">Contactado</option><option value="descartado">Descartado</option></select>
                <label className="inline-flex items-center gap-1"><input type="checkbox" checked={f.acepta_promociones} disabled={f.no_contactar} onChange={(e) => cambiar(f, { acepta_promociones: e.target.checked })} />Acepta promociones</label>
                <label className="inline-flex items-center gap-1"><input type="checkbox" checked={f.no_contactar} onChange={(e) => cambiar(f, { no_contactar: e.target.checked })} />No contactar</label>
                <input defaultValue={f.notas ?? ""} onBlur={(e) => { if (e.target.value !== (f.notas ?? "")) cambiar(f, { notas: e.target.value }); }} placeholder="Nota…" maxLength={500} className="min-w-[10rem] flex-1 rounded-lg border border-gray-200 px-2 py-1" />
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
