"use client";

import { useEffect, useState } from "react";
import { Copy, RefreshCw, Users } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { clp } from "@/lib/membresias";

const ESTADOS: Record<string, [string, string]> = {
  active: ["Activo", "bg-emerald-50 text-emerald-700"], past_due: ["Pago atrasado", "bg-amber-50 text-amber-700"],
  cancelled: ["Cancelado", "bg-gray-100 text-gray-500"], expired: ["Vencido", "bg-gray-100 text-gray-500"],
};
const fecha = (f?: string | null) => (f ? new Date(f).toLocaleDateString("es-CL", { day: "numeric", month: "short", year: "numeric" }) : "—");

// Socios: contadores arriba (activos, cobrado este mes, ingreso mensual) y la lista.
export function Socios({ tenantId, slug }: { tenantId?: string; slug?: string }) {
  const { showToast } = useToast();
  const [d, setD] = useState<any>(null);
  const [filtro, setFiltro] = useState("active");
  const [ocupado, setOcupado] = useState("");
  const cargar = () => fetch(`/api/membresias/socios?tenantId=${tenantId}`).then((r) => r.json()).then(setD).catch(() => {});
  useEffect(() => { if (tenantId) cargar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [tenantId]);

  const accion = async (id: string, accion: "revisar" | "cancelar") => {
    if (accion === "cancelar" && !confirm("¿Cancelar esta membresía? Se detienen los cobros en Mercado Pago.")) return;
    setOcupado(id);
    const r = await fetch("/api/membresias/socios", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenantId, id, accion }) });
    const j = await r.json().catch(() => ({}));
    setOcupado("");
    if (!r.ok) return showToast(j.error || "No se pudo", "error");
    showToast(accion === "cancelar" ? "Membresía cancelada" : "Revisado con Mercado Pago", "success");
    cargar();
  };
  const link = typeof window !== "undefined" && slug ? `${window.location.origin}/membresias?tenant=${slug}` : "";
  const c = d?.contadores;
  const lista = (d?.socios || []).filter((s: any) => filtro === "todos" || s.status === filtro);

  return (
    <div className="space-y-5">
      {link && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-100">
          <div className="min-w-0 flex-1"><p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Link para vender</p><p className="truncate text-sm font-medium text-brand-dark">{link}</p></div>
          <button type="button" onClick={() => { navigator.clipboard?.writeText(link); showToast("Link copiado", "success"); }} className="flex items-center gap-1.5 rounded-full bg-brand-dark px-4 py-2 text-xs font-semibold text-white"><Copy className="h-3.5 w-3.5" /> Copiar</button>
          <a href={link} target="_blank" rel="noreferrer" className="rounded-full bg-gray-100 px-4 py-2 text-xs font-semibold text-brand-gray">Ver</a>
          <button type="button" onClick={() => { navigator.clipboard?.writeText(link.replace("/membresias?", "/membresias/agendar?")); showToast("Link de socios copiado", "success"); }} className="rounded-full bg-gray-100 px-4 py-2 text-xs font-semibold text-brand-gray">Copiar link para agendar (socios)</button>
        </div>
      )}
      {d?.aviso && <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{d.aviso}</p>}
      {c && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[["Socios activos", String(c.activos)], ["Cobrado este mes", clp(c.cobradoMes)], ["Ingreso mensual fijo", clp(c.mensualRecurrente)], ["Pagos atrasados", String(c.atrasados)]].map(([l, v]) => (
            <div key={l} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-100"><p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">{l}</p><p className="mt-1 text-2xl font-bold tracking-tight text-brand-dark">{v}</p></div>
          ))}
        </div>
      )}
      <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
        <div className="mb-4 flex flex-wrap gap-1.5">
          {[["active", "Activos"], ["past_due", "Atrasados"], ["cancelled", "Cancelados"], ["expired", "Vencidos"], ["todos", "Todos"]].map(([k, l]) => (
            <button key={k} type="button" onClick={() => setFiltro(k)} className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${filtro === k ? "bg-brand-dark text-white" : "bg-gray-100 text-brand-gray"}`}>{l}</button>
          ))}
        </div>
        {!lista.length ? (
          <div className="py-10 text-center text-sm text-brand-gray"><Users className="mx-auto mb-2 h-8 w-8 text-gray-300" />Aún no hay socios aquí. Comparte el link para vender.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-[11px] uppercase tracking-wide text-gray-400"><tr><th className="pb-2">Cliente</th><th className="pb-2">Plan</th><th className="pb-2">Código</th><th className="pb-2">Estado</th><th className="pb-2">Próximo cobro / vence</th><th /></tr></thead>
              <tbody>
                {lista.map((s: any) => (
                  <tr key={s.id} className="border-t border-gray-100">
                    <td className="py-2.5"><p className="font-semibold text-brand-dark">{s.client_name}</p><p className="text-xs text-brand-gray">{s.client_email}</p></td>
                    <td className="py-2.5"><p>{s.plan}</p><p className="text-xs text-brand-gray">{s.price_kind === "mensual" ? `${clp(s.price)}/mes` : `${clp(s.price)} · ${s.months} meses`}</p></td>
                    <td className="py-2.5 font-mono font-semibold tracking-wider">{s.member_code}</td>
                    <td className="py-2.5"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${(ESTADOS[s.status] || ESTADOS.cancelled)[1]}`}>{(ESTADOS[s.status] || [s.status])[0]}</span></td>
                    <td className="py-2.5 text-xs text-brand-gray">{fecha(s.period_end)}{s.min_until && new Date(s.min_until) > new Date() ? <span className="block">Mínimo hasta {fecha(s.min_until)}</span> : null}</td>
                    <td className="py-2.5 text-right">
                      <div className="flex justify-end gap-1">
                        <button type="button" title="Revisar con Mercado Pago" disabled={ocupado === s.id} onClick={() => accion(s.id, "revisar")} className="rounded-full p-2 text-brand-gray hover:bg-gray-100"><RefreshCw className={`h-4 w-4 ${ocupado === s.id ? "animate-spin" : ""}`} /></button>
                        {["active", "past_due"].includes(s.status) && <button type="button" onClick={() => accion(s.id, "cancelar")} className="rounded-full px-3 py-1.5 text-xs font-semibold text-red-500 hover:bg-red-50">Cancelar</button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
