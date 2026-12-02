"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Crown, Gift, Minus, Plus, Trash2, X } from "lucide-react";
import { useTenant } from "@/lib/tenant-context";
import { useToast } from "@/components/ui/toast";
import { contieneSinTildes } from "@/lib/busqueda";
import { porCategoria } from "@/lib/categorias-servicios";
import type { DemandMap } from "@/lib/demand-map";
import { CuandoVale } from "./cuando-vale";
import { Socios } from "./socios";
import { AJUSTES_VACIOS, TERMINOS_BASE, clp, detalleValor, type AjustesPlan, type PlanMembresia, type PrecioPlan, type ServicioPlan } from "@/lib/membresias";

type Servicio = { id: string; name: string; price: number; category?: string | null };
interface Form { id?: string; name: string; description: string; max: string; active: boolean; servicios: ServicioPlan[]; mensual: { on: boolean; price: string }; prepago: { on: boolean; months: string; price: string }; settings: AjustesPlan }
const VACIO: Form = { name: "", description: "", max: "", active: true, servicios: [], mensual: { on: true, price: "" }, prepago: { on: false, months: "6", price: "" }, settings: AJUSTES_VACIOS };
const campo = "w-full rounded-2xl border border-transparent bg-gray-50 px-4 py-3 text-sm text-brand-dark outline-none transition placeholder:text-gray-400 focus:border-brand-blue/40 focus:bg-white focus:ring-4 focus:ring-brand-blue/10";
const rotulo = "mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-gray-400";
const chip = (on: boolean) => `rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${on ? "bg-brand-dark text-white shadow-sm" : "bg-gray-100 text-brand-gray hover:bg-gray-200"}`;
// Tarjeta de opción grande (reemplaza casillas y botones sueltos).
const opcion = (on: boolean) => `flex-1 rounded-2xl border-2 p-4 text-left transition ${on ? "border-brand-blue bg-brand-blue/5" : "border-gray-100 bg-white hover:border-gray-200"}`;

