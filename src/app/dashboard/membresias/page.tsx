"use client";

import { useEffect, useMemo, useState } from "react";
import { Minus, Plus, Trash2, X } from "lucide-react";
import { useTenant } from "@/lib/tenant-context";
import { useToast } from "@/components/ui/toast";
import { contieneSinTildes } from "@/lib/busqueda";
import { porCategoria } from "@/lib/categorias-servicios";
import { DIAS, horariosFlojos, nivelesPorDia, type DemandMap } from "@/lib/demand-map";
import { AJUSTES_VACIOS, TERMINOS_BASE, clp, detalleValor, type AjustesPlan, type PlanMembresia, type PrecioPlan, type ServicioPlan } from "@/lib/membresias";

type Servicio = { id: string; name: string; price: number; category?: string | null };
interface Form { id?: string; name: string; description: string; max: string; active: boolean; servicios: ServicioPlan[]; mensual: { on: boolean; price: string }; prepago: { on: boolean; months: string; price: string }; settings: AjustesPlan }
const VACIO: Form = { name: "", description: "", max: "", active: true, servicios: [], mensual: { on: true, price: "" }, prepago: { on: false, months: "6", price: "" }, settings: AJUSTES_VACIOS };
const campo = "w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-blue";
const rotulo = "mb-1.5 block text-xs font-semibold text-brand-gray";
const chip = (on: boolean) => `rounded-full border px-3.5 py-1.5 text-xs font-semibold ${on ? "border-brand-blue bg-brand-blue text-white" : "border-gray-200 bg-white text-brand-gray"}`;

function Paso({ n, titulo, ayuda, children }: { n: number; titulo: string; ayuda?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-gray-100 bg-white p-5">
      <div className="mb-3 flex items-start gap-3">
        <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-brand-blue text-sm font-bold text-white">{n}</span>
        <div><h2 className="font-semibold text-brand-dark">{titulo}</h2>{ayuda && <p className="text-xs text-brand-gray">{ayuda}</p>}</div>
      </div>
      {children}
    </section>
  );
}

function Cantidad({ valor, onChange }: { valor: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center rounded-full border border-gray-200">
      <button type="button" aria-label="Menos" className="p-1.5 text-brand-gray" onClick={() => onChange(Math.max(1, valor - 1))}><Minus className="h-3.5 w-3.5" /></button>
      <span className="w-6 text-center text-sm font-semibold text-brand-dark">{valor}</span>
      <button type="button" aria-label="Más" className="p-1.5 text-brand-gray" onClick={() => onChange(Math.min(60, valor + 1))}><Plus className="h-3.5 w-3.5" /></button>
    </div>
  );
}

