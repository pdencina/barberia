"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { PageHeader, Panel, ghostButton, inputClass, primaryButton, tableStyles } from "@/components/ui/premium";
import { TIPOS_ASESOR, type TipoAsesor } from "@/lib/asesoria/logica";

type Asesor = { id: string; nombre: string; tipo: TipoAsesor; correo: string; activo: boolean; enLinea: boolean; consultas: number; realizadas: number };
type Datos = { activa: boolean; prueba: string[]; negocios: { id: string; name: string }[]; asesores: Asesor[]; resultados: { negocios: number; consultas: number; agendadas: number; realizadas: number; noAsistio: number; clientes: number; respuestaMin: number | null } };

export default function SuperAsesoriaPage() {
  const { showToast } = useToast();
  const { confirm } = useConfirm();
  const [d, setD] = useState<Datos | null>(null);
  const [error, setError] = useState("");
  const [n, setN] = useState({ nombre: "", correo: "", tipo: "contador" as TipoAsesor });
  const [creando, setCreando] = useState(false);
  const cargar = () => fetch("/api/superadmin/asesoria", { cache: "no-store" }).then(async (r) => { const x = await r.json(); if (r.ok) { setD(x); setError(""); } else setError(x.error); }).catch(() => setError("No se pudo cargar."));
  useEffect(() => { cargar(); }, []);

  const cambiar = async (cuerpo: Record<string, unknown>) => {
    const r = await fetch("/api/superadmin/asesoria", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) }).catch(() => null);
    const x = await r?.json().catch(() => ({}));
    showToast(r?.ok ? "Guardado" : x?.error || "No se pudo guardar", r?.ok ? "success" : "error");
    cargar();
  };
  const crear = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreando(true);
    const r = await fetch("/api/superadmin/asesoria", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(n) }).catch(() => null);
    const x = await r?.json().catch(() => ({}));
    setCreando(false);
    if (!r?.ok) return showToast(x?.error || "No se pudo crear", "error");
    showToast(x.avisado ? "Acceso creado. Le enviamos un correo con los pasos." : "Acceso creado, pero el correo no salió: dile que entre con un código a su correo.", x.avisado ? "success" : "error");
    setN({ nombre: "", correo: "", tipo: "contador" });
    cargar();
  };
  const encender = async () => {
    if (d && !d.activa && !(await confirm({ title: "Mostrar a todos los negocios", message: "Todos los administradores verán «Asesoría» en su menú.", confirmText: "Mostrar a todos", variant: "warning" }))) return;
    cambiar({ activa: !d?.activa });
  };
  if (error) return <div className="p-6"><p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{error}</p></div>;
  if (!d) return <p className="p-6 text-sm text-brand-gray">Cargando...</p>;

  const r = d.resultados;
  const cifras: [string, string | number][] = [["Negocios que consultaron", r.negocios], ["Consultas", r.consultas], ["Reuniones agendadas", r.agendadas], ["Reuniones realizadas", r.realizadas], ["No asistieron", r.noAsistio], ["Ya son clientes", r.clientes], ["Primera respuesta (mediana)", r.respuestaMin === null ? "Sin datos" : r.respuestaMin < 60 ? `${r.respuestaMin} min` : `${Math.round(r.respuestaMin / 60)} h`]];
  return (
    <div className="max-w-5xl space-y-4 p-3 animate-fade-in md:p-6">
      <PageHeader title="Asesoría contable y legal" subtitle="Los negocios siempre ven re-booking, nunca el nombre de la consultora." />
      <Panel title="Quién la ve">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3"><p className="flex-1 text-sm text-brand-dark">{d.activa ? "Todos los negocios la ven en su menú." : "Apagada. Solo la ven los negocios de prueba de abajo."}</p><button type="button" onClick={encender} className={d.activa ? ghostButton : primaryButton}>{d.activa ? "Apagar" : "Mostrar a todos"}</button></div>
          {!d.activa && <div className="space-y-2">
            <select aria-label="Agregar negocio de prueba" value="" onChange={(e) => e.target.value && cambiar({ prueba: [...d.prueba, e.target.value] })} className={`${inputClass} max-w-sm`}><option value="">Agregar negocio de prueba</option>{d.negocios.filter((x) => !d.prueba.includes(x.id)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            <div className="flex flex-wrap gap-2">{d.prueba.map((id) => { const nombre = d.negocios.find((x) => x.id === id)?.name || "Negocio eliminado"; return <span key={id} className="inline-flex items-center gap-2 rounded-full bg-brand-light px-3 py-1.5 text-xs font-semibold text-brand-dark">{nombre}<button type="button" aria-label={`Quitar ${nombre}`} onClick={() => cambiar({ prueba: d.prueba.filter((x) => x !== id) })}><X className="h-3.5 w-3.5" /></button></span>; })}</div>
          </div>}
        </div>
      </Panel>
      <Panel title="Resultados"><dl className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">{cifras.map(([k, v]) => <div key={k}><dt className="text-xs text-brand-gray">{k}</dt><dd className="text-xl font-bold tabular-nums text-brand-dark">{v}</dd></div>)}</dl></Panel>
      <Panel title="Nuevo consultor" subtitle="Entra por el mismo login de re-booking, con un código que llega a su correo.">
        <form onSubmit={crear} className="grid gap-2 md:grid-cols-[1fr_1fr_auto_auto]">
          <input required aria-label="Nombre que verán los negocios" placeholder="Nombre que verán los negocios" maxLength={60} value={n.nombre} onChange={(e) => setN({ ...n, nombre: e.target.value })} className={inputClass} />
          <input required type="email" aria-label="Correo" placeholder="Correo" value={n.correo} onChange={(e) => setN({ ...n, correo: e.target.value })} className={inputClass} />
          <select aria-label="Tipo" value={n.tipo} onChange={(e) => setN({ ...n, tipo: e.target.value as TipoAsesor })} className={inputClass}>{(Object.keys(TIPOS_ASESOR) as TipoAsesor[]).map((k) => <option key={k} value={k}>{TIPOS_ASESOR[k]}</option>)}</select>
          <button type="submit" disabled={creando} className={primaryButton}>{creando ? "Creando..." : "Crear acceso"}</button>
        </form>
      </Panel>
      <Panel title="Consultores" flush>
        {!d.asesores.length ? <p className="px-5 pb-5 text-sm text-brand-gray">Todavía no hay consultores.</p> : (
          <div className={tableStyles.wrap}><table className={tableStyles.table}>
            <thead className={tableStyles.thead}><tr><th className={tableStyles.th}>Nombre</th><th className={tableStyles.th}>Tipo</th><th className={tableStyles.thRight}>Consultas</th><th className={tableStyles.thRight}>Reuniones</th><th className={tableStyles.thRight}>Acceso</th></tr></thead>
            <tbody className={tableStyles.tbody}>{d.asesores.map((a) => (
              <tr key={a.id} className={tableStyles.tr}><td className={tableStyles.td}>{a.nombre}{a.enLinea && <span className="ml-2 text-xs font-semibold text-emerald-600">En línea</span>}<span className="block text-xs text-brand-gray">{a.correo}</span></td><td className={tableStyles.td}>{TIPOS_ASESOR[a.tipo]}</td><td className={tableStyles.tdRight}>{a.consultas}</td><td className={tableStyles.tdRight}>{a.realizadas}</td>
                <td className={tableStyles.tdRight}><button type="button" onClick={() => cambiar({ id: a.id, activo: !a.activo })} className={`${ghostButton} !px-3 !py-1.5 !text-xs`}>{a.activo ? "Desactivar" : "Activar"}</button></td></tr>
            ))}</tbody></table></div>
        )}
      </Panel>
    </div>
  );
}