function Interruptor({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={`relative h-6 w-11 flex-shrink-0 rounded-full transition ${on ? "bg-brand-blue" : "bg-gray-300"}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

function Paso({ n, titulo, ayuda, children }: { n: number; titulo: string; ayuda?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl bg-white p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.08)] ring-1 ring-gray-100">
      <div className="mb-5 flex items-start gap-3.5">
        <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-blue to-teal-700 text-sm font-bold text-white shadow-sm">{n}</span>
        <div className="pt-0.5"><h2 className="text-base font-bold tracking-tight text-brand-dark">{titulo}</h2>{ayuda && <p className="mt-0.5 text-xs text-brand-gray">{ayuda}</p>}</div>
      </div>
      {children}
    </section>
  );
}

function Cantidad({ valor, onChange }: { valor: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center rounded-full bg-gray-100 p-0.5">
      <button type="button" aria-label="Menos" className="rounded-full p-1.5 text-brand-gray hover:bg-white" onClick={() => onChange(Math.max(1, valor - 1))}><Minus className="h-3.5 w-3.5" /></button>
      <span className="w-6 text-center text-sm font-semibold text-brand-dark">{valor}</span>
      <button type="button" aria-label="Más" className="rounded-full p-1.5 text-brand-gray hover:bg-white" onClick={() => onChange(Math.min(60, valor + 1))}><Plus className="h-3.5 w-3.5" /></button>
    </div>
  );
}

// Lista de servicios con casilla y cantidad. Sirve para los incluidos y para los regalos.
function ListaServicios({ lista, elegidos, onToggle, fila }: { lista: Servicio[]; elegidos: (id: string) => boolean; onToggle: (id: string, on: boolean) => void; fila: (s: Servicio) => React.ReactNode }) {
  const [buscar, setBuscar] = useState("");
  const visibles = lista.filter((s) => !buscar.trim() || contieneSinTildes(s.name, buscar));
  const grupos = porCategoria(visibles);
  return (
    <div className="overflow-hidden rounded-2xl ring-1 ring-gray-100">
      <div className="bg-gray-50/70 p-2"><input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar servicio" className="w-full rounded-xl bg-white px-3.5 py-2.5 text-sm outline-none ring-1 ring-gray-100 focus:ring-brand-blue/30" /></div>
      <div className="max-h-80 overflow-y-auto p-1">
        {grupos.map((g) => (
          <div key={g.nombre}>
            {(grupos.length > 1 || g.nombre !== "Sin categoría") && <div className="mt-1 rounded-lg bg-gray-50 px-2 py-1.5 text-xs font-bold uppercase tracking-wide text-brand-dark">{g.nombre}</div>}
            {g.items.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-gray-50">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-sm text-brand-dark">
                  <input type="checkbox" checked={elegidos(s.id)} onChange={(e) => onToggle(s.id, e.target.checked)} />
                  <span className="min-w-0 flex-1">{s.name}</span><span className="text-xs text-brand-gray">{clp(Number(s.price) || 0)}</span>
                </label>
                {elegidos(s.id) && fila(s)}
              </div>
            ))}
          </div>
        ))}
        {!lista.length && <p className="p-3 text-sm text-brand-gray">No hay servicios. Créalos primero en Servicios.</p>}
      </div>
    </div>
  );
}

// Membresías: cada negocio arma sus planes paso a paso.
export default function MembresiasPage() {
  const { tenant } = useTenant();
  const { showToast } = useToast();
  const t = tenant?.id;
  const [planes, setPlanes] = useState<any[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [aviso, setAviso] = useState("");
  const [lista, setLista] = useState<Servicio[]>([]);
  const [pros, setPros] = useState<Array<{ id: string; name: string }>>([]);
  const [productos, setProductos] = useState<Array<{ id: string; name: string; price: number }>>([]);
  const [pestana, setPestana] = useState<"servicios" | "consumibles" | "libre">("servicios");
  const [mapa, setMapa] = useState<DemandMap | null>(null);
  const [form, setForm] = useState<Form>(VACIO);
  const [guardando, setGuardando] = useState(false);
  const [vista, setVista] = useState<"planes" | "socios">("planes");
  const set = (p: Partial<Form>) => setForm((f) => ({ ...f, ...p }));
  const ajustar = (p: Partial<AjustesPlan>) => setForm((f) => ({ ...f, settings: { ...f.settings, ...p } }));
  const st = form.settings;

  const cargar = () => fetch(`/api/membresias?tenantId=${t}`).then((r) => r.json()).then((d) => { setPlanes(d.planes || []); setEnabled(!!d.enabled); setAviso(d.aviso || d.error || ""); }).catch(() => {});
  useEffect(() => {
    if (!t) return;
    cargar();
    fetch(`/api/services?tenantId=${t}`).then((r) => r.json()).then((d) => setLista(Array.isArray(d) ? d.filter((s: any) => !s.internal_only && s.active !== false) : [])).catch(() => {});
    fetch(`/api/barberos?tenantId=${t}`).then((r) => r.json()).then((d) => setPros(Array.isArray(d) ? d.filter((p: any) => p?.id && p?.name).map((p: any) => ({ id: p.id, name: String(p.name).trim() })) : [])).catch(() => {});
    fetch(`/api/products?tenantId=${t}`).then((r) => r.json()).then((d) => setProductos(Array.isArray(d) ? d.filter((p: any) => p?.id && p.active !== false).map((p: any) => ({ id: p.id, name: String(p.name || "").trim(), price: Number(p.sale_price ?? p.price) || 0 })) : [])).catch(() => {});
    fetch(`/api/reportes/demanda?weeks=8`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => setMapa(d && d.porDia ? d : null)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t]);

  const precioDe = useMemo(() => { const m = new Map(lista.map((s) => [s.id, Number(s.price) || 0])); return (id: string) => m.get(id) || 0; }, [lista]);
  const nombreDe = (id: string) => lista.find((s) => s.id === id)?.name || "Servicio";

  const editar = (p: any) => {
    const men = (p.precios || []).find((x: any) => x.kind === "mensual");
    const pre = (p.precios || []).find((x: any) => x.kind === "prepago");
    setForm({
      id: p.id, name: p.name, description: p.description || "", max: p.max_members ? String(p.max_members) : "", active: p.active !== false,
      servicios: (p.servicios || []).map((s: any) => ({ ...s, quantity: s.quantity || 1 })),
      mensual: { on: !!men, price: men ? String(Number(men.price)) : "" },
      prepago: { on: !!pre, months: pre ? String(pre.months) : "6", price: pre ? String(Number(pre.price)) : "" },
      settings: { ...AJUSTES_VACIOS, ...(p.settings || {}), consumibles: p.settings?.consumibles || [], extrasLibres: p.settings?.extrasLibres || [], reserva: { ...AJUSTES_VACIOS.reserva, ...(p.settings?.reserva || {}) }, mover: { ...AJUSTES_VACIOS.mover, ...(p.settings?.mover || {}) }, siguientes: { ...AJUSTES_VACIOS.siguientes, ...(p.settings?.siguientes || {}) } },
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Servicios por tipo: incluidos (role principal) y regalos (role extra).
  const de = (role: "principal" | "extra") => form.servicios.filter((s) => s.role === role);
  const esta = (role: "principal" | "extra") => (id: string) => form.servicios.some((s) => s.role === role && s.service_id === id);
  const toggle = (role: "principal" | "extra") => (id: string, on: boolean) => set({
    servicios: on
      ? [...form.servicios, { service_id: id, role, quantity: 1, rule: role === "extra" ? "una_vez_al_mes" : null, choice_group: null, applies_to: "todas" }]
      : form.servicios.filter((s) => !(s.role === role && s.service_id === id)),
  });
  const cambiar = (role: "principal" | "extra", id: string, p: Partial<ServicioPlan>) => set({ servicios: form.servicios.map((s) => (s.role === role && s.service_id === id ? { ...s, ...p } : s)) });
  const fs = (role: "principal" | "extra", id: string) => form.servicios.find((s) => s.role === role && s.service_id === id)!;

  const precios: PrecioPlan[] = [
    ...(form.mensual.on ? [{ kind: "mensual" as const, months: 1, price: Number(form.mensual.price) || 0, active: true }] : []),
    ...(form.prepago.on ? [{ kind: "prepago" as const, months: Number(form.prepago.months) || 0, price: Number(form.prepago.price) || 0, active: true }] : []),
  ];
  const precioMes = Number(form.mensual.price) || (form.prepago.on && Number(form.prepago.months) ? Number(form.prepago.price) / Number(form.prepago.months) : 0);
  const det = detalleValor(form.servicios, precioMes, precioDe, form.mensual.on ? "mensual" : "prepago");
  const visitasMes = det.visitas;
  const veces = (c: number, f: string) => (f === "visita" ? visitasMes : c);
  const regalosOtros = [
    ...st.consumibles.map((c) => { const pr = productos.find((x) => x.id === c.product_id); const n = veces(c.cantidad, c.frecuencia); return { clave: "p" + c.product_id, nombre: `🧴 ${pr?.name || "Producto"}`, cant: n, unitario: pr?.price || 0 }; }),
    ...st.extrasLibres.map((x, i) => ({ clave: "l" + i, nombre: `✍️ ${x.texto || "Extra"}`, cant: veces(x.cantidad, x.frecuencia), unitario: x.valor })),
  ];
  const normalOtros = regalosOtros.reduce((t, r) => t + r.cant * r.unitario, 0);
  const normalTotal = det.normal + normalOtros;
  const ahorroTotal = Math.max(0, normalTotal - precioMes);
  const pctTotal = normalTotal > 0 ? Math.round((ahorroTotal / normalTotal) * 1000) / 10 : 0;
  const plan: PlanMembresia = { id: form.id, name: form.name, description: form.description, max_members: form.max ? Number(form.max) : null, active: form.active, servicios: form.servicios, precios, settings: st };

  const guardar = async () => {
    setGuardando(true);
    const r = await fetch("/api/membresias", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenantId: t, plan }) });
    const d = await r.json().catch(() => ({}));
    setGuardando(false);
    if (!r.ok) return showToast(d.error || "No se pudo guardar", "error");
    showToast("Membresía guardada", "success");
    set({ id: d.id });
    cargar();
  };
  const borrar = async () => {
    if (!form.id || !confirm(`¿Borrar la membresía "${form.name}"?`)) return;
    const r = await fetch(`/api/membresias?tenantId=${t}&id=${form.id}`, { method: "DELETE" });
    if (!r.ok) return showToast("No se pudo borrar", "error");
    setForm(VACIO);
    cargar();
  };
  const interruptor = async () => {
    const r = await fetch("/api/membresias", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenantId: t, enabled: !enabled }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return showToast(d.error || "No se pudo cambiar", "error");
    setEnabled(!enabled);
  };


  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-dark via-slate-800 to-teal-900 p-6 text-white md:p-8">
        <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-teal-400/20 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="flex w-fit items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider"><Crown className="h-3.5 w-3.5" /> Membresías</span>
            <h1 className="mt-3 text-3xl font-bold tracking-tight">Clientes que vuelven cada mes</h1>
            <p className="mt-1 max-w-lg text-sm text-white/70">Arma planes de pago mensual con tus servicios, regalos y reglas.</p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3 backdrop-blur">
            <div className="text-right"><p className="text-sm font-semibold">{enabled ? "Activadas" : "Apagadas"}</p><p className="text-[11px] text-white/60">{enabled ? "Se pueden vender" : "Solo tú las ves"}</p></div>
            <Interruptor on={enabled} onChange={interruptor} label="Activar membresías" />
          </div>
        </div>
      </header>
      {aviso && <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">{aviso}</p>}

      <div className="flex w-fit gap-1 rounded-full bg-white p-1 shadow-sm ring-1 ring-gray-100">
        {([["planes", "Planes"], ["socios", "Socios"]] as const).map(([k, l]) => <button key={k} type="button" onClick={() => setVista(k)} className={`rounded-full px-5 py-2 text-sm font-semibold transition ${vista === k ? "bg-brand-dark text-white" : "text-brand-gray"}`}>{l}</button>)}
      </div>

      {vista === "socios" ? <Socios tenantId={t} slug={tenant?.slug} /> : <>

      <div className="flex gap-3 overflow-x-auto pb-1">
        <button type="button" onClick={() => setForm(VACIO)} className={`flex min-w-[11rem] flex-shrink-0 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed p-4 text-sm font-semibold transition ${!form.id ? "border-brand-blue bg-brand-blue/5 text-brand-blue" : "border-gray-200 text-brand-gray hover:border-brand-blue hover:text-brand-blue"}`}><Plus className="h-5 w-5" /> Nueva membresía</button>
        {planes.map((p) => {
          const men = (p.precios || []).find((x: any) => x.kind === "mensual") || (p.precios || [])[0];
          return (
            <button key={p.id} type="button" onClick={() => editar(p)} className={`min-w-[13rem] flex-shrink-0 rounded-2xl bg-white p-4 text-left shadow-sm ring-1 transition hover:shadow-md ${form.id === p.id ? "ring-2 ring-brand-blue" : "ring-gray-100"} ${p.active === false ? "opacity-50" : ""}`}>
              <div className="flex items-center justify-between gap-2"><span className="font-bold text-brand-dark">{p.name}</span>{p.active === false && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] text-brand-gray">Pausada</span>}</div>
              <p className="mt-1 text-lg font-bold text-brand-blue">{men ? clp(Number(men.price)) : "—"}<span className="text-xs font-medium text-brand-gray">{men?.kind === "prepago" ? ` / ${men.months} meses` : " / mes"}</span></p>
              <p className="text-xs text-brand-gray">{p.credits_per_month} {p.credits_per_month === 1 ? "sesión" : "sesiones"} al mes</p>
            </button>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-5">
      <Paso n={1} titulo="Nombre y para quién es">
        <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
          <label><span className={rotulo}>Nombre de la membresía</span><input className={campo} value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ej: Essential" /></label>
          <label><span className={rotulo}>Tope de socios</span><input type="number" min={1} className={campo} value={form.max} onChange={(e) => set({ max: e.target.value })} placeholder="Sin tope" /></label>
        </div>
        <label className="mt-3 block"><span className={rotulo}>Texto corto para el cliente (opcional)</span><input className={campo} value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="Ej: Ideal si te cortas cada 15 días" /></label>
        <span className={`${rotulo} mt-3`}>¿Es individual o familiar?</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {([["individual", "Individual"], ["familiar", "Familiar"], ["mixto", "Mixto"]] as const).map(([k, l]) => <button key={k} type="button" className={chip(st.tipo === k)} onClick={() => ajustar({ tipo: k })}>{l}</button>)}
          {st.tipo !== "individual" && <span className="ml-2 flex items-center gap-2 text-sm text-brand-gray">Personas <Cantidad valor={st.personas} onChange={(n) => ajustar({ personas: Math.min(10, Math.max(2, n)) })} /></span>}
        </div>
        <p className="mt-1 text-xs text-brand-gray">
          {st.tipo === "individual" ? "Solo la persona que paga usa las sesiones." : st.tipo === "familiar" ? `Hasta ${st.personas} personas de la familia comparten las sesiones del mes.` : `El titular y hasta ${st.personas - 1} acompañante(s) pueden usar las sesiones.`}
        </p>
      </Paso>

      <Paso n={2} titulo="¿Qué servicios entran?" ayuda="Marca los servicios y cuántos al mes incluye la membresía.">
        <ListaServicios lista={lista} elegidos={esta("principal")} onToggle={toggle("principal")}
          fila={(s) => <span className="flex items-center gap-2 text-xs text-brand-gray"><Cantidad valor={fs("principal", s.id).quantity} onChange={(n) => cambiar("principal", s.id, { quantity: n })} /> al mes</span>} />
      </Paso>

      <Paso n={3} titulo="Extras de regalo (opcional)" ayuda="Un incentivo que va sin costo dentro de la membresía: un servicio, un producto o algo que escribas.">
        <div className="mb-3 flex flex-wrap gap-1.5">
          {([["servicios", `Servicios (${de("extra").length})`], ["consumibles", `Consumibles (${st.consumibles.length})`], ["libre", `Escrito a mano (${st.extrasLibres.length})`]] as const).map(([k, l]) => <button key={k} type="button" className={chip(pestana === k)} onClick={() => setPestana(k)}>{l}</button>)}
        </div>
        {pestana === "consumibles" && (
          <div className="rounded-xl border border-gray-200 p-1">
            {productos.map((pr) => {
              const c = st.consumibles.find((x) => x.product_id === pr.id);
              const upd = (p: Partial<typeof c & object>) => ajustar({ consumibles: st.consumibles.map((x) => (x.product_id === pr.id ? { ...x, ...p } : x)) });
              return (
                <div key={pr.id} className="flex flex-wrap items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-gray-50">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-sm text-brand-dark">
                    <input type="checkbox" checked={!!c} onChange={(e) => ajustar({ consumibles: e.target.checked ? [...st.consumibles, { product_id: pr.id, cantidad: 1, frecuencia: "mes" }] : st.consumibles.filter((x) => x.product_id !== pr.id) })} />
                    <span className="min-w-0 flex-1">{pr.name}</span><span className="text-xs text-brand-gray">{clp(pr.price)}</span>
                  </label>
                  {c && <span className="flex flex-wrap items-center gap-1.5">
                    <Cantidad valor={c.cantidad} onChange={(n) => upd({ cantidad: n })} />
                    <button type="button" className={chip(c.frecuencia === "mes")} onClick={() => upd({ frecuencia: "mes" })}>Al mes</button>
                    <button type="button" className={chip(c.frecuencia === "visita")} onClick={() => upd({ frecuencia: "visita" })}>En cada visita</button>
                  </span>}
                </div>
              );
            })}
            {!productos.length && <p className="p-3 text-sm text-brand-gray">No hay productos. Agrégalos en Inventario.</p>}
          </div>
        )}
        {pestana === "libre" && (
          <div className="space-y-2">
            {st.extrasLibres.map((x, i) => {
              const upd = (p: Partial<typeof x>) => ajustar({ extrasLibres: st.extrasLibres.map((y, j) => (j === i ? { ...y, ...p } : y)) });
              return (
                <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 p-2">
                  <input className={`${campo} min-w-[12rem] flex-1`} value={x.texto} onChange={(e) => upd({ texto: e.target.value })} placeholder="Ej: Bebida de cortesía" />
                  <input type="number" min={0} className="w-28 rounded-xl border border-gray-200 px-3 py-2.5 text-sm" value={x.valor || ""} onChange={(e) => upd({ valor: Number(e.target.value) || 0 })} placeholder="Valor $" title="Valor de referencia (opcional), para calcular el ahorro" />
                  <Cantidad valor={x.cantidad} onChange={(n) => upd({ cantidad: n })} />
                  <button type="button" className={chip(x.frecuencia === "mes")} onClick={() => upd({ frecuencia: "mes" })}>Al mes</button>
                  <button type="button" className={chip(x.frecuencia === "visita")} onClick={() => upd({ frecuencia: "visita" })}>En cada visita</button>
                  <button type="button" aria-label="Quitar" onClick={() => ajustar({ extrasLibres: st.extrasLibres.filter((_, j) => j !== i) })} className="text-brand-gray"><X className="h-4 w-4" /></button>
                </div>
              );
            })}
            <button type="button" onClick={() => ajustar({ extrasLibres: [...st.extrasLibres, { texto: "", valor: 0, cantidad: 1, frecuencia: "mes" }] })} className="text-xs font-semibold text-brand-blue">+ Agregar extra escrito</button>
          </div>
        )}
        {pestana === "servicios" && <ListaServicios lista={lista} elegidos={esta("extra")} onToggle={toggle("extra")}
          fila={(s) => {
            const x = fs("extra", s.id);
            return (
              <span className="flex flex-wrap items-center gap-1.5">
                <button type="button" className={chip(x.rule === "una_vez_al_mes")} onClick={() => cambiar("extra", s.id, { rule: "una_vez_al_mes" })}>Al mes</button>
                {x.rule === "una_vez_al_mes" && <Cantidad valor={x.quantity} onChange={(n) => cambiar("extra", s.id, { quantity: n })} />}
                <button type="button" className={chip(x.rule === "cada_sesion")} onClick={() => cambiar("extra", s.id, { rule: "cada_sesion" })}>En cada visita</button>
                <button type="button" title="El cliente elige uno de los extras marcados así en cada visita" className={chip(!!x.choice_group)} onClick={() => cambiar("extra", s.id, { choice_group: x.choice_group ? null : "A" })}>A elegir</button>
              </span>
            );
          }} />}
      </Paso>

      <Paso n={4} titulo="Valor de la membresía" ayuda="Pon el precio y mira el detalle: cuánto vale normal, el descuento y lo que sale cada servicio.">
        <div className="grid gap-3 md:grid-cols-2">
          <div className={`rounded-2xl border-2 p-4 transition ${form.mensual.on ? "border-brand-blue bg-brand-blue/5" : "border-gray-100"}`}>
            <label className="flex items-center gap-2 text-sm font-semibold text-brand-dark"><input type="checkbox" checked={form.mensual.on} onChange={(e) => set({ mensual: { ...form.mensual, on: e.target.checked } })} /> Pago mensual automático</label>
            {form.mensual.on && <label className="mt-3 block"><span className={rotulo}>Valor al mes</span><input type="number" min={0} className={campo} value={form.mensual.price} onChange={(e) => set({ mensual: { ...form.mensual, price: e.target.value } })} placeholder="$" /></label>}
          </div>
          <div className={`rounded-2xl border-2 p-4 transition ${form.prepago.on ? "border-brand-blue bg-brand-blue/5" : "border-gray-100"}`}>
            <label className="flex items-center gap-2 text-sm font-semibold text-brand-dark"><input type="checkbox" checked={form.prepago.on} onChange={(e) => set({ prepago: { ...form.prepago, on: e.target.checked } })} /> Prepago (un solo pago)</label>
            {form.prepago.on && (
              <div className="mt-3 grid grid-cols-[1fr_2fr] gap-2">
                <label><span className={rotulo}>Meses</span><input type="number" min={2} max={24} className={campo} value={form.prepago.months} onChange={(e) => set({ prepago: { ...form.prepago, months: e.target.value } })} /></label>
                <label><span className={rotulo}>Valor total</span><input type="number" min={0} className={campo} value={form.prepago.price} onChange={(e) => set({ prepago: { ...form.prepago, price: e.target.value } })} placeholder="$" /></label>
              </div>
            )}
          </div>
        </div>
        <label className="mt-3 flex flex-wrap items-center gap-2 text-sm text-brand-dark">
          Permanencia mínima <Cantidad valor={st.mesesMinimos} onChange={(n) => ajustar({ mesesMinimos: Math.min(24, n) })} /> {st.mesesMinimos === 1 ? "mes (puede cancelar cuando quiera)" : "meses antes de poder cancelar"}
        </label>

        {det.incluidos.length > 0 && (
          <div className="mt-5 overflow-x-auto rounded-2xl ring-1 ring-gray-100">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-brand-gray">
                <tr><th className="px-3 py-2 text-left font-semibold">Servicio</th><th className="px-3 py-2 text-right font-semibold">Cant. al mes</th><th className="px-3 py-2 text-right font-semibold">Precio normal</th><th className="px-3 py-2 text-right font-semibold">Subtotal</th><th className="px-3 py-2 text-right font-semibold">Valor unitario en membresía</th></tr>
              </thead>
              <tbody>
                {det.incluidos.map((f) => (
                  <tr key={f.s.service_id} className="border-t border-gray-100">
                    <td className="px-3 py-2 text-brand-dark">{nombreDe(f.s.service_id)}</td><td className="px-3 py-2 text-right">{f.cant}</td>
                    <td className="px-3 py-2 text-right">{clp(f.unitario)}</td><td className="px-3 py-2 text-right">{clp(f.normal)}</td>
                    <td className="px-3 py-2 text-right font-semibold text-brand-dark">{precioMes ? clp(f.enMembresia) : "—"}</td>
                  </tr>
                ))}
                {det.regalos.map((f) => (
                  <tr key={"r" + f.s.service_id} className="border-t border-gray-100 text-emerald-700">
                    <td className="px-3 py-2">🎁 {nombreDe(f.s.service_id)}{f.s.choice_group ? " (a elegir)" : ""}</td><td className="px-3 py-2 text-right">{f.cant}</td>
                    <td className="px-3 py-2 text-right">{clp(f.unitario)}</td><td className="px-3 py-2 text-right">{clp(f.normal)}</td><td className="px-3 py-2 text-right font-semibold">Regalo</td>
                  </tr>
                ))}
                {regalosOtros.map((r) => (
                  <tr key={r.clave} className="border-t border-gray-100 text-emerald-700">
                    <td className="px-3 py-2">{r.nombre}</td><td className="px-3 py-2 text-right">{r.cant}</td>
                    <td className="px-3 py-2 text-right">{r.unitario ? clp(r.unitario) : "—"}</td><td className="px-3 py-2 text-right">{r.unitario ? clp(r.unitario * r.cant) : "—"}</td><td className="px-3 py-2 text-right font-semibold">Regalo</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-gray-200 bg-gray-50 text-sm">
                <tr><td className="px-3 py-2" colSpan={3}>Precio normal al mes</td><td className="px-3 py-2 text-right" colSpan={2}>{clp(normalTotal)}</td></tr>
                <tr><td className="px-3 py-2" colSpan={3}>Valor membresía al mes</td><td className="px-3 py-2 text-right font-semibold" colSpan={2}>{precioMes ? clp(precioMes) : "—"}</td></tr>
                <tr className="text-emerald-700"><td className="px-3 py-2 font-semibold" colSpan={3}>Descuento para el cliente</td><td className="px-3 py-2 text-right font-bold" colSpan={2}>{precioMes ? `${clp(ahorroTotal)} (${pctTotal}%)` : "—"}</td></tr>
                {form.prepago.on && Number(form.prepago.price) > 0 && Number(form.prepago.months) > 1 && (
                  <tr><td className="px-3 py-2 text-brand-gray" colSpan={3}>Prepago {form.prepago.months} meses: por visita</td><td className="px-3 py-2 text-right" colSpan={2}>{det.visitas ? clp(Number(form.prepago.price) / (det.visitas * Number(form.prepago.months))) : "—"}</td></tr>
                )}
              </tfoot>
            </table>
          </div>
        )}
      </Paso>

      <Paso n={5} titulo="¿Cuándo vale?" ayuda="Sin nada marcado, vale siempre.">
        <CuandoVale st={st} ajustar={ajustar} mapa={mapa} />
      </Paso>

      <Paso n={6} titulo="Profesionales" ayuda="Con quién se puede usar. Sin ninguno marcado, con todos.">
        <div className="flex flex-wrap gap-1.5">
          {pros.map((p) => {
            const on = st.profesionalIds.includes(p.id);
            return <button key={p.id} type="button" className={chip(on)} onClick={() => ajustar({ profesionalIds: on ? st.profesionalIds.filter((x) => x !== p.id) : [...st.profesionalIds, p.id] })}>{p.name}</button>;
          })}
        </div>
      </Paso>

      <Paso n={7} titulo="Reservas y cambios de hora" ayuda="Cómo agenda el socio su primera cita y las siguientes dentro del mes.">
        {(() => {
          const sg = st.siguientes;
          const setSg = (p: Partial<typeof sg>) => ajustar({ siguientes: { ...sg, ...p } });
          const num = "w-14 rounded-lg bg-white px-2 py-1 text-center text-xs font-semibold text-brand-dark ring-1 ring-gray-200";
          return (
            <div className="space-y-5">
              {/* Línea de tiempo del mes */}
              <ol className="flex flex-wrap items-center gap-2 rounded-2xl bg-gradient-to-r from-brand-blue/10 to-transparent px-4 py-3 text-xs font-medium text-brand-dark">
                <li className="rounded-full bg-white px-3 py-1 shadow-sm">💳 Paga</li><li className="text-gray-400">→</li>
                <li className="rounded-full bg-white px-3 py-1 shadow-sm">✂️ 1.ª cita{sg.todasDesdeYa ? " (y las demás, si quiere)" : ""}</li><li className="text-gray-400">→</li>
                <li className="rounded-full bg-white px-3 py-1 shadow-sm">{sg.correo ? `📩 Correo a los ${sg.correoDias} días` : "🔑 Agenda con su código"}</li><li className="text-gray-400">→</li>
                <li className="rounded-full bg-white px-3 py-1 shadow-sm">✂️ 2.ª cita entre {sg.separacionMin} y {sg.separacionMax} días después</li>
              </ol>

              <div>
                <span className={rotulo}>1 · Primera cita</span>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <button type="button" className={opcion(st.reserva.modo === "al_pagar")} onClick={() => ajustar({ reserva: { ...st.reserva, modo: "al_pagar" } })}>
                    <p className="text-sm font-bold text-brand-dark">Al momento de pagar</p><p className="mt-0.5 text-xs text-brand-gray">Elige su primera hora junto con el pago{st.siguientes.todasDesdeYa ? " y, si quiere, las siguientes" : ""}.</p>
                  </button>
                  <div className={opcion(st.reserva.modo === "dias_mes")} onClick={() => ajustar({ reserva: { ...st.reserva, modo: "dias_mes" } })} role="button" tabIndex={0}>
                    <p className="text-sm font-bold text-brand-dark">Ciertos días de cada mes</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-brand-gray">
                      Del día <input type="number" min={1} max={28} className={num} value={st.reserva.diaDesde} onChange={(e) => ajustar({ reserva: { ...st.reserva, modo: "dias_mes", diaDesde: Number(e.target.value) } })} />
                      al <input type="number" min={1} max={28} className={num} value={st.reserva.diaHasta} onChange={(e) => ajustar({ reserva: { ...st.reserva, modo: "dias_mes", diaHasta: Number(e.target.value) } })} />
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <span className={rotulo}>2 · Citas siguientes (2.ª, 3.ª…)</span>
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3 rounded-2xl bg-gray-50 p-4">
                    <div><p className="text-sm font-bold text-brand-dark">🗓️ Puede reservar desde ya todas sus citas</p><p className="mt-0.5 text-xs text-brand-gray">Al pagar (o después, con su código) deja agendadas la 2.ª, 3.ª… respetando el rango entre citas.</p></div>
                    <Interruptor on={sg.todasDesdeYa} onChange={(v) => setSg({ todasDesdeYa: v })} label="Reservar todas desde ya" />
                  </div>
                  <div className="flex items-center justify-between gap-3 rounded-2xl bg-gray-50 p-4">
                    <div><p className="text-sm font-bold text-brand-dark">🔑 Agenda con su código de cliente</p><p className="mt-0.5 text-xs text-brand-gray">Con su correo y su código entra al link de reserva y agenda desde ya. El profesional se lo recuerda al terminar.</p></div>
                    <Interruptor on={sg.conCodigo} onChange={(v) => setSg({ conCodigo: v })} label="Agenda con su código" />
                  </div>
                  <div className="flex items-center justify-between gap-3 rounded-2xl bg-gray-50 p-4">
                    <div>
                      <p className="text-sm font-bold text-brand-dark">📩 Correo para agendar la siguiente</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-brand-gray">Le llega <input type="number" min={1} max={60} disabled={!sg.correo} className={num} value={sg.correoDias} onChange={(e) => setSg({ correoDias: Number(e.target.value) })} /> días después de cada visita, si aún no agendó.</p>
                    </div>
                    <Interruptor on={sg.correo} onChange={(v) => setSg({ correo: v })} label="Correo para agendar" />
                  </div>
                  <div className="rounded-2xl bg-gray-50 p-4">
                    <p className="text-sm font-bold text-brand-dark">📅 Rango permitido entre citas</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-brand-gray">
                      La siguiente cita puede ser entre <input type="number" min={0} max={90} className={num} value={sg.separacionMin} onChange={(e) => setSg({ separacionMin: Number(e.target.value) })} />
                      y <input type="number" min={1} max={90} className={num} value={sg.separacionMax} onChange={(e) => setSg({ separacionMax: Number(e.target.value) })} /> días después de la anterior.
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <span className={rotulo}>3 · Cambios de hora</span>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gray-50 p-4">
                  <div>
                    <p className="text-sm font-bold text-brand-dark">Puede mover cualquiera de sus citas</p>
                    {st.mover.on
                      ? <p className="mt-0.5 flex items-center gap-1.5 text-xs text-brand-gray">Hasta <input type="number" min={1} max={168} className={num} value={st.mover.horasAntes} onChange={(e) => ajustar({ mover: { ...st.mover, horasAntes: Number(e.target.value) } })} /> horas antes, dentro del rango permitido.</p>
                      : <p className="mt-0.5 text-xs text-brand-gray">Si está apagado, las horas no se pueden cambiar.</p>}
                  </div>
                  <Interruptor on={st.mover.on} onChange={(v) => ajustar({ mover: { ...st.mover, on: v } })} label="Puede mover su hora" />
                </div>
              </div>
            </div>
          );
        })()}
      </Paso>

      <Paso n={8} titulo="Términos y condiciones">
        <textarea rows={6} className={campo} value={st.terminos} onChange={(e) => ajustar({ terminos: e.target.value })} placeholder="Escribe las reglas de tu membresía" />
        <div className="mt-1 flex flex-wrap gap-3 text-xs">
          {!st.terminos && <button type="button" className="font-semibold text-brand-blue" onClick={() => ajustar({ terminos: TERMINOS_BASE })}>Usar texto de ejemplo</button>}
          <span className="text-brand-gray">Incluye aquí también la permanencia mínima y la regla de cambio de hora, para que el cliente las lea.</span>
        </div>
      </Paso>

      </div>

      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-brand-dark to-teal-900 p-6 text-white shadow-xl">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50">Así la ve tu cliente</p>
          <h3 className="mt-2 text-2xl font-bold tracking-tight">{form.name || "Tu membresía"}</h3>
          {form.description && <p className="mt-1 text-sm text-white/70">{form.description}</p>}
          <p className="mt-4 text-4xl font-bold tracking-tight">{precioMes ? clp(precioMes) : "$ —"}<span className="text-sm font-medium text-white/60"> / mes</span></p>
          {precioMes > 0 && ahorroTotal > 0 && <span className="mt-2 inline-block rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-bold text-emerald-300">Ahorras {clp(ahorroTotal)} al mes · {pctTotal}%</span>}
          <ul className="mt-5 space-y-2 text-sm">
            {de("principal").map((x) => <li key={x.service_id} className="flex items-center gap-2"><Check className="h-4 w-4 text-teal-300" /> {x.quantity}× {nombreDe(x.service_id)}</li>)}
            {regalosOtros.length + de("extra").length > 0 && <li className="pt-1 text-[11px] font-semibold uppercase tracking-wider text-white/50">De regalo</li>}
            {de("extra").map((x) => <li key={"e" + x.service_id} className="flex items-center gap-2 text-white/85"><Gift className="h-4 w-4 text-amber-300" /> {nombreDe(x.service_id)} {x.rule === "cada_sesion" ? "en cada visita" : `${x.quantity}× al mes`}</li>)}
            {regalosOtros.map((r) => <li key={r.clave} className="flex items-center gap-2 text-white/85"><Gift className="h-4 w-4 text-amber-300" /> {r.nombre.replace(/^\S+\s/, "")}</li>)}
            {!form.servicios.length && <li className="text-white/50">Elige los servicios en el paso 2</li>}
          </ul>
          <div className="mt-5 flex flex-wrap gap-1.5 text-[11px]">
            <span className="rounded-full bg-white/10 px-2.5 py-1">{st.tipo === "individual" ? "Individual" : `${st.tipo === "familiar" ? "Familiar" : "Mixta"} · ${st.personas} personas`}</span>
            {st.mesesMinimos > 1 && <span className="rounded-full bg-white/10 px-2.5 py-1">Mínimo {st.mesesMinimos} meses</span>}
            {st.dias.length > 0 && <span className="rounded-full bg-white/10 px-2.5 py-1">Días seleccionados</span>}
            {st.mover.on && <span className="rounded-full bg-white/10 px-2.5 py-1">Cambio de hora {st.mover.horasAntes} h antes</span>}
          </div>
        </div>

        <div className="space-y-3 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
          <div className="flex items-center justify-between gap-3">
            <div><p className="text-sm font-semibold text-brand-dark">Disponible para vender</p><p className="text-[11px] text-brand-gray">Apágala para pausarla</p></div>
            <Interruptor on={form.active} onChange={(v) => set({ active: v })} label="Disponible para vender" />
          </div>
          <button type="button" disabled={guardando} onClick={guardar} className="w-full rounded-2xl bg-brand-blue py-3.5 text-sm font-bold text-white shadow-lg shadow-brand-blue/25 transition hover:brightness-110 disabled:opacity-50">{guardando ? "Guardando…" : form.id ? "Guardar cambios" : "Crear membresía"}</button>
          {form.id && <button type="button" onClick={borrar} className="flex w-full items-center justify-center gap-1.5 rounded-2xl py-2 text-xs font-semibold text-red-500 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /> Borrar membresía</button>}
        </div>
      </aside>
      </div>
      </>}
    </div>
  );
}
