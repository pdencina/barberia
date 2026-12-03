"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Copy, CheckCircle2, Megaphone, Users, Link2, Plus, Trash2, ChevronDown, ChevronLeft, Clock, MousePointerClick, Eye, CalendarCheck, Percent, Settings2, X } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useTenant } from "@/lib/tenant-context";
import { useToast } from "@/components/ui/toast";
import { PageHeader, Panel, StatCard, Segmented, inputClass, primaryButton, ghostButton } from "@/components/ui/premium";
import { META_URL_PARAMETERS, AD_MEDIUMS, buildTrackedLink, slugifyAd } from "@/lib/ad-tracking";
import GuiaMeta from "@/components/publicidad/guia-meta";

interface CampaignRow { campaign: string; content: string; medium: string; bookings: number; completed: number; cancelled: number; clients: number; newClients: number }
interface Report { days: number; totalLinkBookings: number; taggedBookings: number; untaggedBookings: number; paidBookings: number; otherTaggedBookings: number; newClientsTotal: number; campaigns: CampaignRow[] }
interface AdCampaign { id: string; name: string; slug: string; medium: string; created_at: string; meta_id?: string }
interface Resumen { id: string; visitas: number; reservas: number; clientesNuevos: number; atendidas: number; conversion: number; tiempoPromedio: number; porDia: { dia: string; visitas: number }[] }
type Top = { nombre: string; cantidad: number }[];
interface Metricas {
  visitas: number; tiempoPromedio: number; tiempoMediana: number; sinInteraccion: number;
  reservas: number; atendidas: number; canceladas: number; clientesNuevos: number; conversion: number;
  embudo: { paso: string; etiqueta: string; visitas: number }[]; botones: Top; dispositivos: Top; navegadores: Top; ciudades: Top;
  horas: { hora: number; visitas: number }[]; porDia: { dia: string; visitas: number }[];
}

const nombreMedio = (m: string) =>
  m === "paid" ? "Anuncio pagado" : m === "link_in_bio" || m === "organic_bio" ? "Biografía de Instagram" : m === "organic_story" ? "Historia o publicación"
  : m === "social" ? "Instagram (redes)" : m === "agente" ? "WhatsApp (agente)" : m ? m : "Sin etiqueta";
