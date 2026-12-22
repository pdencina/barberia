"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, CalendarDays, MessageCircle, Phone, Video } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { IconTile, PageHeader, Panel, ghostButton, inputClass, primaryButton } from "@/components/ui/premium";
import { ChatAsesoria } from "@/components/asesoria/chat";
import { ReservarAsesoria } from "@/components/asesoria/reservar";
import { ESTADOS_CITA, MINUTOS, TEMAS, fechaCorta, fechaLarga, type EstadoCita } from "@/lib/asesoria/logica";

type Consulta = { id: string; topic: string; status: string; last_message: string | null; last_message_at: string; tenant_unread: number; asesor: { display_name: string } | null };
type Cita = { id: string; case_id: string; starts_at: string; mode: "video" | "telefono"; phone: string | null; link: string | null; status: EstadoCita; asesor: { display_name: string } | null };
type Datos = { consultas: Consulta[]; citas: Cita[]; enLinea: boolean };

export default function AsesoriaPage() {
  const { showToast } = useToast();
  const { confirm } = useConfirm();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState("");
  const [vista, setVista] = useState<"inicio" | "nueva" | "reservar">("inicio");
  const [abierta, setAbierta] = useState<string | null>(null);
  const [tema, setTema] = useState("");
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const r = await fetch("/api/asesoria", { cache: "no-store" });
      const d = await r.json();
      if (!r.ok) setError(d.error || "No se pudo cargar"); else { setDatos(d); setError(""); }
    } catch { setError("No se pudo cargar. Revisa tu conexión."); }
    window.dispatchEvent(new Event("rb:asesoria"));
  }, []);
  useEffect(() => {
    setAbierta(new URLSearchParams(window.location.search).get("consulta"));
    cargar();
    const t = setInterval(() => { if (document.visibilityState === "visible") cargar(); }, 20_000);
    return () => clearInterval(t);
  }, [cargar]);

  // Con un chat abierto se esconden los botones flotantes: en el celular tapaban el botón de enviar.
  useEffect(() => {
    document.documentElement.classList.toggle("rb-chat-abierto", !!abierta);
    return () => document.documentElement.classList.remove("rb-chat-abierto");
  }, [abierta]);

  const abrir = (id: string | null) => { setAbierta(id); setVista("inicio"); window.history.replaceState(null, "", id ? `/dashboard/asesoria?consulta=${id}` : "/dashboard/asesoria"); cargar(); };

  const empezar = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    try {
      const r = await fetch("/api/asesoria", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ topic: tema, body: texto }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) showToast(d.error || "No se pudo enviar", "error");
      else { setTema(""); setTexto(""); abrir(d.id); }
    } catch { showToast("No se pudo enviar. Revisa tu conexión.", "error"); }
    setEnviando(false);
  };
  const cancelar = async (c: Cita) => {
    if (!(await confirm({ title: "Cancelar reunión", message: `Se cancelará la reunión del ${fechaLarga(c.starts_at)}.`, confirmText: "Cancelar reunión", cancelText: "Volver", variant: "danger" }))) return;
    const r = await fetch("/api/asesoria/citas", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: c.id }) }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    showToast(r?.ok ? "Reunión cancelada" : d?.error || "No se pudo cancelar", r?.ok ? "success" : "error");
    cargar();
  };

  if (error && !datos) return <div className="mx-auto max-w-3xl space-y-3 p-3 md:p-8"><PageHeader title="Asesoría" /><Panel><p className="pt-4 text-sm text-brand-gray">{error}</p></Panel></div>;
  if (!datos) return <div className="p-6 text-sm text-brand-gray">Cargando...</div>;

  const proxima = datos.citas.filter((c) => c.status === "agendada" && Date.parse(c.starts_at) + MINUTOS * 60_000 > Date.now()).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))[0];
  const consulta = datos.consultas.find((c) => c.id === abierta);
  const presencia = (
    <span className="inline-flex items-center gap-2 text-xs font-semibold text-brand-gray"><span className={`h-2 w-2 rounded-full ${datos.enLinea ? "bg-emerald-500" : "bg-gray-300"}`} />{datos.enLinea ? "En línea ahora" : "Te respondemos apenas volvamos"}</span>
  );
  const tarjeta = proxima && (
    <div className="flex flex-col gap-3 rounded-2xl border border-brand-blue/25 bg-brand-blue/[0.06] p-4 md:flex-row md:items-center">
      <IconTile Icon={proxima.mode === "video" ? Video : Phone} tone="teal" size={40} />
      <div className="min-w-0 flex-1 text-sm text-brand-dark">
        <p className="font-semibold first-letter:uppercase">{fechaLarga(proxima.starts_at)}</p>
        <p className="text-brand-gray">{proxima.asesor?.display_name ? `Con ${proxima.asesor.display_name}. ` : ""}{proxima.mode === "telefono" ? `Te llamamos al ${proxima.phone}.` : proxima.link ? "Entra por videollamada." : "El enlace de la videollamada aparecerá aquí."}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {proxima.mode === "video" && proxima.link && <a href={proxima.link} target="_blank" rel="noreferrer" className={primaryButton}>Entrar</a>}
        {Date.parse(proxima.starts_at) > Date.now() && <button type="button" onClick={() => cancelar(proxima)} className={ghostButton}>Cancelar</button>}
      </div>
    </div>
  );

  if (consulta) return (
    <div className="mx-auto flex h-[calc(100dvh-10rem)] max-w-4xl flex-col gap-3 p-3 md:p-8 lg:h-screen">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => abrir(null)} aria-label="Volver" className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-brand-dark"><ArrowLeft className="h-5 w-5" /></button>
        <div className="min-w-0"><h1 className="truncate text-lg font-bold text-brand-dark">{consulta.topic}</h1>{presencia}</div>
      </div>
      {proxima?.case_id === consulta.id && tarjeta}
      <div className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-gray-100 bg-white"><ChatAsesoria lado="negocio" id={consulta.id} onEnviado={cargar} /></div>
    </div>
  );

  return (
    <div className="mx-auto max-w-4xl space-y-3 p-3 animate-fade-in md:space-y-5 md:p-8">
      <PageHeader title="Asesoría" subtitle="Resuelve tus dudas contables, tributarias y legales con un especialista." actions={presencia} />
      {vista === "reservar" ? <ReservarAsesoria onVolver={() => setVista("inicio")} onListo={(id) => abrir(id)} /> : (
        <>
          {tarjeta}
          {vista === "nueva" ? (
            <Panel title="Nueva consulta">
              <form onSubmit={empezar} className="space-y-3">
                <select value={tema} onChange={(e) => setTema(e.target.value)} required aria-label="Tema" className={inputClass}><option value="">Elige un tema</option>{TEMAS.map((t) => <option key={t}>{t}</option>)}</select>
                <textarea value={texto} onChange={(e) => setTexto(e.target.value)} required rows={4} maxLength={4000} aria-label="Consulta" placeholder="Escribe tu consulta" className={inputClass} />
                <div className="flex gap-2"><button type="submit" disabled={enviando} className={primaryButton}>{enviando ? "Enviando..." : "Enviar"}</button><button type="button" onClick={() => setVista("inicio")} className={ghostButton}>Volver</button></div>
              </form>
            </Panel>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              <button type="button" onClick={() => setVista("nueva")} className="flex items-center gap-4 rounded-2xl border border-gray-100 bg-white p-5 text-left transition-colors hover:border-brand-blue/40">
                <IconTile Icon={MessageCircle} tone="teal" size={44} /><span><span className="block font-bold text-brand-dark">Escribir por chat</span><span className="text-sm text-brand-gray">Para dudas rápidas o enviar documentos.</span></span>
              </button>
              <button type="button" disabled={!!proxima} onClick={() => setVista("reservar")} className="flex items-center gap-4 rounded-2xl border border-gray-100 bg-white p-5 text-left transition-colors enabled:hover:border-brand-blue/40 disabled:opacity-60">
                <IconTile Icon={CalendarDays} tone="green" size={44} /><span><span className="block font-bold text-brand-dark">Reservar 20 minutos gratis</span><span className="text-sm text-brand-gray">{proxima ? "Ya tienes una reunión agendada." : "Conversa con un especialista."}</span></span>
              </button>
            </div>
          )}
          <Panel title="Tus consultas" flush>
            {datos.consultas.length === 0 ? <p className="px-5 pb-5 text-sm text-brand-gray">Aquí verás tus conversaciones.</p> : (
              <ul className="divide-y divide-gray-100">
                {datos.consultas.map((c) => {
                  const cita = datos.citas.find((x) => x.case_id === c.id);
                  return (
                    <li key={c.id}><button type="button" onClick={() => abrir(c.id)} className="flex w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-brand-blue/[0.04]">
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2"><span className="truncate text-sm font-semibold text-brand-dark">{c.topic}</span>{c.status === "cerrada" && <span className="text-xs text-brand-gray">Resuelta</span>}</span>
                        <span className="block truncate text-sm text-brand-gray">{c.last_message}</span>
                        {cita && cita.id !== proxima?.id && <span className="block text-xs text-brand-gray">Reunión del {fechaCorta(cita.starts_at)}: {cita.status === "agendada" ? "terminada" : ESTADOS_CITA[cita.status].toLowerCase()}</span>}
                      </span>
                      <span className="flex flex-shrink-0 flex-col items-end gap-1 text-xs text-brand-gray">{fechaCorta(c.last_message_at)}{c.tenant_unread > 0 && <span className="min-w-[20px] rounded-full bg-brand-blue px-1.5 py-0.5 text-center font-bold text-white">{c.tenant_unread}</span>}</span>
                    </button></li>
                  );
                })}
              </ul>
            )}
          </Panel>
          <p className="px-1 text-xs text-brand-gray">Te atiende un equipo externo de especialistas que trabaja con re-booking. Solo ve el nombre de tu negocio y lo que envías aquí, no tus ventas ni tus clientes. Nunca envíes tus claves del SII o del banco.</p>
        </>
      )}
    </div>
  );
}
