// «Diseño de agenda»: cómo se ve la página de reservas (decoración, colores y tarjetas). Lo maneja el super admin: uno general y, si quiere, uno por negocio.
import { isAppTheme } from "@/lib/themes";
export type TipoForma =
  | "circulo" | "cuadrado" | "triangulo" | "asterisco" | "cruz" | "arco" | "cuadradoRelleno"
  | "copo" | "pino" | "regalo" | "esfera" | "estrella" | "baston" | "campana"
  | "corazon" | "sol" | "hoja" | "flor" | "calabaza" | "murcielago" | "volantin" | "fuego" | "gota" | "paraguas";

export interface Tema { id: string; nombre: string; epoca: string; opacidad: number; cae?: TipoForma; piezas: { tipo: TipoForma; color?: string }[] }

// Sin color = usa el color principal de cada negocio.
export const TEMAS: Tema[] = [
  { id: "clasico", nombre: "Clásico", epoca: "El diseño de siempre, con el color de cada negocio", opacidad: 30, piezas: [] },
  { id: "navidad", nombre: "Navidad", epoca: "Diciembre", opacidad: 60, cae: "copo", piezas: [
    { tipo: "pino", color: "#22A05A" }, { tipo: "regalo", color: "#E0453E" }, { tipo: "esfera", color: "#E0453E" }, { tipo: "estrella", color: "#F2B92E" },
    { tipo: "baston", color: "#E0453E" }, { tipo: "campana", color: "#F2B92E" }, { tipo: "copo", color: "#7FC4EA" }, { tipo: "esfera", color: "#22A05A" } ] },
  { id: "ano_nuevo", nombre: "Año Nuevo", epoca: "Fin de diciembre y comienzos de enero", opacidad: 55, piezas: [
    { tipo: "fuego", color: "#F2B92E" }, { tipo: "estrella", color: "#F2B92E" }, { tipo: "fuego", color: "#E65A9A" }, { tipo: "circulo", color: "#7FC4EA" }, { tipo: "fuego", color: "#7C6CF0" }, { tipo: "estrella", color: "#BFC5CE" } ] },
  { id: "verano", nombre: "Verano", epoca: "Enero y febrero", opacidad: 50, piezas: [
    { tipo: "sol", color: "#F59E0B" }, { tipo: "circulo", color: "#0EA5E9" }, { tipo: "flor", color: "#F97360" }, { tipo: "arco", color: "#0EA5E9" }, { tipo: "sol", color: "#F2B92E" }, { tipo: "estrella", color: "#F97316" } ] },
  { id: "san_valentin", nombre: "San Valentín", epoca: "Febrero", opacidad: 55, piezas: [
    { tipo: "corazon", color: "#E5484D" }, { tipo: "corazon", color: "#EC6FA5" }, { tipo: "circulo", color: "#EC6FA5" }, { tipo: "corazon", color: "#F28B9B" } ] },
  { id: "otono", nombre: "Otoño", epoca: "Marzo a mayo", opacidad: 55, cae: "hoja", piezas: [
    { tipo: "hoja", color: "#D9772B" }, { tipo: "hoja", color: "#B4532A" }, { tipo: "hoja", color: "#C99A2E" }, { tipo: "circulo", color: "#B4532A" } ] },
  { id: "invierno", nombre: "Invierno", epoca: "Junio a agosto", opacidad: 50, cae: "gota", piezas: [
    { tipo: "paraguas", color: "#4C8DD9" }, { tipo: "copo", color: "#7FC4EA" }, { tipo: "gota", color: "#4C8DD9" }, { tipo: "copo", color: "#A9B8CC" } ] },
  { id: "fiestas_patrias", nombre: "Fiestas Patrias", epoca: "Septiembre", opacidad: 55, piezas: [
    { tipo: "volantin", color: "#D52B1E" }, { tipo: "estrella", color: "#E8EDF5" }, { tipo: "volantin", color: "#2563C9" }, { tipo: "estrella", color: "#D52B1E" }, { tipo: "estrella", color: "#2563C9" } ] },
  { id: "primavera", nombre: "Primavera", epoca: "Septiembre a noviembre", opacidad: 50, piezas: [
    { tipo: "flor", color: "#EC6FA5" }, { tipo: "hoja", color: "#35A66B" }, { tipo: "flor", color: "#F2B92E" }, { tipo: "flor", color: "#8B7CF6" }, { tipo: "sol", color: "#F59E0B" } ] },
  { id: "halloween", nombre: "Halloween", epoca: "Fines de octubre", opacidad: 55, piezas: [
    { tipo: "calabaza", color: "#F28C28" }, { tipo: "murcielago", color: "#8B5CF6" }, { tipo: "calabaza", color: "#E8731A" }, { tipo: "murcielago", color: "#9CA3AF" }, { tipo: "estrella", color: "#F2B92E" } ] },
];

export const OPACIDAD_MIN = 10;
export const OPACIDAD_MAX = 100;

