"use client";

import { useEffect, useState } from "react";
import { formatCurrency } from "@/lib/utils";
import type { ResenaDestacada } from "@/lib/resenas-destacadas";

interface Props {
  tenantId: string; tenantSlug: string; nombre: string;
  barbers: { id: string; name: string; avatar_url: string | null }[];
  onPrimero: () => void; onElegir: () => void; error: string;
}

// Primera pantalla corta para quien llega desde un anuncio: fotos, precio, reseñas y un solo botón principal.
export default function EntradaRapida({ tenantId, tenantSlug, nombre, barbers, onPrimero, onElegir, error }: Props) {
  const [precio, setPrecio] = useState<{ texto: string; valor: number } | null>(null);
  const [resenas, setResenas] = useState<ResenaDestacada[]>([]);
  const [nota, setNota] = useState<{ rating: number; total: number | null } | null>(null);

  useEffect(() => {
    if (!tenantSlug) return;
    fetch(`/api/public/services?tenant=${encodeURIComponent(tenantSlug)}`).then((r) => r.json()).then((lista) => {
      const todos = (Array.isArray(lista) ? lista : []).map((s: any) => ({ nombre: String(s.name || ""), precio: Number(s.price) })).filter((s) => s.precio > 0);
      const cortes = todos.filter((s) => /corte/i.test(s.nombre));
      const base = cortes.length ? cortes : todos;
      if (base.length) setPrecio({ texto: cortes.length ? "Cortes desde" : "Servicios desde", valor: Math.min(...base.map((s) => s.precio)) });
    }).catch(() => {});
  }, [tenantSlug]);

  useEffect(() => {
    if (!tenantId) return;
    fetch(`/api/public/resenas-destacadas?tenantId=${tenantId}`).then((r) => r.json()).then((d) => {
      setResenas(Array.isArray(d?.items) ? d.items.slice(0, 3) : []);
      if (d?.googleRating) setNota({ rating: Number(d.googleRating), total: d.googleTotal ?? null });
    }).catch(() => {});
  }, [tenantId]);

  const conFoto = barbers.filter((b) => b.avatar_url).slice(0, 5);
  return (
    <div className="text-center">
      {conFoto.length > 0 && (
        <div className="flex justify-center -space-x-3">
          {conFoto.map((b) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={b.id} src={b.avatar_url!} alt={b.name} className="h-16 w-16 rounded-full border-2 border-white object-cover shadow" />
          ))}
        </div>
      )}
      <h2 className="mt-3 text-xl font-bold text-brand-dark">{nombre}</h2>
      <p className="mt-1 text-sm text-brand-gray">
        {nota && <span>★ {nota.rating.toLocaleString("es-CL")}{nota.total ? ` (${nota.total} reseñas en Google)` : ""}{precio ? " · " : ""}</span>}
        {precio && <span className="font-semibold text-brand-dark">{precio.texto} {formatCurrency(precio.valor)}</span>}
      </p>
      <button onClick={onPrimero} className="mt-4 w-full rounded-xl bg-brand-blue px-4 py-4 text-base font-bold text-white">Reservar con el primero disponible</button>
      <button onClick={onElegir} className="mt-3 text-sm font-semibold text-brand-blue underline">Elegir mi barbero</button>
      {error && <p className="mt-3 rounded-lg bg-red-50 py-2 text-sm text-red-500">{error}</p>}
      {resenas.length > 0 && (
        <div className="mt-5 space-y-2 text-left">
          {resenas.map((r, i) => (
            <figure key={i} className="rounded-xl border border-gray-100 bg-white p-3">
              <blockquote className="line-clamp-3 text-xs text-gray-700">{"★".repeat(r.rating)} {r.texto}</blockquote>
              <figcaption className="mt-1 text-[11px] text-gray-400">{r.autor}{r.origen === "google" ? " · Google" : ""}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}
