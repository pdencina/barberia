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
  columnasMovil: [["3", "3 por fila"], ["2", "2 por fila"], ["1", "1 por fila (lista)"]],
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

export interface DisenoAgenda { tema: string; opacidad: number; movimiento: boolean; fondo: string | null; tarjetas: Tarjetas }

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
  return { tema: t.id, opacidad, movimiento: v?.movimiento !== false, fondo: isAppTheme(v?.fondo) ? v.fondo : null, tarjetas: normalizarTarjetas(v?.tarjetas) };
}
