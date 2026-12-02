"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarClock, Check, Loader2, LogOut } from "lucide-react";

const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const fechaLarga = (f: string) => new Date(f + "T12:00:00").toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" });
const hora = (iso: string) => String(iso).slice(11, 16);

// Área del socio: /membresias/agendar?tenant=<slug>. Entra con correo + código y agenda o mueve sus horas.
function Agendar() {
  const q = useSearchParams();
  const slug = q.get("tenant") || "";
  const clave = `rb_socio_${slug}`;
  const [cred, setCred] = useState({ email: q.get("e") || "", codigo: "" });
  const [d, setD] = useState<any>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  // Formulario de agendar / mover
  const [moviendo, setMoviendo] = useState<any>(null);
  const [serviceId, setServiceId] = useState("");
  const [barberId, setBarberId] = useState("");
  const [fecha, setFecha] = useState("");
  const [slots, setSlots] = useState<string[] | null>(null);
  const [motivo, setMotivo] = useState("");
  const [listo, setListo] = useState("");

  const llamar = (cuerpo: any) => fetch("/api/public/membresias/socio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, ...cred, ...cuerpo }) }).then(async (r) => ({ ok: r.ok, j: await r.json().catch(() => ({})) }));
  const ver = async (c = cred) => {
    setCargando(true); setError("");
    const r = await fetch("/api/public/membresias/socio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, ...c, accion: "ver" }) });
    const j = await r.json().catch(() => ({}));
    setCargando(false);
    if (!r.ok) { setError(j.error || "No se pudo entrar"); localStorage.removeItem(clave); return; }
    localStorage.setItem(clave, JSON.stringify(c));
    setD(j);
    setServiceId((x) => x || j.cupos?.find((c: any) => c.quedan > 0)?.serviceId || "");
    setBarberId((x) => x || (j.profesionales?.length === 1 ? j.profesionales[0].id : ""));
  };
  useEffect(() => { try { const g = JSON.parse(localStorage.getItem(clave) || "null"); if (g?.email && g?.codigo) { setCred(g); ver(g); } } catch {} /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  // Fechas posibles: del período, desde hoy, solo días permitidos (las demás reglas las revisa el servidor).
  const fechas = useMemo(() => {
    if (!d) return [];
    const out: string[] = [];
    const hoy = new Date(); hoy.setHours(12, 0, 0, 0);
    for (let i = 0; i < 62 && out.length < 31; i++) {
      const x = new Date(hoy); x.setDate(x.getDate() + i);
      const f = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
      if (f < d.periodo.inicio) continue;
      if (f >= d.periodo.fin) break;
      const ds = x.getDay() === 0 ? 7 : x.getDay();
      if (d.reglas.dias?.length && !d.reglas.dias.includes(ds)) continue;
      if (d.reglas.rangos?.length && !d.reglas.rangos.some((r: any) => f >= r.desde && f <= r.hasta)) continue;
      out.push(f);
    }
    return out;
  }, [d]);

  useEffect(() => {
    if (!fecha || (!moviendo && (!serviceId || !barberId))) return;
    setSlots(null); setMotivo("");
    llamar(moviendo ? { accion: "mover", citaId: moviendo.id, date: fecha, soloHoras: true } : { accion: "horas", serviceId, barberId, date: fecha })
      .then(({ ok, j }) => { setSlots(ok ? j.slots || [] : []); setMotivo(ok ? j.motivo || "" : j.error || ""); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fecha, serviceId, barberId, moviendo]);

  const confirmar = async (start: string) => {
    setCargando(true); setMotivo("");
    const { ok, j } = await llamar(moviendo ? { accion: "mover", citaId: moviendo.id, date: fecha, start } : { accion: "agendar", serviceId, barberId, date: fecha, start });
    setCargando(false);
    if (!ok) return setMotivo(j.error || "No se pudo");
    setListo(`${moviendo ? "Hora movida" : "Hora agendada"}: ${fechaLarga(fecha)} a las ${hora(start)}`);
    setFecha(""); setSlots(null); setMoviendo(null);
    ver();
  };

  const campo = "w-full rounded-2xl bg-gray-50 px-4 py-3 text-sm outline-none ring-1 ring-transparent focus:bg-white focus:ring-gray-300";
  const pill = (on: boolean) => `rounded-full px-4 py-2 text-sm font-semibold transition ${on ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`;

  if (!d) return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 p-5">
      <form className="w-full max-w-sm space-y-3 rounded-3xl bg-white p-8 shadow-[0_10px_40px_-15px_rgba(0,0,0,0.2)]" onSubmit={(e) => { e.preventDefault(); ver(); }}>
        <CalendarClock className="mx-auto h-10 w-10 text-teal-600" />
        <h1 className="text-center text-xl font-bold text-gray-900">Agenda tus horas</h1>
        <p className="text-center text-xs text-gray-500">Entra con el correo de tu membresía y tu código de cliente.</p>
        <input className={campo} type="email" placeholder="Correo" value={cred.email} onChange={(e) => setCred({ ...cred, email: e.target.value })} autoComplete="email" />
        <input className={`${campo} text-center font-mono text-lg uppercase tracking-[0.4em]`} placeholder="CÓDIGO" maxLength={6} value={cred.codigo} onChange={(e) => setCred({ ...cred, codigo: e.target.value.toUpperCase() })} />
        {error && <p className="rounded-2xl bg-red-50 px-3 py-2 text-xs text-red-600">{error}</p>}
        <button disabled={cargando} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gray-900 py-3.5 text-sm font-bold text-white disabled:opacity-50">{cargando && <Loader2 className="h-4 w-4 animate-spin" />} Entrar</button>
      </form>
    </main>
  );

  const proximas = d.citas.filter((c: any) => c.fecha >= new Date().toISOString().slice(0, 10) && c.estado !== "completed");
  const pasadas = d.citas.filter((c: any) => !proximas.includes(c));
  const quedanTotal = d.cupos.reduce((t: number, c: any) => t + c.quedan, 0);

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <header className="bg-gradient-to-br from-slate-900 via-slate-800 to-teal-900 px-5 pb-20 pt-8 text-white">
        <div className="mx-auto flex max-w-2xl items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/50">{d.negocio?.name}</p>
            <h1 className="mt-1 text-2xl font-bold">Hola, {String(d.nombre).split(" ")[0]}</h1>
            <p className="text-sm text-white/70">{d.plan} · válida hasta el {fechaLarga(d.periodo.fin)}</p>
          </div>
          <button type="button" aria-label="Salir" onClick={() => { localStorage.removeItem(clave); setD(null); }} className="rounded-full bg-white/10 p-2"><LogOut className="h-4 w-4" /></button>
        </div>
      </header>

      <div className="mx-auto -mt-14 max-w-2xl space-y-4 px-4">
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {d.cupos.map((c: any) => (
            <div key={c.serviceId} className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-gray-100">
              <p className="truncate text-xs font-semibold text-gray-500">{c.name}</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">{c.quedan}<span className="text-sm font-medium text-gray-400"> de {c.total}</span></p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full bg-teal-500" style={{ width: `${c.total ? (c.usadas / c.total) * 100 : 0}%` }} /></div>
            </div>
          ))}
        </section>

        {listo && <p className="flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700"><Check className="h-4 w-4" /> {listo}</p>}

        {proximas.length > 0 && (
          <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
            <h2 className="mb-3 text-sm font-bold text-gray-900">Tus próximas horas</h2>
            <ul className="space-y-2">
              {proximas.map((c: any) => (
                <li key={c.id} className={`flex items-center justify-between gap-3 rounded-2xl p-3 ${moviendo?.id === c.id ? "bg-teal-50 ring-1 ring-teal-200" : "bg-gray-50"}`}>
                  <div><p className="text-sm font-semibold capitalize text-gray-900">{fechaLarga(c.fecha)} · {hora(c.inicio)}</p><p className="text-xs text-gray-500">{c.servicio} con {c.profesional}</p></div>
                  {d.reglas.mover?.on && <button type="button" onClick={() => { setMoviendo(moviendo?.id === c.id ? null : c); setFecha(""); setSlots(null); setListo(""); }} className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 ring-1 ring-gray-200">{moviendo?.id === c.id ? "No mover" : "Mover"}</button>}
                </li>
              ))}
            </ul>
            {d.reglas.mover?.on && <p className="mt-2 text-[11px] text-gray-400">Puedes mover una hora hasta {d.reglas.mover.horasAntes} horas antes.</p>}
          </section>
        )}

        {(moviendo || quedanTotal > 0) && (
          <section className="space-y-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
            <h2 className="text-sm font-bold text-gray-900">{moviendo ? `Nueva hora para ${fechaLarga(moviendo.fecha)}` : "Agendar una hora"}</h2>
            {!moviendo && d.cupos.length > 1 && (
              <div className="flex flex-wrap gap-2">{d.cupos.filter((c: any) => c.quedan > 0).map((c: any) => <button key={c.serviceId} type="button" className={pill(serviceId === c.serviceId)} onClick={() => setServiceId(c.serviceId)}>{c.name}</button>)}</div>
            )}
            {!moviendo && d.profesionales.length > 1 && (
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400">Profesional</p>
                <div className="flex flex-wrap gap-2">{d.profesionales.map((p: any) => <button key={p.id} type="button" className={pill(barberId === p.id)} onClick={() => setBarberId(p.id)}>{p.name}</button>)}</div>
              </div>
            )}
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400">Día</p>
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                {fechas.map((f) => {
                  const x = new Date(f + "T12:00:00");
                  return (
                    <button key={f} type="button" onClick={() => setFecha(f)} className={`flex w-14 flex-shrink-0 flex-col items-center rounded-2xl py-2.5 transition ${fecha === f ? "bg-gray-900 text-white" : "bg-gray-50 text-gray-700 hover:bg-gray-100"}`}>
                      <span className="text-[10px] font-semibold uppercase opacity-60">{DIAS[x.getDay()]}</span><span className="text-lg font-bold">{x.getDate()}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            {fecha && (
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400">Hora</p>
                {slots === null ? <Loader2 className="h-5 w-5 animate-spin text-gray-400" /> : slots.length ? (
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                    {slots.map((s) => <button key={s} type="button" disabled={cargando} onClick={() => confirmar(s)} className="rounded-xl bg-gray-50 py-2.5 text-sm font-semibold text-gray-800 ring-1 ring-gray-100 hover:bg-gray-900 hover:text-white disabled:opacity-50">{hora(s)}</button>)}
                  </div>
                ) : null}
                {motivo && <p className="mt-2 rounded-2xl bg-amber-50 px-3 py-2 text-xs text-amber-800">{motivo}</p>}
              </div>
            )}
            {!moviendo && (!serviceId || !barberId) && <p className="text-xs text-gray-400">Elige {!serviceId ? "el servicio" : "el profesional"} para ver las horas.</p>}
            <p className="text-[11px] text-gray-400">Entre una hora y otra: de {d.reglas.siguientes.separacionMin} a {d.reglas.siguientes.separacionMax} días.</p>
          </section>
        )}

        {pasadas.length > 0 && (
          <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
            <h2 className="mb-2 text-sm font-bold text-gray-900">Visitas anteriores</h2>
            <ul className="space-y-1 text-xs text-gray-500">{pasadas.map((c: any) => <li key={c.id} className="capitalize">{fechaLarga(c.fecha)} · {c.servicio}</li>)}</ul>
          </section>
        )}
      </div>
    </main>
  );
}

export default function Page() { return <Suspense fallback={null}><Agendar /></Suspense>; }
