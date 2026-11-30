"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Monitor, Smartphone } from "lucide-react";
import { BLOQUES, COLOR_ADORNOS, COLORES_EDITABLES, ESCALA_MAX, ESCALA_MIN, MEDIDAS_DEFECTO, OPCIONES, temaPorId, TEMAS, TARJETAS_DEFECTO, OPACIDAD_MIN, OPACIDAD_MAX, type DisenoAgenda, type Medidas, type Tarjetas } from "@/lib/diseno-agenda";
import { THEMES } from "@/lib/themes";
import { BannerEncuadre } from "@/components/settings/banner-encuadre";
import { useToast } from "@/components/ui/toast";
import { Spinner } from "@/components/ui/spinner";

// Super admin: cómo se ve la página de reservas (decoración, colores, tarjetas y etiquetas), general o por negocio, con vista previa real.
interface Datos { general: DisenoAgenda; propios: Record<string, DisenoAgenda>; negocios: { id: string; name: string; slug: string }[] }

const PANTALLAS = { celular: { ancho: 390, alto: 760 }, pc: { ancho: 1280, alto: 900 } };
const caja = "rounded-2xl border border-gray-100 bg-white p-4 space-y-3";

function Elegir<T extends string>({ titulo, opciones, valor, onChange }: { titulo: string; opciones: readonly (readonly [T, string])[]; valor: T; onChange: (v: T) => void }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-brand-gray">{titulo}</p>
      <div className="flex flex-wrap gap-1.5">
        {opciones.map(([v, n]) => (
          <button key={v} type="button" aria-pressed={valor === v} onClick={() => onChange(v)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${valor === v ? "border-brand-blue bg-brand-blue/10 text-brand-blue" : "border-gray-200 bg-white text-brand-gray"}`}>{n}</button>
        ))}
      </div>
    </div>
  );
}

// Deslizador de un tamaño; «Original» lo deja como viene.
function Medida({ titulo, valor, original, min, max, paso, unidad, onChange }: { titulo: string; valor: number | null; original: number; min: number; max: number; paso: number; unidad: string; onChange: (v: number | null) => void }) {
  const cambiado = valor !== null && !(unidad === "%" && valor === 100);
  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-brand-gray">{titulo}</span>
        <span className="flex items-center gap-2">
          {cambiado && <button type="button" onClick={() => onChange(unidad === "%" ? 100 : null)} className="font-semibold text-brand-gray underline">Original</button>}
          <span className="w-16 text-right font-bold tabular-nums text-brand-blue">{cambiado ? `${valor}${unidad}` : "Original"}</span>
        </span>
      </div>
      <input type="range" aria-label={titulo} min={min} max={max} step={paso} value={valor ?? original} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full accent-[hsl(var(--brand-blue))]" />
    </div>
  );
}

export default function DisenoAgendaPage() {
  const { showToast } = useToast();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [fallo, setFallo] = useState("");
  const [alcance, setAlcance] = useState(""); // "" = general; si no, id del negocio
  const [muestra, setMuestra] = useState(""); // negocio que se usa para ver el diseño general
  const [borrador, setBorrador] = useState<DisenoAgenda | null>(null);
  const [pantalla, setPantalla] = useState<"celular" | "pc">("celular");
  const [guardando, setGuardando] = useState(false);
  const [recarga, setRecarga] = useState(0); // vuelve a cargar la vista previa tras guardar la portada
  const marco = useRef<HTMLIFrameElement>(null);
  const contenedor = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(360);

  const cargar = useCallback(async (para: string) => {
    const r = await fetch("/api/superadmin/diseno-agenda", { cache: "no-store" }).catch(() => null);
    const d = await r?.json().catch(() => null);
    if (!r?.ok) { setFallo(d?.error || "No se pudo cargar"); return; }
    setDatos(d); setBorrador((para && d.propios[para]) || d.general);
    setMuestra((m) => m || (d.negocios.find((n: any) => /levels/i.test(n.name)) || d.negocios[0])?.id || "");
  }, []);
  useEffect(() => { cargar(""); }, [cargar]);

  // La vista previa es la página de reservas de verdad: se le envía el borrador (no publica nada).
  const enviar = useCallback(() => { if (borrador) marco.current?.contentWindow?.postMessage({ type: "rb-diseno", diseno: borrador }, window.location.origin); }, [borrador]);
  useEffect(() => { enviar(); }, [enviar]);
  useEffect(() => {
    const oir = (e: MessageEvent) => { if (e.origin === window.location.origin && e.data?.type === "rb-diseno-listo") enviar(); };
    window.addEventListener("message", oir);
    return () => window.removeEventListener("message", oir);
  }, [enviar]);
  useEffect(() => {
    const el = contenedor.current;
    if (!el) return;
    const o = new ResizeObserver(() => setAncho(el.clientWidth));
    o.observe(el); setAncho(el.clientWidth);
    return () => o.disconnect();
  }, [datos]);

  if (fallo) return <p className="p-6 text-sm text-red-600">{fallo}</p>;
  if (!datos || !borrador) return <div className="flex justify-center py-16"><Spinner /></div>;

  const propio = alcance ? datos.propios[alcance] : undefined;
  const publicado = propio || datos.general;
  const cambios = JSON.stringify(borrador) !== JSON.stringify(publicado);
  const negocio = datos.negocios.find((n) => n.id === (alcance || muestra));
  const t = borrador.tarjetas;
  const poner = (p: Partial<DisenoAgenda>) => setBorrador({ ...borrador, ...p });
  const tarjetas = (p: Partial<Tarjetas>) => poner({ tarjetas: { ...t, ...p } });
  const cambiarAlcance = (id: string) => {
    if (cambios && !window.confirm("Tienes cambios sin publicar. ¿Descartarlos?")) return;
    setAlcance(id); setBorrador((id && datos.propios[id]) || datos.general);
  };

  const guardar = async (cuerpo: object, mensaje: string) => {
    setGuardando(true);
    const r = await fetch("/api/superadmin/diseno-agenda", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    if (!r?.ok) showToast(d?.error || "No se pudo guardar", "error");
    else { showToast(mensaje, "success"); await cargar(alcance); }
    setGuardando(false);
  };

  const cual = pantalla === "celular" ? "movil" : "pc";
  const nombrePantalla = pantalla === "celular" ? "celular" : "PC";
  const m = borrador.medidas[cual];
  const medidas = (v: Partial<Medidas>) => poner({ medidas: { ...borrador.medidas, [cual]: { ...m, ...v } } });
  const escalaDe = (k: keyof Medidas, titulo: string, max = ESCALA_MAX) => <Medida key={k} titulo={titulo} valor={m[k]} original={100} min={ESCALA_MIN} max={max} paso={5} unidad="%" onChange={(v) => medidas({ [k]: v ?? 100 })} />;
  const selectorPantalla = (
    <div className="flex gap-1.5">
      {([["celular", "Celular", Smartphone], ["pc", "PC", Monitor]] as const).map(([v, n, Icono]) => (
        <button key={v} type="button" aria-pressed={pantalla === v} onClick={() => setPantalla(v)} className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${pantalla === v ? "border-brand-blue bg-brand-blue/10 text-brand-blue" : "border-gray-200 text-brand-gray"}`}><Icono className="h-3.5 w-3.5" /> {n}</button>
      ))}
    </div>
  );
  const p = PANTALLAS[pantalla];
  const escala = Math.min(1, ancho / p.ancho);
  const nPropios = Object.keys(datos.propios).length;

  return (
    <div className="mx-auto max-w-7xl space-y-4 pb-24">
      <div>
        <h1 className="text-xl font-bold text-brand-dark">Diseño de agenda</h1>
        <p className="mt-1 text-sm text-brand-gray">Cómo se ve la página de reservas. El diseño <b>general</b> vale para todos; también puedes dar uno <b>propio</b> a un negocio.</p>
      </div>

      <div className={caja}>
        <label className="block text-xs font-semibold text-brand-gray">¿Qué quieres editar?
          <select value={alcance} onChange={(e) => cambiarAlcance(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-brand-dark">
            <option value="">General — todos los negocios</option>
            {datos.negocios.map((n) => <option key={n.id} value={n.id}>{n.name}{datos.propios[n.id] ? " · diseño propio" : ""}</option>)}
          </select>
        </label>
        {alcance ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-brand-gray">
            <span>{propio ? "Este negocio tiene un diseño propio: los cambios del general no le llegan." : "Este negocio usa el general. Si publicas aquí, quedará con diseño propio."}</span>
            {propio && <button type="button" disabled={guardando} onClick={() => guardar({ tenantId: alcance, usarGeneral: true }, "El negocio volvió al diseño general")} className="rounded-lg border border-gray-200 px-3 py-1.5 font-semibold text-brand-dark">Volver al general</button>}
          </div>
        ) : nPropios > 0 && <p className="text-xs text-amber-700">{nPropios} negocio(s) con diseño propio no cambian al publicar el general.</p>}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <div className={caja}>
            <h2 className="text-sm font-bold text-brand-dark">Época del año</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {TEMAS.map((x) => {
                const activo = borrador.tema === x.id;
                return (
                  <button key={x.id} type="button" aria-pressed={activo} onClick={() => poner({ tema: x.id, opacidad: x.id === publicado.tema ? publicado.opacidad : x.opacidad })}
                    className={`rounded-xl border p-2.5 text-left ${activo ? "border-brand-blue bg-brand-blue/10" : "border-gray-200 bg-white"}`}>
                    <span className="flex items-center justify-between gap-2 text-sm font-bold text-brand-dark">{x.nombre}{activo && <Check className="h-4 w-4 flex-shrink-0 text-brand-blue" />}</span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-brand-gray">{x.epoca}</span>
                  </button>
                );
              })}
            </div>
            <label className="block text-xs font-semibold text-brand-gray">
              <span className="flex justify-between"><span>Opacidad de los adornos ({temaPorId(borrador.tema).nombre})</span><span className="tabular-nums text-brand-blue">{borrador.opacidad}%</span></span>
              <input type="range" min={OPACIDAD_MIN} max={OPACIDAD_MAX} step={5} value={borrador.opacidad} onChange={(e) => poner({ opacidad: Number(e.target.value) })} className="mt-2 w-full accent-[hsl(var(--brand-blue))]" />
            </label>
            <Elegir titulo="Color de los adornos" opciones={COLOR_ADORNOS} valor={borrador.colorAdornos} onChange={(colorAdornos) => poner({ colorAdornos })} />
            <label className="flex items-center gap-2 text-sm text-brand-dark"><input type="checkbox" checked={borrador.movimiento} onChange={(e) => poner({ movimiento: e.target.checked })} /> Adornos en movimiento</label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-brand-blue/40 bg-brand-blue/5 p-3">
            <p className="text-sm text-brand-dark">Ajustando tamaños para: <b>{nombrePantalla}</b></p>
            {selectorPantalla}
          </div>

          <div className={caja}>
            <h2 className="text-sm font-bold text-brand-dark">Tarjetas de profesionales</h2>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-gray">Forma (vale para celular y PC)</p>
            <Elegir titulo="Forma de la tarjeta" opciones={OPCIONES.forma} valor={t.forma} onChange={(forma) => tarjetas({ forma })} />
            <Elegir titulo="Forma de la foto" opciones={OPCIONES.foto} valor={t.foto} onChange={(foto) => tarjetas({ foto })} />
            <p className="border-t border-gray-100 pt-3 text-[11px] font-semibold uppercase tracking-wide text-brand-blue">Tamaño y espacios en {nombrePantalla}</p>
            {pantalla === "celular"
              ? <Elegir titulo="Profesionales por fila" opciones={OPCIONES.columnasMovil} valor={t.columnasMovil} onChange={(columnasMovil) => tarjetas({ columnasMovil })} />
              : <Elegir titulo="Tamaño de las tarjetas" opciones={OPCIONES.tamano} valor={t.tamano} onChange={(tamano) => tarjetas({ tamano })} />}
            {pantalla === "pc" && escalaDe("ancho", "Ancho de la tarjeta")}
            {escalaDe("foto", "Tamaño de la foto")}
            {escalaDe("nombre", "Tamaño del nombre")}
            <Medida titulo="Separación hacia los lados" valor={m.sepX} original={pantalla === "celular" ? 8 : 12} min={0} max={32} paso={1} unidad=" px" onChange={(sepX) => medidas({ sepX })} />
            {pantalla === "celular" && <Medida titulo="Separación entre filas" valor={m.sepY} original={8} min={0} max={32} paso={1} unidad=" px" onChange={(sepY) => medidas({ sepY })} />}
            <Medida titulo="Espacio dentro de la tarjeta (alto)" valor={m.relleno} original={pantalla === "celular" ? 10 : 24} min={0} max={32} paso={1} unidad=" px" onChange={(relleno) => medidas({ relleno })} />
          </div>

          <div className={caja}>
            <h2 className="text-sm font-bold text-brand-dark">Tamaños de lo de arriba · {nombrePantalla}</h2>
            {BLOQUES.map(([k, n]) => escalaDe(k, n))}
            <button type="button" onClick={() => medidas(MEDIDAS_DEFECTO)} className="text-xs font-semibold text-brand-gray underline">Todos los tamaños de {nombrePantalla} al original</button>
          </div>

          {negocio && <BannerEncuadre key={negocio.id} tenantId={negocio.id} titulo={`Portada de ${negocio.name} (se guarda aparte)`} className="rounded-2xl border border-gray-100 bg-white p-4" onGuardado={() => setRecarga((n) => n + 1)} />}

          <div className={caja}>
            <h2 className="text-sm font-bold text-brand-dark">Colores</h2>
            <Elegir titulo="Fondo de la página" opciones={[["", "El del negocio"] as const, ...THEMES.map((x) => [x.value as string, x.label] as const)]} valor={borrador.fondo || ""} onChange={(v) => poner({ fondo: v || null })} />
            {COLORES_EDITABLES.map(([k, nombre]) => (
              <div key={k} className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-brand-dark">{nombre}</span>
                <span className="flex items-center gap-2">
                  <input type="color" aria-label={nombre} value={t.colores[k] || "#0f8b8d"} onChange={(e) => tarjetas({ colores: { ...t.colores, [k]: e.target.value } })} className={`h-8 w-12 cursor-pointer rounded border border-gray-200 bg-white ${t.colores[k] ? "" : "opacity-30"}`} />
                  <button type="button" disabled={!t.colores[k]} onClick={() => tarjetas({ colores: { ...t.colores, [k]: null } })} className="w-24 rounded-lg border border-gray-200 py-1.5 text-xs font-semibold text-brand-gray disabled:border-transparent">{t.colores[k] ? "Automático" : "Automático ✓"}</button>
                </span>
              </div>
            ))}
            <p className="text-[11px] text-brand-gray">«Automático» respeta los colores de cada negocio. Los adornos de época usan sus propios colores.</p>
          </div>

          <div className={caja}>
            <h2 className="text-sm font-bold text-brand-dark">Etiquetas (especialidades)</h2>
            <label className="flex items-center gap-2 text-sm text-brand-dark"><input type="checkbox" checked={t.etiquetasPc} onChange={(e) => { setPantalla("pc"); tarjetas({ etiquetasPc: e.target.checked }); }} /> Mostrar en PC</label>
            <label className="flex items-center gap-2 text-sm text-brand-dark"><input type="checkbox" checked={t.etiquetasMovil} onChange={(e) => { setPantalla("celular"); tarjetas({ etiquetasMovil: e.target.checked }); }} /> Mostrar en celular</label>
            <Elegir titulo="Estilo" opciones={OPCIONES.estiloEtiqueta} valor={t.estiloEtiqueta} onChange={(estiloEtiqueta) => tarjetas({ estiloEtiqueta })} />
            <Elegir titulo="Cuántas por profesional" opciones={OPCIONES.cantidadEtiquetas} valor={t.cantidadEtiquetas} onChange={(cantidadEtiquetas) => tarjetas({ cantidadEtiquetas })} />
            <p className="text-[11px] text-brand-gray">Salen las especialidades que cada profesional tiene en su ficha. Quien no tenga ninguna, sale sin etiqueta.</p>
          </div>
          <button type="button" onClick={() => poner({ tarjetas: TARJETAS_DEFECTO, medidas: { movil: MEDIDAS_DEFECTO, pc: MEDIDAS_DEFECTO } })} className="text-xs font-semibold text-brand-gray underline">Restaurar tarjetas y tamaños originales</button>
        </div>

        <div className="min-w-0 xl:sticky xl:top-4 xl:self-start">
          <div className={caja}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-brand-dark">Vista previa</h2>
              {selectorPantalla}
            </div>
            {!alcance && (
              <label className="block text-xs text-brand-gray">Verlo con el negocio
                <select value={muestra} onChange={(e) => setMuestra(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-brand-dark">
                  {datos.negocios.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
                </select>
              </label>
            )}
            <div ref={contenedor} className="w-full">
              {negocio && (
                <div className="mx-auto overflow-hidden rounded-2xl border-4 border-gray-800" style={{ width: p.ancho * escala + 8, height: p.alto * escala + 8 }}>
                  <iframe ref={marco} key={`${negocio.slug}-${recarga}`} title={`Vista previa de ${negocio.name}`} src={`/booking?tenant=${encodeURIComponent(negocio.slug)}&vista_diseno=1`} onLoad={enviar}
                    style={{ width: p.ancho, height: p.alto, transform: `scale(${escala})`, transformOrigin: "top left", border: 0 }} />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="sticky bottom-3 z-30 flex flex-wrap items-center gap-2 rounded-2xl border border-gray-200 bg-white p-3 shadow-lg">
        <button type="button" disabled={(!cambios && !(alcance && !propio)) || guardando} onClick={() => guardar({ tenantId: alcance || null, diseno: borrador }, alcance ? `Publicado en ${negocio?.name}` : "Publicado para todos los negocios")} className="rounded-xl bg-brand-blue px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40">
          {guardando ? "Publicando…" : alcance ? `Publicar solo en ${negocio?.name}` : "Publicar para todos"}
        </button>
        {cambios && <button type="button" onClick={() => setBorrador(publicado)} className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-brand-gray">Descartar cambios</button>}
        <span className="text-xs text-brand-gray">{cambios ? "Hay cambios sin publicar." : "Todo publicado."}</span>
      </div>
    </div>
  );
}
