"use client";

import { useEffect, useState } from "react";
import { Copy, CheckCircle2, Megaphone, Users, Link2, Plus, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useTenant } from "@/lib/tenant-context";
import { useToast } from "@/components/ui/toast";
import { PageHeader, Panel, StatCard, Segmented, inputClass, primaryButton, tableStyles } from "@/components/ui/premium";
import { META_URL_PARAMETERS, AD_MEDIUMS, buildTrackedLink, slugifyAd } from "@/lib/ad-tracking";
import GuiaMeta from "@/components/publicidad/guia-meta";

interface CampaignRow { campaign: string; content: string; medium: string; bookings: number; completed: number; cancelled: number; clients: number; newClients: number }
interface AdCampaign { id: string; name: string; slug: string; medium: string; created_at: string }
interface Report { days: number; totalLinkBookings: number; taggedBookings: number; untaggedBookings: number; paidBookings: number; otherTaggedBookings: number; newClientsTotal: number; campaigns: CampaignRow[] }

// "Publicidad": cuantos clientes reservan gracias a tus anuncios de Meta. Tres pasos para conectarlo y una tabla simple.
export default function PublicidadPage() {
  const { role } = useAuth();
  const { tenant } = useTenant();
  const { showToast } = useToast();
  const isAdmin = role === "admin" || role === "super_admin";

  const [days, setDays] = useState<"30" | "90">("30");
  const [report, setReport] = useState<Report | null>(null);
  const [reportError, setReportError] = useState("");
  const [pixel, setPixel] = useState("");
  const [savedPixel, setSavedPixel] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [campaigns, setCampaigns] = useState<AdCampaign[]>([]);
  const [campError, setCampError] = useState("");
  const [newName, setNewName] = useState("");
  const [newMedium, setNewMedium] = useState("paid");
  const [savingCamp, setSavingCamp] = useState(false);

  const bookingLink = typeof window !== "undefined" && tenant?.slug ? `${window.location.origin}/${tenant.slug}` : "";

  useEffect(() => {
    if (!isAdmin) return;
    fetch("/api/settings/meta-pixel", { cache: "no-store" }).then((r) => r.json()).then((d) => { setSavedPixel(d.pixelId || null); setPixel(d.pixelId || ""); }).catch(() => {});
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
    if (!isAdmin) return;
    fetch("/api/settings/campanas", { cache: "no-store" }).then((r) => r.json()).then((d) => { setCampaigns(d.campaigns || []); setCampError(d.error || ""); }).catch(() => {});
  }, [isAdmin]);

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
    const item: AdCampaign = { id: Math.random().toString(36).slice(2, 10), name, slug: slugifyAd(name), medium: newMedium, created_at: new Date().toISOString() };
    if (await saveCampaigns([item, ...campaigns], "Campaña creada")) setNewName("");
  };
  const removeCampaign = (id: string) => {
    if (!confirm("¿Quitar esta campaña de la lista? Las reservas que ya llegaron se siguen contando abajo.")) return;
    saveCampaigns(campaigns.filter((c) => c.id !== id), "Campaña quitada");
  };
  const resultFor = (slug: string) => {
    const rows = (report?.campaigns || []).filter((r) => r.campaign === slug);
    return { bookings: rows.reduce((a, r) => a + r.bookings, 0), newClients: rows[0]?.newClients || 0, completed: rows.reduce((a, r) => a + r.completed, 0) };
  };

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

  if (!isAdmin) return <div className="p-6 text-sm text-brand-gray">Solo el administrador puede ver esta sección.</div>;

  const paid = report?.paidBookings ?? 0;
  const otros = report?.otherTaggedBookings ?? 0;
  const nombreMedio = (m: string) => (m === "paid" ? "Anuncio pagado" : m === "link_in_bio" || m === "organic_bio" ? "Link de Instagram" : m === "organic_story" ? "Historia o publicación" : m);
  const conectado = !!savedPixel;

  return (
    <div className="p-3 md:p-6 space-y-4 max-w-4xl animate-fade-in">
      <PageHeader title="Publicidad" subtitle="Cuántos clientes reservan gracias a tus anuncios de Meta" />

      <div className="flex justify-end">
        <Segmented size="sm" value={days} onChange={setDays} options={[{ value: "30", label: "30 días" }, { value: "90", label: "90 días" }]} />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Reservas por anuncios pagados" value={report ? paid : "—"} hint={`Últimos ${days} días`} Icon={Megaphone} tone="teal" />
        <StatCard label="Clientes nuevos por anuncios" value={report ? report.newClientsTotal : "—"} hint="Primera vez que reservan" Icon={Users} tone="green" />
        <StatCard label="Por Instagram y otros links" value={report ? otros : "—"} hint="Sin pagar (biografía, historias)" Icon={Link2} tone="violet" />
      </div>
      {reportError && <p className="text-sm text-red-600">{reportError}</p>}

      {/* Lo que se pega en Meta: los dos campos con el mismo nombre que tienen en el anuncio. */}
      <Panel title="Qué pegar en tu anuncio de Meta" subtitle="Al crear el anuncio, baja hasta «Destino». Copia y pega estos dos datos.">
        <div className="space-y-4 text-sm text-brand-dark">
          <CampoCopiar n={1} nombre="URL del sitio web" valor={bookingLink} onCopy={() => copy(bookingLink, "Link copiado")} />
          <CampoCopiar n={2} nombre="Parámetros de URL" ayuda="Está más abajo, en «Seguimiento»" valor={META_URL_PARAMETERS} mono onCopy={() => copy(META_URL_PARAMETERS, "Texto copiado")} />
          <p className="rounded-xl bg-brand-blue/5 px-3 py-2 text-xs text-brand-gray">Listo. Cada reserva que llegue de ese anuncio aparece abajo, en <span className="font-medium text-brand-dark">Resultados por campaña</span>.</p>
        </div>
      </Panel>

      {/* El Píxel se conecta una sola vez. */}
      <Panel title={conectado ? "Píxel de Meta conectado" : "Conecta tu Píxel de Meta (una sola vez)"} subtitle={conectado ? "Meta ya sabe cuándo alguien reserva. No tienes que hacer nada más aquí." : "En Meta abre «Administrador de eventos», entra a tu Píxel y copia su número (15 o 16 dígitos)."}>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {conectado && <CheckCircle2 className="hidden h-5 w-5 flex-shrink-0 text-emerald-600 sm:block" />}
          <input value={pixel} onChange={(e) => setPixel(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="Ej: 955315870712237" className={inputClass} />
          <button type="button" onClick={savePixel} disabled={saving || pixel === (savedPixel || "")} className={`${primaryButton} sm:flex-shrink-0`}>Guardar</button>
        </div>
      </Panel>

      <Panel title="Mis campañas" subtitle="Crea una campaña y usa su link en el anuncio, la biografía o una historia. Cada link mide por separado.">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addCampaign(); }} placeholder="Nombre, ej: Diciembre 20% descuento" maxLength={80} className={inputClass} />
          <select value={newMedium} onChange={(e) => setNewMedium(e.target.value)} className={`${inputClass} sm:w-64`}>
            {AD_MEDIUMS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
          <button type="button" onClick={addCampaign} disabled={savingCamp || !newName.trim() || !bookingLink} className={`${primaryButton} sm:flex-shrink-0`}><Plus className="h-4 w-4" /> Crear</button>
        </div>
        {campError && <p className="mt-2 text-sm text-red-600">{campError}</p>}
        {campaigns.length === 0 ? (
          <p className="mt-4 text-sm text-brand-gray">Aún no tienes campañas. Crea una y copia su link.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {campaigns.map((c) => {
              const link = bookingLink ? buildTrackedLink(bookingLink, { medium: c.medium, campaign: c.slug }) : "";
              const res = resultFor(c.slug);
              return (
                <li key={c.id} className="rounded-xl border border-gray-200 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-brand-dark">{c.name}</p>
                      <p className="text-[11px] text-brand-gray">{nombreMedio(c.medium)} · {res.bookings} reservas · {res.newClients} clientes nuevos · {res.completed} atendidas (últimos {days} días)</p>
                    </div>
                    <button type="button" onClick={() => removeCampaign(c.id)} className="text-brand-gray hover:text-red-600" aria-label="Quitar campaña"><Trash2 className="h-4 w-4" /></button>
                  </div>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input readOnly value={link} className={`${inputClass} font-mono text-xs`} />
                    <button type="button" onClick={() => copy(link, "Link de la campaña copiado")} className={`${primaryButton} sm:flex-shrink-0`}><Copy className="h-4 w-4" /> Copiar link</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <GuiaMeta />

      <Panel title="Resultados por campaña" subtitle="Reservas hechas por tu link de reservas" flush>
        {report && report.campaigns.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-brand-gray">Todavía no hay reservas que vengan de un anuncio. Cuando completes los pasos de arriba y llegue la primera, aparecerá aquí.</p>
        ) : report ? (
          <div className={tableStyles.wrap}>
            <table className={tableStyles.table}>
              <thead className={tableStyles.thead}>
                <tr><th className={tableStyles.th}>Campaña</th><th className={tableStyles.th}>Origen</th><th className={tableStyles.thRight}>Reservas</th><th className={tableStyles.thRight}>Clientes nuevos</th><th className={tableStyles.thRight}>Atendidas</th><th className={tableStyles.thRight}>Canceladas</th></tr>
              </thead>
              <tbody className={tableStyles.tbody}>
                {report.campaigns.map((c, i) => (
                  <tr key={i} className={tableStyles.tr}>
                    <td className={tableStyles.td}>{c.campaign}{c.content && <span className="ml-2 text-[11px] text-brand-gray">{c.content}</span>}</td>
                    <td className={tableStyles.td}>{nombreMedio(c.medium)}</td>
                    <td className={tableStyles.tdRight}>{c.bookings}</td>
                    <td className={tableStyles.tdRight}>{c.newClients}</td>
                    <td className={tableStyles.tdRight}>{c.completed}</td>
                    <td className={tableStyles.tdRight}>{c.cancelled}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}

function CampoCopiar({ n, nombre, ayuda, valor, mono, onCopy }: { n: number; nombre: string; ayuda?: string; valor: string; mono?: boolean; onCopy: () => void }) {
  return (
    <div>
      <p className="font-semibold"><span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-brand-blue text-[11px] text-white">{n}</span>En Meta, en «{nombre}», pega:</p>
      {ayuda && <p className="ml-7 mt-0.5 text-xs text-brand-gray">{ayuda}</p>}
      <button type="button" onClick={onCopy} className="mt-2 flex w-full items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-left transition-colors hover:border-brand-blue/50 dark:border-white/10 dark:bg-brand-white">
        <span className={`min-w-0 flex-1 truncate ${mono ? "font-mono text-xs" : "text-sm"}`}>{valor}</span>
        <span className="flex flex-shrink-0 items-center gap-1 text-xs font-semibold text-brand-blue"><Copy className="h-4 w-4" /> Copiar</span>
      </button>
    </div>
  );
}
