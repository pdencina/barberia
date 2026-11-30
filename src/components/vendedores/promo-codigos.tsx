"use client";

import { useEffect, useState } from "react";
import { Copy } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { Panel, ghostButton, tableStyles } from "@/components/ui/premium";

type Fila = { codigo: string; empezaron: number; pagaron: number; gratis: number; cobrado: number; negocios: { nombre: string; plan: string; fecha: string }[] };

// Contador de la promoción con códigos de influencers.
export function PromoCodigos() {
  const { showToast } = useToast();
  const [d, setD] = useState<{ vigente: boolean; codigos: Fila[] } | null>(null);
  const [fallo, setFallo] = useState("");
  useEffect(() => {
    fetch("/api/superadmin/promo-codigos", { cache: "no-store" }).then(async (r) => { const j = await r.json().catch(() => null); if (!r.ok) setFallo(j?.error || "No se pudo cargar"); else setD(j); }).catch(() => setFallo("No se pudo cargar"));
  }, []);
  return (
    <Panel title="Códigos de promoción" subtitle={`20% menos los 3 primeros meses y el 4.º gratis · hasta el 5 de diciembre${d && !d.vigente ? " (terminada)" : ""}`} flush>
      {fallo ? <p className="px-5 pb-5 text-sm text-red-600">{fallo}</p> : !d ? <p className="px-5 pb-5 text-sm text-brand-gray">Cargando…</p> : (
        <div className={tableStyles.wrap}>
          <table className={tableStyles.table}>
            <thead className={tableStyles.thead}>
              <tr><th className={tableStyles.th}>Código</th><th className={tableStyles.thRight}>Empezaron</th><th className={tableStyles.thRight}>Pagaron</th><th className={tableStyles.thRight}>Meses gratis</th><th className={tableStyles.thRight}>Cobrado</th><th className={tableStyles.th}>Link</th></tr>
            </thead>
            <tbody className={tableStyles.tbody}>
              {d.codigos.map((f) => (
                <tr key={f.codigo} className={tableStyles.tr}>
                  <td className={tableStyles.td}>{f.codigo}{f.negocios.map((n) => <span key={n.nombre + n.fecha} className="block text-[11px] text-brand-gray">{n.nombre} · {n.plan} · {n.fecha}</span>)}</td>
                  <td className={tableStyles.tdRight}>{f.empezaron}</td>
                  <td className={tableStyles.tdRight}>{f.pagaron}</td>
                  <td className={tableStyles.tdRight}>{f.gratis}</td>
                  <td className={tableStyles.tdRight}>${Math.round(f.cobrado).toLocaleString("es-CL")}</td>
                  <td className={tableStyles.td}>
                    <button type="button" className={`${ghostButton} !px-2.5 !py-1.5 !text-xs`} onClick={() => { navigator.clipboard.writeText(`https://www.re-booking.cl/suscribirse?codigo=${f.codigo}`); showToast("Link copiado", "success"); }}><Copy className="h-3.5 w-3.5" /> Copiar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