// Tarjetas de los profesionales. Los valores por defecto son exactamente el diseño publicado.
export const OPCIONES = {
  forma: [["redondeada", "Redondeada"], ["recta", "Recta"], ["muy_redondeada", "Muy redondeada"], ["sin_borde", "Sin borde"]],
  foto: [["circulo", "Círculo"], ["redondeada", "Cuadrado redondeado"], ["cuadrada", "Cuadrado"], ["retrato", "Retrato grande"]],
  tamano: [["chica", "Chica"], ["mediana", "Mediana"], ["grande", "Grande"], ["muy_grande", "Muy grande"]],
  columnasMovil: [["4", "4 por fila"], ["3", "3 por fila"], ["2", "2 por fila"], ["1", "1 por fila (lista)"]],
  estiloEtiqueta: [["suave", "Suave"], ["solida", "Rellena"], ["borde", "Solo borde"]],
  cantidadEtiquetas: [["1", "1"], ["2", "2"], ["3", "3"]],
} as const;

export const COLORES_EDITABLES = [
  ["principal", "Color principal (botones y destacados)"],
  ["tarjeta", "Fondo de la tarjeta"],
  ["borde", "Borde de la tarjeta"],
  ["nombre", "Nombre del profesional"],
  ["etiqueta", "Etiquetas"],
] as const;
export type ColorEditable = (typeof COLORES_EDITABLES)[number][0];

type Valor<K extends keyof typeof OPCIONES> = (typeof OPCIONES)[K][number][0];
export interface Tarjetas {
  forma: Valor<"forma">; foto: Valor<"foto">; tamano: Valor<"tamano">; columnasMovil: Valor<"columnasMovil">;
  etiquetasPc: boolean; etiquetasMovil: boolean; estiloEtiqueta: Valor<"estiloEtiqueta">; cantidadEtiquetas: Valor<"cantidadEtiquetas">;
  colores: Record<ColorEditable, string | null>; // null = automático (los colores de cada negocio)
}

export const TARJETAS_DEFECTO: Tarjetas = {
  forma: "redondeada", foto: "circulo", tamano: "grande", columnasMovil: "3",
  etiquetasPc: true, etiquetasMovil: false, estiloEtiqueta: "suave", cantidadEtiquetas: "1",
  colores: { principal: null, tarjeta: null, borde: null, nombre: null, etiqueta: null },
};

