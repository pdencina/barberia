"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, Gift, Loader2, X } from "lucide-react";
import { clp } from "@/lib/membresias";

// Página pública de venta: /membresias?tenant=<slug>
export function VentaMembresias() {
  const slug = useSearchParams().get("tenant") || "";
  const [d, setD] = useState<any>(null);
  const [elegido, setElegido] = useState<{ plan: any; kind: "mensual" | "prepago" } | null>(null);
  const [f, setF] = useState({ nombre: "", email: "", telefono: "", acepta: false });
  const [verTerminos, setVerTerminos] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { if (slug) fetch(`/api/public/membresias?slug=${encodeURIComponent(slug)}`).then((r) => r.json()).then(setD).catch(() => setD({ error: "No se pudo cargar" })); }, [slug]);

  const pagar = async () => {
    if (!elegido) return;
    setEnviando(true); setError("");
    const r = await fetch("/api/public/membresias/suscribir", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, planId: elegido.plan.id, kind: elegido.kind, ...f }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.url) { setEnviando(false); return setError(j.error || "No se pudo iniciar el pago"); }
    window.location.href = j.url;
  };

  if (!slug) return <Centro>Falta el negocio en el enlace.</Centro>;
  if (!d) return <Centro><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></Centro>;
  if (d.error) return <Centro>{d.error}</Centro>;

  const campo = "w-full rounded-2xl bg-gray-50 px-4 py-3 text-sm outline-none ring-1 ring-transparent focus:bg-white focus:ring-gray-300";
  return (
    <main className="min-h-screen bg-gray-50">
      <header className="bg-gradient-to-br from-slate-900 via-slate-800 to-teal-900 px-5 pb-24 pt-10 text-center text-white">
        {d.negocio?.logo_url && <img src={d.negocio.logo_url} alt="" className="mx-auto mb-4 h-16 w-16 rounded-2xl bg-white object-contain p-1" />}
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/60">{d.negocio?.name}</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight md:text-4xl">Membresías</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-white/70">Tus servicios de siempre, con un pago mensual y precio preferente.</p>
      </header>

      <section className="mx-auto -mt-16 grid max-w-5xl gap-5 px-4 pb-16 md:grid-cols-2 lg:grid-cols-3">
        {d.cerrado || !d.planes?.length ? (
          <div className="col-span-full rounded-3xl bg-white p-8 text-center text-sm text-gray-500 shadow-sm">Por ahora no hay membresías disponibles.</div>
        ) : d.planes.map((p: any) => {
          const incl = p.servicios.filter((s: any) => s.role === "principal");
          const reg = p.servicios.filter((s: any) => s.role === "extra");
          const visitas = incl.reduce((t: number, s: any) => t + (s.quantity || 1), 0);
          return (
            <article key={p.id} className="flex flex-col rounded-3xl bg-white p-6 shadow-[0_10px_40px_-15px_rgba(0,0,0,0.2)] ring-1 ring-gray-100">
              <h2 className="text-xl font-bold tracking-tight text-gray-900">{p.name}</h2>
              {p.description && <p className="mt-1 text-sm text-gray-500">{p.description}</p>}
              <ul className="mt-5 space-y-2 text-sm text-gray-700">
                {incl.map((s: any) => <li key={s.service_id} className="flex gap-2"><Check className="h-4 w-4 flex-shrink-0 text-teal-600" /> {s.quantity}× {s.name} al mes</li>)}
                {reg.map((s: any) => <li key={"r" + s.service_id} className="flex gap-2"><Gift className="h-4 w-4 flex-shrink-0 text-amber-500" /> {s.name} {s.rule === "cada_sesion" ? "en cada visita" : `${s.quantity}× al mes`}{s.choice_group ? " (a elegir)" : ""}</li>)}
                {(p.settings?.consumibles || []).map((c: any) => <li key={c.product_id} className="flex gap-2"><Gift className="h-4 w-4 flex-shrink-0 text-amber-500" /> {c.name} {c.frecuencia === "visita" ? "en cada visita" : `${c.cantidad}× al mes`}</li>)}
                {(p.settings?.extrasLibres || []).map((x: any, i: number) => <li key={"l" + i} className="flex gap-2"><Gift className="h-4 w-4 flex-shrink-0 text-amber-500" /> {x.texto}</li>)}
              </ul>
              <div className="mt-auto space-y-2 pt-6">
                {p.precios.map((x: any) => (
                  <button key={x.kind} type="button" disabled={p.agotado} onClick={() => { setElegido({ plan: p, kind: x.kind }); setError(""); }}
                    className={`w-full rounded-2xl p-4 text-left transition ${x.kind === "mensual" ? "bg-gray-900 text-white hover:bg-gray-800" : "bg-gray-50 text-gray-900 ring-1 ring-gray-200 hover:ring-gray-300"} disabled:opacity-40`}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold">{x.kind === "mensual" ? "Pago mensual" : `Prepago ${x.months} meses`}</span>
                      <span className="text-xl font-bold">{clp(Number(x.price))}<span className="text-xs font-medium opacity-60">{x.kind === "mensual" ? "/mes" : ""}</span></span>
                    </div>
                    {visitas > 0 && <p className="mt-0.5 text-xs opacity-60">{clp(Number(x.price) / (visitas * (x.kind === "mensual" ? 1 : x.months)))} por visita</p>}
                  </button>
                ))}
                {p.agotado && <p className="text-center text-xs font-semibold text-red-500">Sin cupos por ahora</p>}
                {(p.settings?.mesesMinimos || 1) > 1 && <p className="text-center text-[11px] text-gray-400">Permanencia mínima {p.settings.mesesMinimos} meses</p>}
              </div>
            </article>
          );
        })}
      </section>

      {elegido && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm sm:items-center" onClick={() => !enviando && setElegido(null)}>
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">{elegido.kind === "mensual" ? "Pago mensual automático" : `Prepago ${elegido.plan.precios.find((x: any) => x.kind === "prepago")?.months} meses`}</p>
                <h3 className="text-xl font-bold text-gray-900">{elegido.plan.name}</h3>
              </div>
              <button type="button" aria-label="Cerrar" onClick={() => setElegido(null)} className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-3">
              <input className={campo} placeholder="Nombre y apellido" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} autoComplete="name" />
              <input className={campo} placeholder="Correo" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" />
              <input className={campo} placeholder="Celular (opcional)" type="tel" value={f.telefono} onChange={(e) => setF({ ...f, telefono: e.target.value })} autoComplete="tel" />
              <label className="flex items-start gap-2.5 text-xs text-gray-600">
                <input type="checkbox" className="mt-0.5" checked={f.acepta} onChange={(e) => setF({ ...f, acepta: e.target.checked })} />
                <span>Acepto los <button type="button" className="font-semibold underline" onClick={() => setVerTerminos(!verTerminos)}>términos y condiciones</button>{elegido.kind === "mensual" ? " y el cobro automático mensual" : ""}.</span>
              </label>
              {verTerminos && <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-2xl bg-gray-50 p-3 font-sans text-xs text-gray-600">{elegido.plan.settings?.terminos || "El negocio no agregó términos."}</pre>}
              {error && <p className="rounded-2xl bg-red-50 px-3 py-2 text-xs text-red-600">{error}</p>}
              <button type="button" disabled={enviando || !f.acepta} onClick={pagar} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gray-900 py-3.5 text-sm font-bold text-white disabled:opacity-40">
                {enviando && <Loader2 className="h-4 w-4 animate-spin" />} Ir a pagar con Mercado Pago
              </button>
              <p className="text-center text-[11px] text-gray-400">Después de pagar recibes tu código de cliente para agendar tus horas.</p>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function Centro({ children }: { children: React.ReactNode }) {
  return <main className="flex min-h-screen items-center justify-center bg-gray-50 p-6 text-center text-sm text-gray-500">{children}</main>;
}
