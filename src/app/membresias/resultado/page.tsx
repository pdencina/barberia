"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Clock, Copy, Loader2, XCircle } from "lucide-react";

function Resultado() {
  const q = useSearchParams();
  const [d, setD] = useState<any>(null);
  const [copiado, setCopiado] = useState(false);
  const cargar = () => fetch(`/api/public/membresias/estado?m=${q.get("m")}&s=${q.get("s")}`).then((r) => r.json()).then(setD).catch(() => setD({ error: "No se pudo revisar" }));
  useEffect(() => { cargar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  // Mercado Pago a veces tarda unos segundos en confirmar: se vuelve a preguntar.
  useEffect(() => { if (d?.estado !== "pending") return; const t = setTimeout(cargar, 4000); return () => clearTimeout(t); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [d]);

  if (!d) return <Caja><Loader2 className="mx-auto h-8 w-8 animate-spin text-gray-400" /><p className="mt-3 text-sm text-gray-500">Revisando tu pago…</p></Caja>;
  if (d.error) return <Caja><XCircle className="mx-auto h-10 w-10 text-red-400" /><p className="mt-3 text-sm text-gray-600">{d.error}</p></Caja>;
  if (d.estado === "active") return (
    <Caja>
      <CheckCircle2 className="mx-auto h-12 w-12 text-teal-500" />
      <h1 className="mt-3 text-2xl font-bold text-gray-900">¡Bienvenido, {String(d.nombre || "").split(" ")[0]}!</h1>
      <p className="mt-1 text-sm text-gray-500">Ya eres socio de <b>{d.plan}</b> en {d.negocio?.name}.</p>
      <div className="mt-6 rounded-3xl bg-gray-900 p-5 text-white">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/50">Tu código de cliente</p>
        <p className="mt-1 font-mono text-4xl font-bold tracking-[0.3em]">{d.codigo}</p>
        <button type="button" onClick={() => { navigator.clipboard?.writeText(d.codigo); setCopiado(true); }} className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs"><Copy className="h-3.5 w-3.5" /> {copiado ? "Copiado" : "Copiar"}</button>
      </div>
      <p className="mt-4 text-xs text-gray-500">Guárdalo: con tu correo y este código agendas tus horas{d.ajustes?.todasDesdeYa ? ", incluso todas las del mes desde ya" : ""}.</p>
      {d.negocio?.slug && <a href={`/membresias/agendar?tenant=${d.negocio.slug}&e=${encodeURIComponent(d.email || "")}`} className="mt-5 block rounded-2xl bg-teal-600 py-3.5 text-sm font-bold text-white">Agendar mis horas</a>}
    </Caja>
  );
  if (d.estado === "pending") return <Caja><Clock className="mx-auto h-10 w-10 text-amber-400" /><p className="mt-3 text-sm text-gray-600">Estamos esperando la confirmación de Mercado Pago. Esta página se actualiza sola.</p></Caja>;
  return <Caja><XCircle className="mx-auto h-10 w-10 text-red-400" /><p className="mt-3 text-sm text-gray-600">El pago no se completó. Puedes intentarlo de nuevo desde el enlace de membresías.</p>{d.negocio?.slug && <a className="mt-4 block text-sm font-semibold text-teal-700" href={`/membresias?tenant=${d.negocio.slug}`}>Volver</a>}</Caja>;
}

function Caja({ children }: { children: React.ReactNode }) {
  return <main className="flex min-h-screen items-center justify-center bg-gray-50 p-5"><div className="w-full max-w-sm rounded-3xl bg-white p-8 text-center shadow-[0_10px_40px_-15px_rgba(0,0,0,0.2)]">{children}</div></main>;
}

export default function Page() { return <Suspense fallback={null}><Resultado /></Suspense>; }
