// Pantallas de entrada y cierre del asistente inicial y su barra de avance. Solo dibujan: la lógica vive en la página.
import { ArrowRight, Building2, Check, Clock, Scissors, Users } from "lucide-react";

const PASOS = ["Bienvenida", "Negocio", "Equipo", "Servicios", "Horarios", "Listo"];

const TAREAS = [
  { icono: Building2, titulo: "Tu negocio", texto: "Nombre, rubro y logo" },
  { icono: Users, titulo: "Tu equipo", texto: "Quiénes atienden" },
  { icono: Scissors, titulo: "Tus servicios", texto: "Precios y duración" },
  { icono: Clock, titulo: "Tus horarios", texto: "Cuándo atiendes" },
];

export function BarraAvance({ paso }: { paso: number }) {
  return (
    <div className="mb-6" role="progressbar" aria-valuemin={1} aria-valuemax={PASOS.length} aria-valuenow={paso + 1} aria-label={`Paso ${paso + 1} de ${PASOS.length}: ${PASOS[paso]}`}>
      <div className="mb-2 flex items-baseline justify-between">
        <span className="text-sm font-semibold text-brand-dark">{PASOS[paso]}</span>
        <span className="text-xs text-brand-gray">{paso + 1} de {PASOS.length}</span>
      </div>
      <div className="flex gap-1.5">
        {PASOS.map((nombre, i) => (
          <div key={nombre} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i <= paso ? "bg-brand-blue" : "bg-gray-200 dark:bg-white/10"}`} />
        ))}
      </div>
    </div>
  );
}

function Portada({ titulo, bajada, children }: { titulo: string; bajada: string; children?: React.ReactNode }) {
  return (
    <div className="relative overflow-hidden bg-brand-blue px-6 py-10 text-center text-white md:px-10 md:py-14">
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-white/10" />
      <div aria-hidden className="pointer-events-none absolute -bottom-28 -left-16 h-64 w-64 rounded-full bg-black/10" />
      <div className="relative">
        {children}
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">{titulo}</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/85 md:text-base">{bajada}</p>
      </div>
    </div>
  );
}

function BotonPrincipal({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="group inline-flex w-full items-center justify-center gap-2 rounded-full bg-brand-blue px-8 py-3.5 font-semibold text-white shadow-lg shadow-brand-blue/25 transition hover:opacity-90 active:scale-[0.99] disabled:opacity-60 sm:w-auto"
    >
      {children} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}

export function PasoBienvenida({ negocio, onComenzar }: { negocio?: string; onComenzar: () => void }) {
  return (
    <div>
      <Portada titulo={negocio ? `Hola, ${negocio}` : "Hola"} bajada="Bienvenido a re-booking. Dejemos tu negocio listo para recibir reservas." />
      <div className="p-6 md:p-10">
        <ul className="grid gap-3 sm:grid-cols-2">
          {TAREAS.map(({ icono: Icono, titulo, texto }) => (
            <li key={titulo} className="flex items-center gap-3 rounded-2xl border border-gray-100 p-4 dark:border-white/10">
              <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-brand-blue/10 text-brand-blue">
                <Icono className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-brand-dark">{titulo}</span>
                <span className="block text-xs text-brand-gray">{texto}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-8 text-center">
          <BotonPrincipal onClick={onComenzar}>Comenzar</BotonPrincipal>
          <p className="mt-3 text-xs text-brand-gray">Toma pocos minutos y puedes cambiar todo después en Configuración.</p>
        </div>
      </div>
    </div>
  );
}

export function PasoFinal({ negocio, saving, onFinalizar }: { negocio?: string; saving: boolean; onFinalizar: () => void }) {
  return (
    <div>
      <Portada titulo="¡Todo listo!" bajada={`Ya configuraste lo básico de ${negocio ?? "tu negocio"}.`}>
        <span className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-white text-brand-blue">
          <Check className="h-8 w-8" strokeWidth={3} />
        </span>
      </Portada>
      <div className="p-6 text-center md:p-10">
        <p className="mx-auto mb-6 max-w-md text-sm text-brand-gray">Puedes ajustar cualquier detalle desde Configuración, Equipo o Servicios cuando quieras.</p>
        <BotonPrincipal onClick={onFinalizar} disabled={saving}>{saving ? "Entrando..." : "Ir a mi panel"}</BotonPrincipal>
      </div>
    </div>
  );
}
