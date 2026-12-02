// Playlist "re-booking tech" (deep/tech house instrumental, hecha con IA).
// Para agregar un tema: copiar el MP3 a public/musica/ y sumar una línea acá.
export interface Tema { titulo: string; archivo: string }

export const PLAYLIST: Tema[] = [
  { titulo: "Tema de prueba", archivo: "/musica/00-prueba.wav" },
  // { titulo: "Apertura", archivo: "/musica/01-apertura.mp3" },
];

// Etapa de prueba (1 dic 2026): solo los negocios "Levels". Después se abre a todos quitando este filtro.
export function musicaHabilitada(nombreNegocio?: string | null): boolean {
  return /levels/i.test(nombreNegocio || "");
}
