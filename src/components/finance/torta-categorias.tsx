import { formatCurrency } from "@/lib/utils";

const COLORES = ["#0F8B8D", "#F59E0B", "#6366F1", "#EF4444", "#10B981", "#EC4899", "#8B5CF6", "#0EA5E9", "#84CC16", "#F97316", "#64748B"];

// Gráfico de torta de los gastos por sección (categoría), con su monto y porcentaje.
export function TortaCategorias({ datos }: { datos: { nombre: string; monto: number }[] }) {
  const partes = datos.filter((d) => d.monto > 0).sort((a, b) => b.monto - a.monto);
  const total = partes.reduce((s, d) => s + d.monto, 0);
  if (!total) return null;
  const R = 56, C = 2 * Math.PI * R;
  let acum = 0;
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative h-44 w-44 flex-shrink-0">
        <svg viewBox="0 0 150 150" className="h-full w-full -rotate-90" role="img" aria-label="Gastos por sección">
          {partes.map((p, i) => {
            const largo = (p.monto / total) * C;
            const el = <circle key={p.nombre} cx="75" cy="75" r={R} fill="none" strokeWidth="26" stroke={COLORES[i % COLORES.length]} strokeDasharray={`${Math.max(largo - (partes.length > 1 ? 1.2 : 0), 0.6)} ${C}`} strokeDashoffset={-acum}><title>{`${p.nombre}: ${formatCurrency(p.monto)}`}</title></circle>;
            acum += largo; return el;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-gray">Gastos</span>
          <span className="text-sm font-extrabold tabular-nums text-brand-dark">{formatCurrency(total)}</span>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-1.5">
        {partes.map((p, i) => (
          <li key={p.nombre} className="flex items-center gap-2.5 text-sm">
            <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ background: COLORES[i % COLORES.length] }} />
            <span className="min-w-0 flex-1 truncate text-brand-dark">{p.nombre}</span>
            <span className="tabular-nums text-brand-gray">{formatCurrency(p.monto)}</span>
            <span className="w-10 text-right font-bold tabular-nums text-brand-dark">{Math.round((p.monto / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
