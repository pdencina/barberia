"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useTenant } from "@/lib/tenant-context";
import { useToast } from "@/components/ui/toast";
import { contieneSinTildes } from "@/lib/busqueda";
import { porCategoria } from "@/lib/categorias-servicios";
import { clp, resumenPrecio, type Modalidad, type PlanMembresia, type PrecioPlan, type ServicioPlan } from "@/lib/membresias";

type Servicio = { id: string; name: string; price: number; category?: string | null };
interface Form { id?: string; name: string; description: string; credits: string; max: string; active: boolean; servicios: ServicioPlan[]; mensual: { on: boolean; price: string }; prepago: { on: boolean; months: string; price: string } }
const VACIO: Form = { name: "", description: "", credits: "2", max: "", active: true, servicios: [], mensual: { on: true, price: "" }, prepago: { on: false, months: "6", price: "" } };
const campo = "w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-brand-dark outline-none focus:border-brand-blue";
const rotulo = "mb-1.5 block text-xs font-semibold text-brand-gray";
const chip = (on: boolean) => `rounded-full border px-3 py-1 text-xs font-semibold ${on ? "border-brand-blue bg-brand-blue text-white" : "border-gray-200 bg-white text-brand-gray"}`;
const MODOS: Array<[Modalidad, string]> = [["todas", "Siempre"], ["mensual", "Solo mensual"], ["prepago", "Solo prepago"]];

