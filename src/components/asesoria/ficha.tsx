import type { CitaA } from "@/components/asesoria/portal";

// Lo que el negocio contó antes de la reunión.
export function FichaCita({ intake }: { intake: CitaA["intake"] }) {
  const datos: [string, string | undefined][] = [["Negocio", intake.situacion], ["Contador", intake.contador], ["Equipo", intake.trabajadores], ["Fecha límite", intake.plazo ? intake.plazo.split("-").reverse().join("/") : ""]];
  return (
    <div className="space-y-3 text-sm text-brand-dark">
      <div><p className="text-xs font-semibold text-brand-gray">Qué necesita resolver</p><p className="whitespace-pre-wrap break-words">{intake.necesidad}</p></div>
      <div><p className="text-xs font-semibold text-brand-gray">Preguntas</p><ol className="list-decimal space-y-1 pl-5">{(intake.preguntas || []).map((p, i) => <li key={i} className="break-words">{p}</li>)}</ol></div>
      <dl className="grid grid-cols-2 gap-3">{datos.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-xs font-semibold text-brand-gray">{k}</dt><dd className="break-words">{v}</dd></div>)}</dl>
    </div>
  );
}
