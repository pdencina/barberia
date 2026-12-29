"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { EmptyIcons, SuccessMark } from "@/components/ui/empty-state";
import { BookingReschedule } from "@/components/booking-reschedule";
import { MOTIVOS_CLIENTE, NOTA_MINIMA } from "@/lib/cancel-reasons";

export default function CancelPage() {
  const params = useParams();
  const [status, setStatus] = useState<"confirm" | "loading" | "success" | "error">("confirm");
  const [errorMsg, setErrorMsg] = useState("");
  const [motivo, setMotivo] = useState("");
  const [nota, setNota] = useState("");
  // Hora nueva cuando el cliente ya cambió la cita aquí mismo. Desde ese momento la página no ofrece cancelar:
  // antes seguía mostrando «Sí, cancelar» y un cliente que quería cambiar de horario canceló la cita que recién había movido.
  const [reagendada, setReagendada] = useState<string | null>(null);
  // Cada aumento vuelve a montar el selector de hora ya abierto (botón «Cambiar la hora» del aviso de abajo).
  const [abrirCambio, setAbrirCambio] = useState(0);
  const quiereOtroHorario = motivo === "otro_horario";
  // Hora actual de la cita (hora de pared de Chile escrita como UTC): la página dice exactamente qué hora se cancela.
  const [inicio, setInicio] = useState<string | null>(null);
  const [correoEnviado, setCorreoEnviado] = useState(false);
  const horaCita = inicio ? (() => {
    const d = new Date(String(inicio).replace(" ", "T").replace(/(\+00(:00)?|Z)?$/, "Z"));
    if (isNaN(d.getTime())) return null;
    const dia = d.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
    return `${dia} a las ${d.toISOString().slice(11, 16)}`;
  })() : null;
  // Negocio de la cita: los botones de reagendar llevan SIEMPRE a ese negocio (antes iban a /booking sin negocio y la página quedaba cargando).
  const [negocio, setNegocio] = useState<{ name: string; slug: string } | null>(null);
  useEffect(() => {
    fetch(`/api/public/cancel?id=${encodeURIComponent(String(params.id))}`, { cache: "no-store" }).then((r) => r.json()).then((d) => { setNegocio(d?.negocio || null); setInicio(d?.inicio || null); }).catch(() => {});
  }, [params.id]);
  const urlReservar = negocio ? `/booking?tenant=${encodeURIComponent(negocio.slug)}` : null;

  const [aviso, setAviso] = useState("");
  const handleCancel = async () => {
    setAviso("");
    if (reagendada) return; // la cita ya se movió: no se cancela desde esta misma pantalla
    if (motivo === "otro" && nota.trim().length < NOTA_MINIMA) { setAviso(`Cuéntanos brevemente el motivo (al menos ${NOTA_MINIMA} letras) o elige otra opción.`); return; }
    setStatus("loading");

    const res = await fetch("/api/public/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ appointmentId: params.id, reason: motivo || undefined, note: motivo === "otro" ? nota : undefined, expectedStart: inicio || undefined }),
    });

    const data = await res.json();

    if (res.ok) {
      if (data.negocio) setNegocio(data.negocio);
      setCorreoEnviado(!!data.correoEnviado);
      setStatus("success");
    } else if (res.status === 400) {
      setAviso(data.error || "Revisa los datos e intenta de nuevo."); // se puede corregir sin salir
      setStatus("confirm");
    } else {
      setErrorMsg(data.error || "Error al cancelar");
      setStatus("error");
    }
  };

  return (
    <div className="min-h-screen bg-brand-light flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-2xl border border-gray-200 shadow-xl p-6 text-center">
        <img src="/logo-horizontal.png" alt="re-booking" className="h-10 mx-auto mb-6" />

        {status === "confirm" && (
          <>
            <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-amber-50 ring-4 ring-amber-100 flex items-center justify-center">
              <EmptyIcons.agendaEmpty className="w-6 h-6 text-amber-600" strokeWidth={1.75} />
            </div>
            <h2 className="text-lg font-bold text-brand-dark">Gestionar tu cita</h2>
            <div className="mt-4 mb-5">
              <BookingReschedule key={abrirCambio} appointmentId={String(params.id)} initialOpen={abrirCambio > 0} onDone={(s) => setReagendada(s)} />
            </div>
            {reagendada ? (
              <p className="text-sm text-brand-gray">
                Listo, tu cita quedó en la nueva hora y te enviamos un correo con el cambio. No necesitas hacer nada más.
              </p>
            ) : (<>
            <h3 className="text-sm font-semibold text-brand-dark">¿Prefieres cancelar?</h3>
            <p className="text-sm text-brand-gray mt-2 mb-4">
              {horaCita ? <>Vas a cancelar tu cita del <strong className="text-brand-dark">{horaCita}</strong>. </> : null}
              Esta acción no se puede deshacer.
            </p>
            <div className="mb-5 text-left">
              <label className="mb-1 block text-xs font-medium text-brand-gray">¿Por qué cancelas? (opcional)</label>
              <select value={motivo} onChange={(e) => setMotivo(e.target.value)} className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-brand-dark">
                <option value="">Prefiero no decir</option>
                {MOTIVOS_CLIENTE.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
              </select>
              {motivo === "otro" && (
                <textarea value={nota} onChange={(e) => setNota(e.target.value)} maxLength={300} rows={2} placeholder="Cuéntanos brevemente cuál fue el motivo"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-brand-dark" />
              )}
              {quiereOtroHorario && (
                <div className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  Para cambiar de horario no necesitas cancelar: cambia la hora y conservas tu cita y tu abono.
                  <button type="button" onClick={() => { setMotivo(""); setAbrirCambio((n) => n + 1); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                    className="mt-2 block w-full rounded-lg bg-brand-blue py-2 text-sm font-semibold text-white">
                    Cambiar la hora
                  </button>
                </div>
              )}
            </div>
            {aviso && <p role="alert" className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">{aviso}</p>}
            <div className="flex gap-3">
              {urlReservar && (
                <a href={urlReservar} className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm text-brand-gray hover:bg-gray-50 flex items-center justify-center">
                  Volver
                </a>
              )}
              <button
                onClick={handleCancel}
                className="flex-1 py-2.5 bg-red-500 text-white rounded-xl text-sm font-medium hover:bg-red-600"
              >
                {quiereOtroHorario ? "Cancelar de todas formas" : "Si, cancelar"}
              </button>
            </div>
            </>)}
          </>
        )}

        {status === "loading" && (
          <div className="py-8">
            <div className="w-8 h-8 border-2 border-brand-blue border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm text-brand-gray mt-3">Cancelando...</p>
          </div>
        )}

        {status === "success" && (
          <>
            <SuccessMark size={64} className="mb-4" />
            <h2 className="text-lg font-bold text-brand-dark">Cita cancelada</h2>
            <p className="text-sm text-brand-gray mt-2 mb-6">
              Tu cita ha sido cancelada exitosamente.{correoEnviado ? " Te enviamos un correo confirmando la cancelación." : ""} Puedes reagendar cuando quieras.
            </p>
            {urlReservar && (
              <a href={urlReservar} className="block w-full py-2.5 bg-brand-blue text-white rounded-xl text-sm font-medium hover:bg-blue-700">
                Agendar nueva cita{negocio ? ` en ${negocio.name}` : ""}
              </a>
            )}
          </>
        )}

        {status === "error" && (
          <>
            <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-red-50 ring-4 ring-red-100 flex items-center justify-center">
              <EmptyIcons.error className="w-6 h-6 text-red-500" strokeWidth={1.75} />
            </div>
            <h2 className="text-lg font-bold text-brand-dark">No se pudo cancelar</h2>
            <p className="text-sm text-red-500 mt-2 mb-4">{errorMsg}</p>
            <button onClick={() => setStatus("confirm")} className="mb-2 block w-full rounded-xl bg-brand-blue py-2.5 text-sm font-medium text-white">Volver a intentar</button>
            {urlReservar && (
              <a href={urlReservar} className="block w-full py-2.5 border border-gray-200 rounded-xl text-sm text-brand-gray hover:bg-gray-50">
                Reservar otra hora
              </a>
            )}
          </>
        )}
      </div>
    </div>
  );
}