// Membresías: cada negocio arma sus planes (sesiones al mes, servicios incluidos, extras y formas de pago).
export default function MembresiasPage() {
  const { tenant } = useTenant();
  const { showToast } = useToast();
  const t = tenant?.id;
  const [planes, setPlanes] = useState<any[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [aviso, setAviso] = useState("");
  const [lista, setLista] = useState<Servicio[]>([]);
  const [form, setForm] = useState<Form>(VACIO);
  const [buscar, setBuscar] = useState("");
  const [guardando, setGuardando] = useState(false);
  const set = (p: Partial<Form>) => setForm((f) => ({ ...f, ...p }));

  const cargar = () => fetch(`/api/membresias?tenantId=${t}`).then((r) => r.json()).then((d) => { setPlanes(d.planes || []); setEnabled(!!d.enabled); setAviso(d.aviso || d.error || ""); }).catch(() => {});
  useEffect(() => {
    if (!t) return;
    cargar();
    fetch(`/api/services?tenantId=${t}`).then((r) => r.json()).then((d) => setLista(Array.isArray(d) ? d.filter((s: any) => !s.internal_only && s.active !== false) : [])).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t]);

  const precioDe = useMemo(() => { const m = new Map(lista.map((s) => [s.id, Number(s.price) || 0])); return (id: string) => m.get(id) || 0; }, [lista]);
  const nombreDe = (id: string) => lista.find((s) => s.id === id)?.name || "Servicio";

  const editar = (p: any) => {
    const men = (p.precios || []).find((x: any) => x.kind === "mensual");
    const pre = (p.precios || []).find((x: any) => x.kind === "prepago");
    setForm({
      id: p.id, name: p.name, description: p.description || "", credits: String(p.credits_per_month), max: p.max_members ? String(p.max_members) : "", active: p.active !== false,
      servicios: p.servicios || [],
      mensual: { on: !!men, price: men ? String(Number(men.price)) : "" },
      prepago: { on: !!pre, months: pre ? String(pre.months) : "6", price: pre ? String(Number(pre.price)) : "" },
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const marcado = (id: string) => form.servicios.find((s) => s.service_id === id);
  const toggle = (id: string, on: boolean) => {
    if (!on) return set({ servicios: form.servicios.filter((s) => s.service_id !== id) });
    const extra = form.servicios.some((s) => s.role === "principal");
    const nuevo: ServicioPlan = { service_id: id, role: extra ? "extra" : "principal", rule: extra ? "cada_sesion" : null, choice_group: null, applies_to: "todas" };
    set({ servicios: [...form.servicios, nuevo] });
  };
  const cambiar = (id: string, p: Partial<ServicioPlan>) => set({ servicios: form.servicios.map((s) => (s.service_id === id ? { ...s, ...p, ...(p.role === "principal" ? { rule: null, choice_group: null } : p.role === "extra" && !s.rule ? { rule: "cada_sesion" } : {}) } : s)) });

  const precios: PrecioPlan[] = [
    ...(form.mensual.on ? [{ kind: "mensual" as const, months: 1, price: Number(form.mensual.price) || 0, active: true }] : []),
    ...(form.prepago.on ? [{ kind: "prepago" as const, months: Number(form.prepago.months) || 0, price: Number(form.prepago.price) || 0, active: true }] : []),
  ];
  const plan: PlanMembresia = { id: form.id, name: form.name, description: form.description, credits_per_month: Number(form.credits) || 0, max_members: form.max ? Number(form.max) : null, active: form.active, servicios: form.servicios, precios };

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

  const visibles = lista.filter((s) => !buscar.trim() || contieneSinTildes(s.name, buscar));
  const grupos = porCategoria(visibles);

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-dark">Membresías</h1>
          <p className="text-sm text-brand-gray">Arma tus planes de pago mensual: cuántas sesiones, qué servicios entran y cuánto cuesta.</p>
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

      <div className="space-y-5 rounded-2xl border border-gray-100 bg-white p-5">
        <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr]">
          <label><span className={rotulo}>Nombre del plan</span><input className={campo} value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ej: Essential" /></label>
          <label><span className={rotulo}>Sesiones al mes</span><input type="number" min={1} className={campo} value={form.credits} onChange={(e) => set({ credits: e.target.value })} /></label>
          <label><span className={rotulo}>Tope de socios</span><input type="number" min={1} className={campo} value={form.max} onChange={(e) => set({ max: e.target.value })} placeholder="Sin tope" /></label>
        </div>
        <label className="block"><span className={rotulo}>Texto para el cliente (opcional)</span><textarea rows={2} className={campo} value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="Ej: Ideal si te cortas cada 15 días" /></label>

        <div>
          <span className={rotulo}>¿Qué servicios entran?</span>
          <p className="mb-2 text-xs text-brand-gray"><b>Principal</b>: gasta una sesión (ej. corte). <b>Extra</b>: va de regalo con la sesión (ej. cejas), una vez al mes o en cada sesión. Los extras con &quot;a elegir&quot; se eligen uno por sesión (ej. cejas <i>o</i> lavado).</p>
          <div className="rounded-xl border border-gray-200">
            <div className="border-b border-gray-100 p-2"><input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar servicio" className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-blue" /></div>
            <div className="max-h-[28rem] overflow-y-auto p-1">
              {grupos.map((g) => (
                <div key={g.nombre}>
                  {(grupos.length > 1 || g.nombre !== "Sin categoría") && <div className="mt-1 rounded-lg bg-gray-50 px-2 py-1.5 text-xs font-bold uppercase tracking-wide text-brand-dark">{g.nombre}</div>}
                  {g.items.map((s) => {
                    const m = marcado(s.id);
                    return (
                      <div key={s.id} className="rounded-lg px-2 py-1.5 hover:bg-gray-50">
                        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-brand-dark">
                          <input type="checkbox" checked={!!m} onChange={(e) => toggle(s.id, e.target.checked)} />
                          <span className="min-w-0 flex-1">{s.name}</span><span className="text-xs text-brand-gray">{clp(Number(s.price) || 0)}</span>
                        </label>
                        {m && (
                          <div className="ml-7 mt-1.5 flex flex-wrap gap-1.5">
                            <button type="button" className={chip(m.role === "principal")} onClick={() => cambiar(s.id, { role: "principal" })}>Principal</button>
                            <button type="button" className={chip(m.role === "extra")} onClick={() => cambiar(s.id, { role: "extra" })}>Extra</button>
                            {m.role === "extra" && <>
                              <span className="mx-1 self-center text-gray-300">|</span>
                              <button type="button" className={chip(m.rule === "una_vez_al_mes")} onClick={() => cambiar(s.id, { rule: "una_vez_al_mes" })}>1 vez al mes</button>
                              <button type="button" className={chip(m.rule === "cada_sesion")} onClick={() => cambiar(s.id, { rule: "cada_sesion" })}>En cada sesión</button>
                              <button type="button" className={chip(!!m.choice_group)} onClick={() => cambiar(s.id, { choice_group: m.choice_group ? null : "A" })}>A elegir</button>
                            </>}
                            <span className="mx-1 self-center text-gray-300">|</span>
                            {MODOS.map(([k, l]) => <button key={k} type="button" className={chip(m.applies_to === k)} onClick={() => cambiar(s.id, { applies_to: k })}>{l}</button>)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
              {!lista.length && <p className="p-3 text-sm text-brand-gray">No hay servicios. Créalos primero en Servicios.</p>}
            </div>
          </div>
        </div>

        <div>
          <span className={rotulo}>Formas de pago</span>
          <div className="grid gap-3 md:grid-cols-2">
            {([["mensual", "Pago mensual automático"], ["prepago", "Prepago (un solo pago)"]] as const).map(([k, l]) => {
              const on = form[k].on;
              const p = precios.find((x) => x.kind === k);
              const r = p && p.price > 0 ? resumenPrecio(plan, p, precioDe) : null;
              return (
                <div key={k} className={`rounded-xl border p-4 ${on ? "border-brand-blue" : "border-gray-200"}`}>
                  <label className="flex items-center gap-2 text-sm font-semibold text-brand-dark"><input type="checkbox" checked={on} onChange={(e) => set({ [k]: { ...form[k], on: e.target.checked } } as any)} /> {l}</label>
                  {on && (
                    <div className="mt-3 space-y-2">
                      {k === "prepago" && <label className="block"><span className={rotulo}>Meses</span><input type="number" min={2} max={24} className={campo} value={form.prepago.months} onChange={(e) => set({ prepago: { ...form.prepago, months: e.target.value } })} /></label>}
                      <label className="block"><span className={rotulo}>{k === "mensual" ? "Precio al mes" : "Precio total"}</span><input type="number" min={0} className={campo} value={form[k].price} onChange={(e) => set({ [k]: { ...form[k], price: e.target.value } } as any)} placeholder="$" /></label>
                      {r && (
                        <p className="text-xs leading-relaxed text-brand-gray">
                          {r.sesiones} sesiones · <b className="text-brand-dark">{clp(r.porSesion)} por sesión</b><br />
                          Precio normal {clp(r.normal)} → ahorro <b className="text-emerald-700">{clp(r.ahorro)}</b>
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {form.servicios.length > 0 && (
          <div className="rounded-xl bg-gray-50 p-4 text-sm text-brand-dark">
            <b>{form.name || "Este plan"}</b>: {form.credits || 0} sesiones al mes de {form.servicios.filter((s) => s.role === "principal").map((s) => nombreDe(s.service_id)).join(" o ") || "—"}
            {form.servicios.filter((s) => s.role === "extra").map((s) => <span key={s.service_id + s.applies_to}> · {nombreDe(s.service_id)} {s.rule === "una_vez_al_mes" ? "1 vez al mes" : "en cada sesión"}{s.choice_group ? " (a elegir)" : ""}{s.applies_to !== "todas" ? ` (solo ${s.applies_to})` : ""}</span>)}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={guardando} onClick={guardar} className="rounded-xl bg-brand-blue px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{guardando ? "Guardando…" : form.id ? "Guardar cambios" : "Crear membresía"}</button>
          <label className="flex items-center gap-2 text-sm text-brand-gray"><input type="checkbox" checked={form.active} onChange={(e) => set({ active: e.target.checked })} /> Disponible para vender</label>
          {form.id && <button type="button" onClick={borrar} className="ml-auto flex items-center gap-1 text-sm text-red-600"><Trash2 className="h-4 w-4" /> Borrar</button>}
        </div>
      </div>
    </div>
  );
}
