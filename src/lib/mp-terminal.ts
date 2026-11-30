// Maquina Mercado Pago Point (Newland N950) lista para usar: el negocio solo escribe el numero de serie (S/N de la etiqueta trasera)
// y el sistema arma el Device ID. Puro: se prueba sin base de datos.
export const MP_DEVICE_PREFIX = "NEWLAND_N950__";
export const MP_MODELO = "Newland N950 (Mercado Pago Point)";

// En Mercado Pago la serie de la N950 lleva «N950» delante (N950NCD300228100). Muchas etiquetas muestran solo «NCD…»/«NCC…»: se completa.
const completarSerie = (s: string) => (/^NC[A-Z]\d{6,}$/.test(s) ? `N950${s}` : s);

export type ResultadoSerie = { ok: true; serie: string; deviceId: string } | { ok: false; error: string };

// Acepta: «N950NCD300018012», «NCD300018012» (se le antepone N950), «S/N: NCD 300018012», «n950-ncc804366876» o el Device ID completo («NEWLAND_N950__NCD300018012»).
export function deviceIdDesdeSerie(entrada: string): ResultadoSerie {
  let t = String(entrada ?? "").toUpperCase().trim();
  t = t.replace(/^S\s*\/?\s*N\s*[:.\-]?\s*/, "");        // quita «S/N:» del inicio
  if (/^(HW|PN)\s*[:.]/.test(t) || /^NC_\d/.test(t)) return { ok: false, error: "Ese es otro código de la etiqueta: escribe el que dice «SN»" };
  if (t.startsWith("NEWLAND")) {                           // ya viene el Device ID completo
    const m = /^NEWLAND_[A-Z0-9]+__([A-Z0-9]{6,32})$/.exec(t.replace(/\s+/g, ""));
    return m ? { ok: true, serie: completarSerie(m[1]), deviceId: t.replace(/\s+/g, "").replace(m[1], completarSerie(m[1])) } : { ok: false, error: "El Device ID no tiene el formato NEWLAND_N950__SERIE" };
  }
  const serie = t.replace(/[\s\-_.]/g, "");
  if (!serie) return { ok: false, error: "Escribe el número de serie de la máquina" };
  if (!/^[A-Z0-9]+$/.test(serie)) return { ok: false, error: "El número de serie solo lleva letras y números" };
  if (serie.length < 6 || serie.length > 32) return { ok: false, error: "Revisa el número de serie: parece muy corto o muy largo" };
  const completa = completarSerie(serie);
  return { ok: true, serie: completa, deviceId: `${MP_DEVICE_PREFIX}${completa}` };
}

// Para mostrar en el formulario: de «NEWLAND_N950__N950NCD300018012» a «N950NCD300018012».
export const serieDesdeDeviceId = (deviceId: string | null | undefined): string => {
  const t = String(deviceId ?? "");
  const i = t.indexOf("__");
  return i >= 0 ? t.slice(i + 2) : t;
};