export function normalizarTarjetas(v: any): Tarjetas {
  const d = TARJETAS_DEFECTO;
  const op = <K extends keyof typeof OPCIONES>(k: K, def: Valor<K>): Valor<K> => (OPCIONES[k].some(([x]) => x === v?.[k]) ? v[k] : def);
  return {
    forma: op("forma", d.forma), foto: op("foto", d.foto), tamano: op("tamano", d.tamano), columnasMovil: op("columnasMovil", d.columnasMovil),
    etiquetasPc: v?.etiquetasPc !== false, etiquetasMovil: v?.etiquetasMovil === true,
    estiloEtiqueta: op("estiloEtiqueta", d.estiloEtiqueta), cantidadEtiquetas: op("cantidadEtiquetas", d.cantidadEtiquetas),
    colores: Object.fromEntries(COLORES_EDITABLES.map(([k]) => [k, /^#[0-9a-fA-F]{6}$/.test(String(v?.colores?.[k] || "")) ? v.colores[k] : null])) as Tarjetas["colores"],
  };
}

/** Texto legible (oscuro o blanco) sobre un color de fondo. */
export function textoSobre(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#111827" : "#FFFFFF";
}

// Tamaños finos, distintos para celular y PC. 100 % o null = el tamaño original.
export const BLOQUES = [
  ["banner", "Foto de portada (alto)"], ["perfil", "Logo, nombre y dirección"], ["descripcion", "Descripción"], ["botones", "Botones (Cómo llegar, Horario…)"],
  ["selector", "Por horario / Por profesional"], ["pasos", "Pasos 1-2-3-4"], ["titulo", "Título «Elige tu profesional»"], ["primero", "Primer profesional disponible"],
] as const;
export type Bloque = (typeof BLOQUES)[number][0];
export const ESCALA_MIN = 60;
export const ESCALA_MAX = 140;
export type Medidas = Record<Bloque | "foto" | "nombre" | "ancho", number> & { sepX: number | null; sepY: number | null; relleno: number | null };
export type Pantalla = "movil" | "pc";

export const MEDIDAS_DEFECTO: Medidas = {
  banner: 100, perfil: 100, descripcion: 100, botones: 100, selector: 100, pasos: 100, titulo: 100, primero: 100,
  foto: 100, nombre: 100, ancho: 100, sepX: null, sepY: null, relleno: null,
};

export function normalizarMedidas(v: any): Medidas {
  const num = (x: unknown, min: number, max: number) => (x === null || x === undefined || x === "" || !Number.isFinite(Number(x)) ? null : Math.min(max, Math.max(min, Math.round(Number(x)))));
  const m = { ...MEDIDAS_DEFECTO };
  for (const k of [...BLOQUES.map(([b]) => b), "foto", "nombre", "ancho"] as const) m[k] = num(v?.[k], ESCALA_MIN, ESCALA_MAX) ?? 100;
  m.sepX = num(v?.sepX, 0, 32); m.sepY = num(v?.sepY, 0, 32); m.relleno = num(v?.relleno, 0, 32);
  return m;
}

const ANCHO_PC = { chica: 8.5, mediana: 10.5, grande: 12.75, muy_grande: 17 }; // rem, igual que las tarjetas
const ALTO_PORTADA = { movil: 96, pc: 128 };

/** Estilos para los tamaños cambiados. Con todo en original devuelve "". */
export function cssMedidas(d: DisenoAgenda): string {
  return (["movil", "pc"] as const).map((p) => {
    const m = d.medidas[p], r: string[] = [];
    const si = (clase: string, css: string) => r.push(`.rb-d-${clase}.rb-d-${clase}{${css}}`);
    for (const [b] of BLOQUES) if (m[b] !== 100) {
      if (b === "banner") r.push(`.rb-d-banner.rb-d-banner img{height:${Math.round((ALTO_PORTADA[p] * m[b]) / 100)}px!important}`);
      // La tarjeta «Primer profesional disponible» ocupa todo el ancho: al achicarla también se angosta (centrada).
      else si(b, `zoom:${m[b] / 100}${b === "primero" && m[b] < 100 ? `;display:block!important;width:${m[b]}%!important;margin-left:auto!important;margin-right:auto!important` : ""}`);
    }
    // El retrato llena la tarjeta: se achica por ancho. En la lista del celular es una miniatura, como las demás.
    const retratoLleno = d.tarjetas.foto === "retrato" && !(p === "movil" && d.tarjetas.columnasMovil === "1");
    if (m.foto !== 100) si("foto", retratoLleno ? `width:${Math.min(100, m.foto)}%!important` : `zoom:${m.foto / 100}`);
    if (m.nombre !== 100) si("nombre", `zoom:${m.nombre / 100}`);
    if (p === "pc" && m.ancho !== 100) {
      si("tarjeta", `width:${+((ANCHO_PC[d.tarjetas.tamano] * m.ancho) / 100).toFixed(2)}rem!important`);
      if (m.ancho < 100 && !retratoLleno) si("foto", "height:auto!important;aspect-ratio:1/1;max-width:100%");
    }
    if (m.sepX !== null) si("grilla", `column-gap:${m.sepX}px!important`);
    if (p === "movil" && m.sepY !== null) si("grilla", `row-gap:${m.sepY}px!important`);
    if (m.relleno !== null) si("tarjeta", `padding:${m.relleno}px ${Math.min(m.relleno, 12)}px!important`);
    return r.length ? `@media (${p === "movil" ? "max-width:767px" : "min-width:768px"}){${r.join("")}}` : "";
  }).join("");
}

// Color de los adornos del fondo.
export const COLOR_ADORNOS = [["epoca", "Con color"], ["plano", "Sin color (gris plano)"], ["negocio", "Color del negocio"]] as const;
export type ColorAdornos = (typeof COLOR_ADORNOS)[number][0];

export interface DisenoAgenda { colorAdornos: ColorAdornos; tema: string; opacidad: number; movimiento: boolean; fondo: string | null; tarjetas: Tarjetas; medidas: Record<Pantalla, Medidas> }

/** Claves en platform_settings: la general y la propia de un negocio. */
export const CLAVE_GENERAL = "diseno_agenda";
export const claveDe = (tenantId: string) => `${CLAVE_GENERAL}:${tenantId}`;
export const esUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export const temaPorId = (id: unknown): Tema => TEMAS.find((t) => t.id === id) || TEMAS[0];

/** Convierte lo guardado (o lo que llega del navegador) en una configuración válida. Sin datos = clásico. */
export function normalizarDiseno(v: any): DisenoAgenda {
  const t = temaPorId(v?.tema);
  const n = v?.opacidad === null || v?.opacidad === "" || v?.opacidad === undefined ? NaN : Number(v.opacidad);
  const opacidad = Number.isFinite(n) ? Math.min(OPACIDAD_MAX, Math.max(OPACIDAD_MIN, Math.round(n))) : t.opacidad;
  // fondo: tema de color de la página de reservas; null = el que tenga cada negocio.
  return { colorAdornos: COLOR_ADORNOS.some(([x]) => x === v?.colorAdornos) ? v.colorAdornos : "epoca", tema: t.id, opacidad, movimiento: v?.movimiento !== false, fondo: isAppTheme(v?.fondo) ? v.fondo : null, tarjetas: normalizarTarjetas(v?.tarjetas), medidas: { movil: normalizarMedidas(v?.medidas?.movil), pc: normalizarMedidas(v?.medidas?.pc) } };
}

/** Lo publicado: un diseño completo para celular y otro para PC; cada uno se guarda por separado. */
export type DisenoPorPantalla = Record<Pantalla, DisenoAgenda>;

/** Lo guardado antes era un solo diseño: vale para las dos pantallas. */
export function normalizarPorPantalla(v: any): DisenoPorPantalla {
  const separado = !!(v?.movil?.tema || v?.pc?.tema);
  return {
    movil: normalizarDiseno(separado ? v.movil || v.pc : v),
    pc: normalizarDiseno(separado ? v.pc || v.movil : v),
  };
}
