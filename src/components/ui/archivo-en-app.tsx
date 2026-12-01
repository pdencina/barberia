"use client";

import { useState } from "react";
import { createPortal } from "react-dom";

// Dentro de la app del celular no existen las descargas: ni "Recibo PDF" en otra pestaña ni <a download> hacen nada.
// Aqui el archivo se prepara y despues se entrega con el menu de compartir del telefono (Guardar en Archivos,
// WhatsApp, correo, imprimir). Son dos toques porque el telefono solo deja compartir justo despues de un toque.
// En el navegador normal no se usa: todo sigue igual.

type Estado = { fase: "preparando" } | { fase: "listo"; archivo: File } | { fase: "error"; mensaje: string };

const SIN_COMPARTIR = "Este teléfono no permite guardar archivos desde la app. Entra a re-booking.cl en el navegador (Safari o Chrome) y descárgalo ahí.";

export function useArchivoEnApp() {
  const [estado, setEstado] = useState<Estado | null>(null);

  // origen: la direccion del archivo, o una funcion que lo genera en el telefono.
  const entregar = async (origen: string | (() => Promise<Blob>), nombre: string) => {
    setEstado({ fase: "preparando" });
    try {
      let blob: Blob;
      if (typeof origen === "string") {
        const res = await fetch(origen, { cache: "no-store" });
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          setEstado({ fase: "error", mensaje: d?.error || "No se pudo generar el archivo" });
          return;
        }
        blob = await res.blob();
      } else blob = await origen();
      const archivo = new File([blob], nombre, { type: blob.type.split(";")[0] || "application/pdf" });
      const puede = typeof navigator.share === "function" && !!navigator.canShare?.({ files: [archivo] });
      setEstado(puede ? { fase: "listo", archivo } : { fase: "error", mensaje: SIN_COMPARTIR });
    } catch {
      setEstado({ fase: "error", mensaje: "No se pudo generar el archivo. Revisa tu conexión." });
    }
  };

  const compartir = async (archivo: File) => {
    try {
      await navigator.share({ files: [archivo] });
      setEstado(null);
    } catch (e: any) {
      if (e?.name !== "AbortError") setEstado({ fase: "error", mensaje: SIN_COMPARTIR }); // AbortError: cerro el menu
    }
  };

  const hoja = estado
    ? createPortal(
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] md:items-center" onClick={() => setEstado(null)}>
          <div role="dialog" aria-modal="true" className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-5 text-center" onClick={(e) => e.stopPropagation()}>
            {estado.fase === "preparando" && <p className="text-sm font-semibold text-brand-dark">Preparando tu archivo…</p>}
            {estado.fase === "listo" && (
              <>
                <p className="text-sm font-semibold text-brand-dark">Tu archivo está listo</p>
                <p className="break-all text-xs text-brand-gray">{estado.archivo.name}</p>
                <button type="button" onClick={() => compartir(estado.archivo)} className="w-full rounded-xl bg-brand-blue px-4 py-3 text-sm font-bold text-white">
                  Guardar o enviar
                </button>
              </>
            )}
            {estado.fase === "error" && <p className="text-sm text-brand-dark">{estado.mensaje}</p>}
            <button type="button" onClick={() => setEstado(null)} className="w-full rounded-xl px-4 py-2 text-sm font-semibold text-brand-gray">Cerrar</button>
          </div>
        </div>,
        document.body,
      )
    : null;

  return { entregar, hoja };
}