// Lista de servicios con casilla y cantidad. Sirve para los incluidos y para los regalos.
function ListaServicios({ lista, elegidos, onToggle, fila }: { lista: Servicio[]; elegidos: (id: string) => boolean; onToggle: (id: string, on: boolean) => void; fila: (s: Servicio) => React.ReactNode }) {
  const [buscar, setBuscar] = useState("");
  const visibles = lista.filter((s) => !buscar.trim() || contieneSinTildes(s.name, buscar));
  const grupos = porCategoria(visibles);
  return (
    <div className="rounded-xl border border-gray-200">
      <div className="border-b border-gray-100 p-2"><input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar servicio" className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-blue" /></div>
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
      settings: { ...AJUSTES_VACIOS, ...(p.settings || {}), consumibles: p.settings?.consumibles || [], extrasLibres: p.settings?.extrasLibres || [], reserva: { ...AJUSTES_VACIOS.reserva, ...(p.settings?.reserva || {}) }, mover: { ...AJUSTES_VACIOS.mover, ...(p.settings?.mover || {}) } },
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

  const niveles = mapa ? nivelesPorDia(mapa) : null;
  const flojos = mapa ? horariosFlojos(mapa, [], 6) : [];
  const diasFlojos = niveles ? Array.from(niveles.entries()).filter(([, v]) => v.nivel === "flojo").map(([d]) => d) : [];
  const toggleDia = (d: number) => ajustar({ dias: st.dias.includes(d) ? st.dias.filter((x) => x !== d) : [...st.dias, d].sort() });
  const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-dark">Membresías</h1>
          <p className="text-sm text-brand-gray">Arma tu membresía de pago mensual paso a paso.</p>
        </div>
        <button type="button" onClick={interruptor} className={chip(enabled)} aria-pressed={enabled}>{enabled ? "Activadas para el negocio" : "Apagadas (solo tú las ves)"}</button>
      </div>
      {aviso && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{aviso}</p>}

      <div className="flex gap-2 overflow-x-auto pb-1">
        <button type="button" onClick={() => setForm(VACIO)} className="flex flex-shrink-0 items-center gap-1.5 rounded-full bg-brand-blue px-4 py-2 text-sm font-semibold text-white"><Plus className="h-4 w-4" /> Nueva membresía</button>
        {planes.map((p) => (
          <button key={p.id} type="button" onClick={() => editar(p)} className={`flex-shrink-0 rounded-full border px-4 py-2 text-sm font-semibold ${form.id === p.id ? "border-brand-blue text-brand-blue" : "border-gray-200 text-brand-dark"} ${p.active === false ? "opacity-50" : ""}`}>{p.name}</button>
        ))}
      </div>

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
          <div className={`rounded-xl border p-4 ${form.mensual.on ? "border-brand-blue" : "border-gray-200"}`}>
            <label className="flex items-center gap-2 text-sm font-semibold text-brand-dark"><input type="checkbox" checked={form.mensual.on} onChange={(e) => set({ mensual: { ...form.mensual, on: e.target.checked } })} /> Pago mensual automático</label>
            {form.mensual.on && <label className="mt-3 block"><span className={rotulo}>Valor al mes</span><input type="number" min={0} className={campo} value={form.mensual.price} onChange={(e) => set({ mensual: { ...form.mensual, price: e.target.value } })} placeholder="$" /></label>}
          </div>
          <div className={`rounded-xl border p-4 ${form.prepago.on ? "border-brand-blue" : "border-gray-200"}`}>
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
          <div className="mt-4 overflow-x-auto rounded-xl border border-gray-100">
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

      <Paso n={5} titulo="¿Cuándo vale?" ayuda="Fechas de la promoción, días y horario. Sin nada marcado, vale siempre.">
        <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
          <div className="space-y-3">
            <div>
              <span className={rotulo}>Rangos de fecha</span>
              {st.rangos.map((r, i) => (
                <div key={i} className="mb-2 flex items-center gap-2">
                  <input type="date" className={campo} value={r.desde} onChange={(e) => ajustar({ rangos: st.rangos.map((x, j) => (j === i ? { ...x, desde: e.target.value } : x)) })} />
                  <span className="text-xs text-brand-gray">a</span>
                  <input type="date" className={campo} value={r.hasta} onChange={(e) => ajustar({ rangos: st.rangos.map((x, j) => (j === i ? { ...x, hasta: e.target.value } : x)) })} />
                  <button type="button" aria-label="Quitar rango" onClick={() => ajustar({ rangos: st.rangos.filter((_, j) => j !== i) })} className="text-brand-gray"><X className="h-4 w-4" /></button>
                </div>
              ))}
              <button type="button" onClick={() => ajustar({ rangos: [...st.rangos, { desde: "", hasta: "" }] })} className="text-xs font-semibold text-brand-blue">+ Agregar rango de fechas</button>
            </div>
            <div>
              <span className={rotulo}>Días de la semana</span>
              <div className="flex flex-wrap gap-1.5">{DIAS.map((d, i) => <button key={d} type="button" className={chip(st.dias.includes(i + 1))} onClick={() => toggleDia(i + 1)}>{d}</button>)}</div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label><span className={rotulo}>Horario: desde</span><input type="time" className={campo} value={st.horaDesde} onChange={(e) => ajustar({ horaDesde: e.target.value })} /></label>
              <label><span className={rotulo}>hasta</span><input type="time" className={campo} value={st.horaHasta} onChange={(e) => ajustar({ horaHasta: e.target.value })} /></label>
            </div>
          </div>
          <div className="rounded-xl bg-amber-50 p-4 text-sm">
            <p className="font-semibold text-amber-900">Días y horas más lentos</p>
            <p className="mb-2 text-xs text-amber-800">Según tus reservas de las últimas 8 semanas (Mapa de demanda). Toca para usarlos.</p>
            {!mapa && <p className="text-xs text-amber-800">Aún no hay datos suficientes.</p>}
            {diasFlojos.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {diasFlojos.map((d) => <button key={d} type="button" className={chip(st.dias.includes(d))} onClick={() => toggleDia(d)}>{DIAS[d - 1]}</button>)}
                <button type="button" className="text-xs font-semibold text-amber-900 underline" onClick={() => ajustar({ dias: diasFlojos })}>Usar solo estos</button>
              </div>
            )}
            <ul className="space-y-1">
              {flojos.map((f) => (
                <li key={`${f.dow}-${f.hour}`}>
                  <button type="button" className="text-left text-xs text-amber-900 hover:underline" onClick={() => ajustar({ dias: Array.from(new Set([...st.dias, f.dow])).sort(), horaDesde: st.horaDesde && st.horaDesde < hh(f.hour) ? st.horaDesde : hh(f.hour), horaHasta: st.horaHasta && st.horaHasta > hh(f.hour + 1) ? st.horaHasta : hh(f.hour + 1) })}>
                    {DIAS[f.dow - 1]} {hh(f.hour)} · {f.avg.toFixed(1)} reservas/semana
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Paso>

      <Paso n={6} titulo="Profesionales" ayuda="Con quién se puede usar. Sin ninguno marcado, con todos.">
        <div className="flex flex-wrap gap-1.5">
          {pros.map((p) => {
            const on = st.profesionalIds.includes(p.id);
            return <button key={p.id} type="button" className={chip(on)} onClick={() => ajustar({ profesionalIds: on ? st.profesionalIds.filter((x) => x !== p.id) : [...st.profesionalIds, p.id] })}>{p.name}</button>;
          })}
        </div>
      </Paso>

      <Paso n={7} titulo="Reservas y cambios de hora">
        <span className={rotulo}>¿Cuándo reserva sus horas del mes?</span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" className={chip(st.reserva.modo === "al_pagar")} onClick={() => ajustar({ reserva: { ...st.reserva, modo: "al_pagar" } })}>Al momento de pagar</button>
          <button type="button" className={chip(st.reserva.modo === "dias_mes")} onClick={() => ajustar({ reserva: { ...st.reserva, modo: "dias_mes" } })}>Ciertos días de cada mes</button>
          {st.reserva.modo === "dias_mes" && (
            <span className="ml-1 flex items-center gap-2 text-sm text-brand-gray">
              del día <input type="number" min={1} max={28} className="w-16 rounded-lg border border-gray-200 px-2 py-1" value={st.reserva.diaDesde} onChange={(e) => ajustar({ reserva: { ...st.reserva, diaDesde: Number(e.target.value) } })} />
              al <input type="number" min={1} max={28} className="w-16 rounded-lg border border-gray-200 px-2 py-1" value={st.reserva.diaHasta} onChange={(e) => ajustar({ reserva: { ...st.reserva, diaHasta: Number(e.target.value) } })} />
            </span>
          )}
        </div>
        <label className="mt-4 flex flex-wrap items-center gap-2 text-sm text-brand-dark">
          <input type="checkbox" checked={st.mover.on} onChange={(e) => ajustar({ mover: { ...st.mover, on: e.target.checked } })} /> Puede mover su hora
          {st.mover.on && <>hasta <input type="number" min={1} max={168} className="w-16 rounded-lg border border-gray-200 px-2 py-1" value={st.mover.horasAntes} onChange={(e) => ajustar({ mover: { ...st.mover, horasAntes: Number(e.target.value) } })} /> horas antes</>}
        </label>
      </Paso>

      <Paso n={8} titulo="Términos y condiciones">
        <textarea rows={6} className={campo} value={st.terminos} onChange={(e) => ajustar({ terminos: e.target.value })} placeholder="Escribe las reglas de tu membresía" />
        <div className="mt-1 flex flex-wrap gap-3 text-xs">
          {!st.terminos && <button type="button" className="font-semibold text-brand-blue" onClick={() => ajustar({ terminos: TERMINOS_BASE })}>Usar texto de ejemplo</button>}
          <span className="text-brand-gray">Incluye aquí también la permanencia mínima y la regla de cambio de hora, para que el cliente las lea.</span>
        </div>
      </Paso>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 rounded-2xl border border-gray-100 bg-white/95 p-4 backdrop-blur">
        <button type="button" disabled={guardando} onClick={guardar} className="rounded-xl bg-brand-blue px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{guardando ? "Guardando…" : form.id ? "Guardar cambios" : "Crear membresía"}</button>
        <label className="flex items-center gap-2 text-sm text-brand-gray"><input type="checkbox" checked={form.active} onChange={(e) => set({ active: e.target.checked })} /> Disponible para vender</label>
        {precioMes > 0 && normalTotal > 0 && <span className="text-sm text-emerald-700">Descuento {pctTotal}%</span>}
        {form.id && <button type="button" onClick={borrar} className="ml-auto flex items-center gap-1 text-sm text-red-600"><Trash2 className="h-4 w-4" /> Borrar</button>}
      </div>
    </div>
  );
}
