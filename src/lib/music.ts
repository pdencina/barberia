// Playlist "re-booking tech" (deep/tech house instrumental, hecha con IA).
// Para agregar un tema: copiar el MP3 a public/musica/ y sumar una línea acá.
export interface Tema { titulo: string; archivo: string }

export const PLAYLIST: Tema[] = [
  { titulo: "Apertura", archivo: "/musica/01-apertura.m4a" },
  { titulo: "Tech jazz maj7", archivo: "/musica/02-tech-jazz-maj7.m4a" },
  { titulo: "Réserve (tech funk)", archivo: "/musica/03-reserve-tech-funk.m4a" },
  { titulo: "Vive Estudio Levels", archivo: "/musica/04-vive-estudio-levels.m4a" },
];

// Etapa de prueba (1 dic 2026): solo Estudio Levels y Looky Estudio; en los demás negocios el botón y la página no aparecen.
// Después se abre a todos quitando este filtro.
export function musicaHabilitada(nombreNegocio?: string | null): boolean {
  return /levels|looky/i.test(nombreNegocio || "");
}
