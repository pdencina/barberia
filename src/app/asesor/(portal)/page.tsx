"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ClipboardList } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { Segmented, ghostButton, inputClass } from "@/components/ui/premium";
import { ChatAsesoria } from "@/components/asesoria/chat";
import { FichaCita } from "@/components/asesoria/ficha";
import { usePortal, type ConsultaA } from "@/components/asesoria/portal";
import { ETAPAS, fechaCorta, fechaLarga, type Etapa } from "@/lib/asesoria/logica";

type Filtro = "abiertas" | "mias" | "cerradas";

export default function ConsultasPage() {
  const { datos, recargar } = usePortal();
  const [abierta, setAbierta] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Filtro>("abiertas");
  const [verFicha, setVerFicha] = useState(false);
  useEffect(() => { setAbierta(new URLSearchParams(window.location.search).get("consulta")); }, []);
  if (!datos) return null;

  const abrir = (id: string | null) => { setAbierta(id); setVerFicha(false); window.history.replaceState(null, "", id ? `/asesor?consulta=${id}` : "/asesor"); recargar(); };
  const lista = datos.consultas.filter((c) => filtro === "cerradas" ? c.status === "cerrada" : c.status === "abierta" && (filtro === "abiertas" || c.advisor_id === datos.yo.id));
  const c = datos.consultas.find((x) => x.id === abierta);

  return (
    <div className="flex h-[calc(100dvh-9.5rem)] gap-4 lg:h-[calc(100dvh-4rem)]">
      <section className={`w-full flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white md:flex md:w-80 md:flex-shrink-0 ${c ? "hidden" : "flex"}`}>
        <div className="space-y-3 border-b border-gray-100 p-4"><h1 className="text-lg font-bold text-brand-dark">Consultas</h1>
          <Segmented size="sm" value={filtro} onChange={setFiltro} options={[{ value: "abiertas", label: "Abiertas" }, { value: "mias", label: "Mías" }, { value: "cerradas", label: "Cerradas" }]} /></div>
        <ul className="min-h-0 flex-1 divide-y divide-gray-100 overflow-y-auto">
          {!lista.length && <li className="p-4 text-sm text-brand-gray">No hay consultas aquí.</li>}
          {lista.map((x) => (
            <li key={x.id}><button type="button" onClick={() => abrir(x.id)} aria-current={x.id === abierta} className={`flex w-full gap-3 px-4 py-3 text-left ${x.id === abierta ? "bg-brand-blue/10" : "hover:bg-brand-blue/[0.04]"}`}>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-brand-dark">{x.tenant?.name || "Negocio"}</span><span className="block truncate text-xs text-brand-dark">{x.topic}</span><span className="block truncate text-xs text-brand-gray">{x.last_message}</span>
                <span className="block text-xs text-brand-gray">{x.asesor?.display_name || "Sin asignar"}</span></span>
              <span className="flex flex-col items-end gap-1 text-xs text-brand-gray">{fechaCorta(x.last_message_at)}{x.advisor_unread > 0 && <span className="min-w-[20px] rounded-full bg-brand-blue px-1.5 py-0.5 text-center font-bold text-white">{x.advisor_unread}</span>}</span>
            </button></li>
          ))}
        </ul>
      </section>
      {c ? (
        <>
          <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white">
            <div className="flex items-center gap-3 border-b border-gray-100 p-3">
              <button type="button" onClick={() => abrir(null)} aria-label="Volver" className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl text-brand-dark md:hidden"><ArrowLeft className="h-5 w-5" /></button>
              <div className="min-w-0 flex-1"><h2 className="truncate text-sm font-bold text-brand-dark">{c.tenant?.name}</h2><p className="truncate text-xs text-brand-gray">{[c.contacto?.name, c.topic].filter(Boolean).join(" · ")}</p></div>
              <button type="button" onClick={() => setVerFicha(!verFicha)} aria-pressed={verFicha} aria-label="Ver ficha" className="flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 text-brand-gray xl:hidden"><ClipboardList className="h-5 w-5" /></button>
            </div>
            {verFicha ? <div className="min-h-0 flex-1 overflow-y-auto p-4 xl:hidden"><Lateral key={c.id} c={c} /></div> : null}
            <div className={`min-h-0 flex-1 ${verFicha ? "hidden xl:block" : ""}`}><ChatAsesoria lado="asesor" id={c.id} onEnviado={recargar} /></div>
          </section>
          <aside className="hidden w-80 flex-shrink-0 overflow-y-auto rounded-2xl border border-gray-100 bg-white p-4 xl:block"><Lateral key={c.id} c={c} /></aside>
        </>
      ) : <section className="hidden flex-1 items-center justify-center rounded-2xl border border-dashed border-gray-200 text-sm text-brand-gray md:flex">Elige una consulta para responder.</section>}
    </div>
  );
}

function Lateral({ c }: { c: ConsultaA }) {
  const { datos, recargar } = usePortal();
  const { showToast } = useToast();
  const lead = datos?.seguimiento.find((s) => s.tenant_id === c.tenant_id);
  const [notas, setNotas] = useState(lead?.notes || "");
  const cambiar = async (cuerpo: Record<string, unknown>, listo: string) => {
    const r = await fetch(`/api/asesor/casos/${c.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    showToast(r?.ok ? listo : d?.error || "No se pudo guardar", r?.ok ? "success" : "error");
    recargar();
  };
  const citas = (datos?.citas || []).filter((x) => x.case_id === c.id && x.status !== "cancelada");
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {c.advisor_id !== datos?.yo.id && <button type="button" onClick={() => cambiar({ tomar: true }, "Ahora la llevas tú")} className={ghostButton}>Tomar consulta</button>}
        <button type="button" onClick={() => cambiar({ status: c.status === "abierta" ? "cerrada" : "abierta" }, c.status === "abierta" ? "Consulta cerrada" : "Consulta reabierta")} className={ghostButton}>{c.status === "abierta" ? "Marcar resuelta" : "Reabrir"}</button>
      </div>
      {citas.map((m) => <div key={m.id} className="space-y-3 rounded-xl border border-gray-100 p-3"><p className="text-sm font-semibold text-brand-dark first-letter:uppercase">{fechaLarga(m.starts_at)}</p><FichaCita intake={m.intake} /></div>)}
      <div className="space-y-2">
        <h3 className="text-sm font-bold text-brand-dark">Seguimiento del negocio</h3><p className="text-xs text-brand-gray">Solo lo ve el equipo de asesoría.</p>
        <select aria-label="Etapa" value={lead?.stage || "nuevo"} onChange={(e) => cambiar({ stage: e.target.value }, "Etapa guardada")} className={inputClass}>{(Object.keys(ETAPAS) as Etapa[]).map((k) => <option key={k} value={k}>{ETAPAS[k]}</option>)}</select>
        <textarea aria-label="Notas" rows={5} maxLength={4000} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Notas internas" className={inputClass} />
        <button type="button" disabled={notas === (lead?.notes || "")} onClick={() => cambiar({ notes: notas }, "Notas guardadas")} className={`${ghostButton} disabled:opacity-40`}>Guardar notas</button>
      </div>
    </div>
  );
}