const colorMedio = (m: string) => (m === "paid" ? "bg-teal-500" : m === "agente" ? "bg-emerald-500" : m === "social" || m.includes("bio") || m.includes("story") ? "bg-violet-500" : "bg-slate-400");
const nombreCampana = (c: string) => (c === "(sin campaña)" ? "Sin campaña" : c.replace(/-/g, " ").replace(/^\w/, (x) => x.toUpperCase()));
const fmtSeg = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`);
const PERIODOS = [{ value: "7" as const, label: "7 días" }, { value: "30" as const, label: "30 días" }, { value: "90" as const, label: "90 días" }];

function Barra({ etiqueta, valor, max, extra, tono = "bg-teal-500" }: { etiqueta: string; valor: number; max: number; extra?: string; tono?: string }) {
  const pct = max > 0 ? Math.max(2, Math.round((valor / max) * 100)) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="truncate text-brand-dark">{etiqueta}</span>
        <span className="flex-shrink-0 font-semibold tabular-nums text-brand-dark">{valor}{extra && <span className="ml-1 text-[11px] font-normal text-brand-gray">{extra}</span>}</span>
      </div>
      <div className="mt-1 h-2 rounded-full bg-gray-100"><div className={`h-2 rounded-full ${tono}`} style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

function Mini({ datos }: { datos: { visitas: number }[] }) {
  if (!datos.length) return <div className="flex h-8 items-center text-[11px] text-brand-gray">Sin visitas medidas aún</div>;
  const max = Math.max(...datos.map((d) => d.visitas), 1);
  return (
    <div className="flex h-8 items-end gap-[2px]">
      {datos.slice(-30).map((d, i) => <div key={i} className="flex-1 rounded-sm bg-teal-400/70" style={{ height: `${Math.max(8, (d.visitas / max) * 100)}%` }} />)}
    </div>
  );
}

function Dato({ Icon, label, valor, hint }: { Icon: typeof Eye; label: string; valor: ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-4">
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-brand-gray"><Icon className="h-3.5 w-3.5" /> {label}</div>
      <p className="mt-1 text-2xl font-bold tabular-nums text-brand-dark">{valor}</p>
      {hint && <p className="text-[11px] text-brand-gray">{hint}</p>}
    </div>
  );
}

function Lista({ titulo, datos, vacio, tono }: { titulo: string; datos: Top; vacio: string; tono?: string }) {
  const max = Math.max(...datos.map((d) => d.cantidad), 1);
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-4">
      <p className="mb-3 text-sm font-semibold text-brand-dark">{titulo}</p>
      {datos.length ? <div className="space-y-3">{datos.map((d) => <Barra key={d.nombre} etiqueta={d.nombre} valor={d.cantidad} max={max} tono={tono} />)}</div> : <p className="text-xs text-brand-gray">{vacio}</p>}
    </div>
  );
}

// "Publicidad": cada campaña con su link y sus métricas (visitas, tiempo, botones, reservas). La configuración queda plegada.
export default function PublicidadPage() {
  const { role } = useAuth();
  const { tenant } = useTenant();
  const { showToast } = useToast();
  const isAdmin = role === "admin" || role === "super_admin";

  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const [report, setReport] = useState<Report | null>(null);
  const [reportError, setReportError] = useState("");
  const [pixel, setPixel] = useState("");
  const [savedPixel, setSavedPixel] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [campaigns, setCampaigns] = useState<AdCampaign[]>([]);
  const [resumen, setResumen] = useState<Record<string, Resumen>>({});
  const [campError, setCampError] = useState("");
  const [creando, setCreando] = useState(false);
  const [newName, setNewName] = useState("");
  const [newMedium, setNewMedium] = useState("paid");
  const [newMetaId, setNewMetaId] = useState("");
  const [savingCamp, setSavingCamp] = useState(false);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [detalle, setDetalle] = useState<Metricas | null>(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [verConfig, setVerConfig] = useState(false);

  const bookingLink = typeof window !== "undefined" && tenant?.slug ? `${window.location.origin}/${tenant.slug}` : "";

  useEffect(() => {
    if (!isAdmin) return;
    fetch("/api/settings/meta-pixel", { cache: "no-store" }).then((r) => r.json()).then((d) => { setSavedPixel(d.pixelId || null); setPixel(d.pixelId || ""); }).catch(() => {});
    fetch("/api/settings/campanas", { cache: "no-store" }).then((r) => r.json()).then((d) => { setCampaigns(d.campaigns || []); setCampError(d.error || ""); }).catch(() => {});
  }, [isAdmin]);
  useEffect(() => {
    if (!isAdmin) return;
    setReportError("");
    fetch(`/api/origen-de-reservas/reporte?days=${days}`, { cache: "no-store" }).then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setReport(null); setReportError(d.error || "No se pudo cargar"); return; }
      setReport(d);
    }).catch(() => setReportError("No se pudo cargar"));
  }, [isAdmin, days]);
  useEffect(() => {
    if (!isAdmin || !campaigns.length) return;
    fetch(`/api/publicidad/campanas?days=${days}`, { cache: "no-store" }).then((r) => r.json()).then((d) => {
      const m: Record<string, Resumen> = {};
      for (const c of d.campanas || []) m[c.id] = c;
      setResumen(m);
    }).catch(() => {});
  }, [isAdmin, days, campaigns]);
  useEffect(() => {
    if (!abierta) { setDetalle(null); return; }
    setCargandoDetalle(true);
    fetch(`/api/publicidad/campanas?days=${days}&id=${encodeURIComponent(abierta)}`, { cache: "no-store" }).then((r) => r.json())
      .then((d) => setDetalle(d.metricas || null)).catch(() => setDetalle(null)).finally(() => setCargandoDetalle(false));
  }, [abierta, days]);

  const savePixel = async () => {
    setSaving(true);
    const r = await fetch("/api/settings/meta-pixel", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pixelId: pixel }) });
    const d = await r.json().catch(() => ({}));
    setSaving(false);
    if (!r.ok) { showToast(d.error || "No se pudo guardar", "error"); return; }
    setSavedPixel(d.pixelId || null);
    showToast(d.pixelId ? "Píxel conectado" : "Píxel desconectado", "success");
  };
  const copy = (text: string, msg: string) => { navigator.clipboard.writeText(text); showToast(msg, "success"); };

  const saveCampaigns = async (list: AdCampaign[], ok: string) => {
    setSavingCamp(true);
    const r = await fetch("/api/settings/campanas", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaigns: list }) });
    const d = await r.json().catch(() => ({}));
    setSavingCamp(false);
    if (!r.ok) { showToast(d.error || "No se pudo guardar", "error"); return false; }
    setCampaigns(d.campaigns || []);
    showToast(ok, "success");
    return true;
  };
  const addCampaign = async () => {
    const name = newName.trim();
    if (!slugifyAd(name)) { showToast("Escribe un nombre para la campaña", "error"); return; }
    if (campaigns.some((c) => c.slug === slugifyAd(name))) { showToast("Ya existe una campaña con ese nombre", "error"); return; }
    const item: AdCampaign = { id: Math.random().toString(36).slice(2, 10), name, slug: slugifyAd(name), medium: newMedium, created_at: new Date().toISOString(), ...(newMetaId ? { meta_id: newMetaId } : {}) };
    if (await saveCampaigns([item, ...campaigns], "Campaña creada")) { setNewName(""); setNewMetaId(""); setCreando(false); }
  };
  const removeCampaign = async (id: string) => {
    if (!confirm("¿Quitar esta campaña de la lista? Sus reservas se siguen contando en «Todas las fuentes».")) return;
    if (await saveCampaigns(campaigns.filter((c) => c.id !== id), "Campaña quitada")) setAbierta(null);
  };

  if (!isAdmin) return <div className="p-6 text-sm text-brand-gray">Solo el administrador puede ver esta sección.</div>;

  const paid = report?.paidBookings ?? 0;
  const otros = report?.otherTaggedBookings ?? 0;
  const conectado = !!savedPixel;
  const camp = abierta ? campaigns.find((c) => c.id === abierta) : null;
  const totalFuentes = (report?.campaigns || []).reduce((a, c) => a + c.bookings, 0);

  // ---------- Detalle de una campaña ----------
  if (camp) {
    const link = bookingLink ? buildTrackedLink(bookingLink, { medium: camp.medium, campaign: camp.slug }) : "";
    const m = detalle;
    const maxEmbudo = m ? Math.max(...m.embudo.map((e) => e.visitas), 1) : 1;
    const maxHora = m ? Math.max(...m.horas.map((h) => h.visitas), 1) : 1;
    return (
      <div className="p-3 md:p-6 space-y-4 max-w-5xl animate-fade-in">
        <button type="button" onClick={() => setAbierta(null)} className="flex items-center gap-1 text-sm text-brand-gray hover:text-brand-dark"><ChevronLeft className="h-4 w-4" /> Todas las campañas</button>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-medium text-brand-gray"><span className={`h-2 w-2 rounded-full ${colorMedio(camp.medium)}`} />{nombreMedio(camp.medium)}</span>
            <h1 className="mt-2 text-2xl font-bold text-brand-dark">{camp.name}</h1>
            {camp.meta_id && <p className="text-xs text-brand-gray">Código de Meta: <span className="font-mono">{camp.meta_id}</span></p>}
          </div>
          <Segmented size="sm" value={days} onChange={setDays} options={PERIODOS} />
        </div>

        {cargandoDetalle && !m ? <p className="text-sm text-brand-gray">Cargando métricas…</p> : m && (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
              <Dato Icon={Eye} label="Visitas" valor={m.visitas} hint="Personas que entraron" />
              <Dato Icon={Clock} label="Tiempo" valor={fmtSeg(m.tiempoPromedio)} hint={`Mediana ${fmtSeg(m.tiempoMediana)}`} />
              <Dato Icon={MousePointerClick} label="Sin interactuar" valor={`${m.sinInteraccion}%`} hint="Entraron y se fueron" />
              <Dato Icon={CalendarCheck} label="Reservas" valor={m.reservas} hint={`${m.atendidas} atendidas · ${m.canceladas} canceladas`} />
              <Dato Icon={Users} label="Clientes nuevos" valor={m.clientesNuevos} hint="Primera vez" />
              <Dato Icon={Percent} label="Conversión" valor={`${m.conversion}%`} hint="Visitas que reservan" />
            </div>

            {m.visitas === 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                Aún no hay visitas medidas para esta campaña. Las visitas se cuentan desde ahora en adelante (antes no se guardaban).
                Revisa que el anuncio lleve a tu link de reservas y tenga pegado el texto de <b>Parámetros de URL</b> (en «Configuración y guía»).
              </div>
            )}

            <div className="grid gap-3 lg:grid-cols-2">
              <div className="rounded-2xl border border-gray-100 bg-white p-4">
                <p className="mb-3 text-sm font-semibold text-brand-dark">Recorrido: hasta dónde llegan</p>
                <div className="space-y-3">
                  {m.embudo.map((e, i) => {
                    const prev = i > 0 ? m.embudo[i - 1].visitas : 0;
                    const pct = i > 0 && prev > 0 ? Math.round((e.visitas / prev) * 100) : null;
                    return <Barra key={e.paso} etiqueta={e.etiqueta} valor={e.visitas} max={maxEmbudo} extra={pct != null ? `${pct}% del paso anterior` : undefined} tono={e.paso === "confirmed" ? "bg-emerald-500" : "bg-teal-500"} />;
                  })}
                </div>
              </div>
              <Lista titulo="Botones más apretados" datos={m.botones} vacio="Todavía no hay clics medidos." tono="bg-violet-500" />
            </div>

            <div className="rounded-2xl border border-gray-100 bg-white p-4">
              <p className="mb-3 text-sm font-semibold text-brand-dark">A qué hora entran</p>
              <div className="flex h-28 items-end gap-1">
                {m.horas.map((h) => (
                  <div key={h.hora} className="group flex h-full flex-1 flex-col items-center justify-end gap-1">
                    <div className="w-full rounded-t bg-teal-400/80 transition group-hover:bg-teal-600" style={{ height: `${h.visitas ? Math.max(6, (h.visitas / maxHora) * 85) : 2}%` }} title={`${h.hora}:00 · ${h.visitas} visitas`} />
                    <span className="h-3 text-[9px] text-brand-gray">{h.hora % 3 === 0 ? `${h.hora}h` : ""}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <Lista titulo="Dispositivo" datos={m.dispositivos} vacio="Sin datos aún." />
              <Lista titulo="Desde dónde abren" datos={m.navegadores} vacio="Sin datos aún." />
              <Lista titulo="Ciudad" datos={m.ciudades} vacio="Sin datos aún." />
            </div>
          </>
        )}

        <Panel title="Link de esta campaña" subtitle="Para la biografía, historias o anuncios sin «Parámetros de URL»">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input readOnly value={link} className={`${inputClass} font-mono text-xs`} />
            <button type="button" onClick={() => copy(link, "Link copiado")} className={`${primaryButton} sm:flex-shrink-0`}><Copy className="h-4 w-4" /> Copiar link</button>
          </div>
          <button type="button" onClick={() => removeCampaign(camp.id)} disabled={savingCamp} className="mt-4 flex items-center gap-1 text-xs text-brand-gray hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /> Quitar campaña de la lista</button>
        </Panel>
      </div>
    );
  }

  // ---------- Vista general ----------
  return (
    <div className="p-3 md:p-6 space-y-5 max-w-5xl animate-fade-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <PageHeader title="Publicidad" subtitle="Qué trae cada campaña: visitas, comportamiento y reservas" />
        <Segmented size="sm" value={days} onChange={setDays} options={PERIODOS} />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Reservas por anuncios pagados" value={report ? paid : "—"} hint={`Últimos ${days} días`} Icon={Megaphone} tone="teal" />
        <StatCard label="Clientes nuevos por anuncios" value={report ? report.newClientsTotal : "—"} hint="Primera vez que reservan" Icon={Users} tone="green" />
        <StatCard label="Por Instagram y otros links" value={report ? otros : "—"} hint="Sin pagar (biografía, historias)" Icon={Link2} tone="violet" />
      </div>
      {reportError && <p className="text-sm text-red-600">{reportError}</p>}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-widest text-brand-dark">Mis campañas</h2>
          {!creando && <button type="button" onClick={() => setCreando(true)} className={primaryButton}><Plus className="h-4 w-4" /> Nueva campaña</button>}
        </div>
        {campError && <p className="mb-2 text-sm text-red-600">{campError}</p>}

        {creando && (
          <div className="mb-4 rounded-2xl border border-teal-200 bg-teal-50/40 p-4">
            <div className="mb-3 flex items-center justify-between"><p className="text-sm font-semibold text-brand-dark">Nueva campaña</p><button type="button" onClick={() => setCreando(false)} className="text-brand-gray hover:text-brand-dark" aria-label="Cerrar"><X className="h-4 w-4" /></button></div>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-xs text-brand-gray">Nombre (igual que en Meta)<input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Ej: RESERVAS - Agenda Reel Lucas" maxLength={80} className={`${inputClass} mt-1`} /></label>
              <label className="text-xs text-brand-gray">Dónde la usas<select value={newMedium} onChange={(e) => setNewMedium(e.target.value)} className={`${inputClass} mt-1`}>{AD_MEDIUMS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</select></label>
              <label className="text-xs text-brand-gray sm:col-span-2">Código de la campaña en Meta (opcional)<input value={newMetaId} onChange={(e) => setNewMetaId(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="Ej: 120253107737140594" className={`${inputClass} mt-1 font-mono`} /></label>
            </div>
            <p className="mt-2 text-[11px] text-brand-gray">Con el código de Meta, la campaña se sigue midiendo aunque le cambies el nombre en Meta.</p>
            <button type="button" onClick={addCampaign} disabled={savingCamp || !newName.trim()} className={`${primaryButton} mt-3`}><Plus className="h-4 w-4" /> Crear campaña</button>
          </div>
        )}

        {campaigns.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center text-sm text-brand-gray">Aún no tienes campañas. Crea una para ver sus visitas y reservas.</div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {campaigns.map((c) => {
              const r = resumen[c.id];
              const celdas: [string, ReactNode][] = [["Visitas", r?.visitas], ["Reservas", r?.reservas], ["Nuevos", r?.clientesNuevos], ["Conversión", r ? `${r.conversion}%` : undefined]];
              return (
                <button key={c.id} type="button" onClick={() => setAbierta(c.id)} className="group rounded-2xl border border-gray-100 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-teal-200 hover:shadow-md">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-brand-gray"><span className={`h-2 w-2 rounded-full ${colorMedio(c.medium)}`} />{nombreMedio(c.medium)}</span>
                      <p className="mt-1 truncate font-semibold text-brand-dark">{c.name}</p>
                    </div>
                    <span className="flex-shrink-0 text-xs font-medium text-teal-700">Ver métricas →</span>
                  </div>
                  <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                    {celdas.map(([l, v]) => (
                      <div key={l} className="rounded-xl bg-gray-50 py-2"><p className="text-lg font-bold tabular-nums text-brand-dark">{v ?? "—"}</p><p className="text-[10px] uppercase tracking-wide text-brand-gray">{l}</p></div>
                    ))}
                  </div>
                  <div className="mt-3"><Mini datos={r?.porDia || []} /></div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <Panel title="Todas las fuentes" subtitle={`De dónde vienen las reservas hechas por tu link · últimos ${days} días`}>
        {!report ? null : report.campaigns.length === 0 ? (
          <p className="text-sm text-brand-gray">Todavía no hay reservas con origen.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {report.campaigns.map((c, i) => {
              const pct = totalFuentes ? Math.round((c.bookings / totalFuentes) * 100) : 0;
              return (
                <div key={i} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 truncate text-sm font-semibold text-brand-dark"><span className={`h-2.5 w-2.5 flex-shrink-0 rounded-full ${colorMedio(c.medium)}`} />{nombreCampana(c.campaign)}</p>
                      <p className="ml-[18px] truncate text-[11px] text-brand-gray">{nombreMedio(c.medium)}{c.content && ` · ${nombreMedio(c.content)}`} · {pct}% del total</p>
                    </div>
                    <div className="flex flex-shrink-0 gap-4 text-right text-xs">
                      <div><p className="text-base font-bold tabular-nums text-brand-dark">{c.bookings}</p><p className="text-brand-gray">reservas</p></div>
                      <div className="hidden sm:block"><p className="text-base font-bold tabular-nums text-brand-dark">{c.newClients}</p><p className="text-brand-gray">nuevos</p></div>
                      <div className="hidden sm:block"><p className="text-base font-bold tabular-nums text-emerald-600">{c.completed}</p><p className="text-brand-gray">atendidas</p></div>
                      <div className="hidden sm:block"><p className="text-base font-bold tabular-nums text-red-500">{c.cancelled}</p><p className="text-brand-gray">canceladas</p></div>
                    </div>
                  </div>
                  <div className="ml-[18px] mt-2 h-1.5 rounded-full bg-gray-100"><div className={`h-1.5 rounded-full ${colorMedio(c.medium)}`} style={{ width: `${Math.max(1, pct)}%` }} /></div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      <div className="rounded-2xl border border-gray-100 bg-white">
        <button type="button" onClick={() => setVerConfig((v) => !v)} className="flex w-full items-center justify-between gap-3 p-4 text-left">
          <span className="flex items-center gap-3">
            <Settings2 className="h-5 w-5 text-brand-gray" />
            <span><span className="block text-sm font-semibold text-brand-dark">Configuración y guía</span><span className="block text-[11px] text-brand-gray">{conectado ? "Píxel conectado" : "Píxel sin conectar"} · Parámetros de URL · Guía paso a paso</span></span>
          </span>
          <span className="flex items-center gap-2">{conectado && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}<ChevronDown className={`h-4 w-4 text-brand-gray transition ${verConfig ? "rotate-180" : ""}`} /></span>
        </button>
        {verConfig && (
          <div className="space-y-5 border-t border-gray-100 p-4 text-sm text-brand-dark">
            <div>
              <p className="font-semibold">1. Número de tu Píxel de Meta {conectado && <CheckCircle2 className="ml-1 inline h-4 w-4 text-emerald-600" />}</p>
              <p className="mt-1 text-xs text-brand-gray">En Meta abre <b>Administrador de eventos</b>, entra a tu Píxel y copia el número.</p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input value={pixel} onChange={(e) => setPixel(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="Ej: 955315870712237" className={inputClass} />
                <button type="button" onClick={savePixel} disabled={saving || pixel === (savedPixel || "")} className={`${primaryButton} sm:flex-shrink-0`}>Guardar</button>
              </div>
            </div>
            <div>
              <p className="font-semibold">2. En cada anuncio de Meta</p>
              <p className="mt-1 text-xs text-brand-gray">El anuncio debe llevar a tu link de reservas, y en <b>Parámetros de URL</b> pega el texto de abajo.</p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                <input readOnly value={bookingLink} className={`${inputClass} text-xs`} />
                <button type="button" onClick={() => copy(bookingLink, "Link copiado")} className={`${ghostButton} sm:flex-shrink-0`}><Copy className="h-4 w-4" /> Copiar link</button>
              </div>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                <input readOnly value={META_URL_PARAMETERS} className={`${inputClass} font-mono text-xs`} />
                <button type="button" onClick={() => copy(META_URL_PARAMETERS, "Texto copiado")} className={`${ghostButton} sm:flex-shrink-0`}><Copy className="h-4 w-4" /> Copiar texto</button>
              </div>
            </div>
            <GuiaMeta />
          </div>
        )}
      </div>
    </div>
  );
}
