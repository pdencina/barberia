"use client";

import Link from "next/link";
import { useState } from "react";
import { MessageCircle, Phone, Video } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { PageHeader, Segmented, ghostButton, inputClass, primaryButton } from "@/components/ui/premium";
import { FichaCita } from "@/components/asesoria/ficha";
import { usePortal, type CitaA } from "@/components/asesoria/portal";
import { ESTADOS_CITA, MINUTOS, enChile, tituloDia } from "@/lib/asesoria/logica";

export default function AgendaPage() {
  const { datos } = usePortal();
  const [ver, setVer] = useState<"proximas" | "anteriores">("proximas");
  const [quien, setQuien] = useState<"mias" | "todas">("mias");
  if (!datos) return null;
  const ahora = Date.now();
  const vigente = (c: CitaA) => c.status === "agendada" && Date.parse(c.starts_at) + 12 * 3_600_000 > ahora;   // sigue arriba hasta que se marque cómo terminó
  const lista = datos.citas.filter((c) => (quien === "todas" || c.advisor_id === datos.yo.id) && vigente(c) === (ver === "proximas"));
  if (ver === "anteriores") lista.reverse();
  const dias = Array.from(new Set(lista.map((c) => enChile(c.starts_at).dia)));
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader title="Agenda" subtitle="Reuniones de 20 minutos, en hora de Chile." actions={<>
        <Segmented size="sm" value={ver} onChange={setVer} options={[{ value: "proximas", label: "Próximas" }, { value: "anteriores", label: "Anteriores" }]} />
        <Segmented size="sm" value={quien} onChange={setQuien} options={[{ value: "mias", label: "Mías" }, { value: "todas", label: "Todo el equipo" }]} /></>} />
      {!lista.length && <p className="rounded-2xl border border-dashed border-gray-200 p-6 text-sm text-brand-gray">{ver === "proximas" ? <>No tienes reuniones agendadas. Revisa que <Link href="/asesor/horario" className="font-semibold text-brand-blue underline">tu horario</Link> esté al día.</> : "Aún no hay reuniones anteriores."}</p>}
      {dias.map((d) => <section key={d} className="space-y-3"><h2 className="text-sm font-bold text-brand-dark first-letter:uppercase">{tituloDia(d)}</h2>{lista.filter((c) => enChile(c.starts_at).dia === d).map((c) => <TarjetaCita key={c.id} c={c} />)}</section>)}
    </div>
  );
}

function TarjetaCita({ c }: { c: CitaA }) {
  const { recargar } = usePortal();
  const { showToast } = useToast();
  const { confirm } = useConfirm();
  const [enlace, setEnlace] = useState(c.link || "");
  const empezo = Date.parse(c.starts_at) <= Date.now();
  const cambiar = async (cuerpo: Record<string, unknown>, listo: string) => {
    const r = await fetch("/api/asesor/citas", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: c.id, ...cuerpo }) }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    showToast(r?.ok ? listo : d?.error || "No se pudo guardar", r?.ok ? "success" : "error");
    recargar();
  };
  const cancelar = async () => { if (await confirm({ title: "Cancelar reunión", message: `Avisaremos a ${c.tenant?.name || "el negocio"} para que elija otra hora.`, confirmText: "Cancelar reunión", cancelText: "Volver", variant: "danger" })) cambiar({ status: "cancelada" }, "Reunión cancelada"); };
  return (
    <article className="space-y-4 rounded-2xl border border-gray-100 bg-white p-4 md:p-5">
      <header className="flex flex-wrap items-start gap-x-4 gap-y-1">
        <p className="text-lg font-bold tabular-nums text-brand-dark">{enChile(c.starts_at).hora} a {enChile(Date.parse(c.starts_at) + MINUTOS * 60_000).hora}</p>
        <div className="min-w-0 flex-1"><p className="font-semibold text-brand-dark">{c.tenant?.name}</p><p className="text-sm text-brand-gray">{[c.intake.tema, c.asesor?.display_name].filter(Boolean).join(" · ")}</p></div>
        {c.status !== "agendada" && <span className="rounded-full bg-brand-light px-3 py-1 text-xs font-semibold text-brand-gray">{ESTADOS_CITA[c.status]}</span>}
      </header>
      <FichaCita intake={c.intake} />
      <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4">
        {c.mode === "telefono" || !c.link ? <a href={`tel:${(c.phone || "").replace(/[^\d+]/g, "")}`} className={c.mode === "telefono" ? primaryButton : ghostButton}><Phone className="h-4 w-4" />{c.phone}</a> : null}
        {c.mode === "video" && c.link && <a href={c.link} target="_blank" rel="noreferrer" className={primaryButton}><Video className="h-4 w-4" />Entrar</a>}
        <Link href={`/asesor?consulta=${c.case_id}`} className={ghostButton}><MessageCircle className="h-4 w-4" />Chat</Link>
        {c.status === "agendada" && (empezo
          ? <><button type="button" onClick={() => cambiar({ status: "realizada" }, "Marcada como realizada")} className={ghostButton}>Se realizó</button><button type="button" onClick={() => cambiar({ status: "no_asistio" }, "Marcada como no asistió")} className={ghostButton}>No asistió</button></>
          : <button type="button" onClick={cancelar} className={ghostButton}>Cancelar</button>)}
      </div>
      {c.status === "agendada" && c.mode === "video" && (
        <form onSubmit={(e) => { e.preventDefault(); cambiar({ link: enlace.trim() }, "Enlace guardado"); }} className="flex gap-2">
          <input type="url" value={enlace} onChange={(e) => setEnlace(e.target.value)} aria-label="Enlace de la videollamada" placeholder="Enlace de la videollamada (https://...)" className={inputClass} />
          <button type="submit" disabled={!enlace.trim() || enlace.trim() === (c.link || "")} className={`${ghostButton} disabled:opacity-40`}>Guardar</button>
        </form>
      )}
    </article>
  );
}
