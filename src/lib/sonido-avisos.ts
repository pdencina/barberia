// Sonido de re-booking para los avisos. Suena con la app abierta (PC y celular): al llegar un push o al subir los avisos sin leer.
// Con la app cerrada, el sonido lo decide el sistema operativo. Se puede silenciar: localStorage rb_sonido_avisos = "off".
export const SONIDO_AVISO = "/sonidos/re-booking-notificacion.mp3";
const CLAVE = "rb_sonido_avisos";

let audio: HTMLAudioElement | null = null;
let ultimo = 0;
let desbloqueado = false;

const obtener = () => { if (!audio) { audio = new Audio(SONIDO_AVISO); audio.preload = "auto"; audio.volume = 0.9; } return audio; };

export const sonidoActivo = () => { try { return window.localStorage.getItem(CLAVE) !== "off"; } catch { return true; } };
export const setSonidoActivo = (v: boolean) => { try { window.localStorage.setItem(CLAVE, v ? "on" : "off"); } catch {} };

// Los navegadores solo dejan sonar después de que la persona toca la pantalla una vez: se prepara en el primer toque.
export function prepararSonido() {
  if (desbloqueado || typeof window === "undefined") return;
  const abrir = () => {
    desbloqueado = true;
    const a = obtener();
    a.muted = true;
    a.play().then(() => { a.pause(); a.currentTime = 0; a.muted = false; }).catch(() => { a.muted = false; desbloqueado = false; });
    for (const ev of ["pointerdown", "keydown", "touchstart"]) window.removeEventListener(ev, abrir);
  };
  for (const ev of ["pointerdown", "keydown", "touchstart"]) window.addEventListener(ev, abrir, { once: false, passive: true });
}

// Suena una sola vez aunque lleguen dos señales juntas (push + contador).
export function sonarAviso() {
  if (!sonidoActivo()) return;
  const ahora = Date.now();
  if (ahora - ultimo < 4000) return;
  ultimo = ahora;
  try { const a = obtener(); a.currentTime = 0; a.play().catch(() => {}); } catch {}
}
