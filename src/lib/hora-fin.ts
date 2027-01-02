// Una hora de TÉRMINO «00:00» significa medianoche, el final del día (minuto 1440), no el inicio: si no, «06:00 a 00:00» no dejaba ninguna hora.
export function minutosFin(hora: string | null | undefined): number | null {
  const m = /(?:^|[T ])(\d{2}):(\d{2})/.exec(hora || "");
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]) || 1440;
}

/** Un tramo sirve solo si termina después de empezar («00:00» al final = medianoche). «06:00 a 05:00» no deja ninguna hora para reservar. */
export function rangoValido(inicio: string | null | undefined, fin: string | null | undefined): boolean {
  const m = /^(\d{1,2}):(\d{2})/.exec(inicio || ""), f = minutosFin(fin);
  return !!m && f !== null && f > Number(m[1]) * 60 + Number(m[2]);
}
