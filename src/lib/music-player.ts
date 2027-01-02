"use client";
// Reproductor único para toda la app (vive fuera de las páginas: sigue sonando al navegar).
import { useSyncExternalStore } from "react";
import { PLAYLIST } from "@/lib/music";

interface Estado { orden: number[]; pos: number; sonando: boolean; tiempo: number; duracion: number }
let estado: Estado = { orden: PLAYLIST.map((_, i) => i), pos: 0, sonando: false, tiempo: 0, duracion: 0 };
let audio: HTMLAudioElement | null = null;
const oyentes = new Set<() => void>();
const set = (p: Partial<Estado>) => { estado = { ...estado, ...p }; oyentes.forEach((f) => f()); };

function el(): HTMLAudioElement | null {
  if (typeof window === "undefined" || PLAYLIST.length === 0) return null;
  if (!audio) {
    audio = new Audio();
    audio.onended = () => siguiente();
    audio.onplay = () => set({ sonando: true });
    audio.onpause = () => set({ sonando: false });
    audio.ontimeupdate = () => set({ tiempo: audio!.currentTime });
    audio.ondurationchange = () => set({ duracion: Number.isFinite(audio!.duration) ? audio!.duration : 0 });
  }
  return audio;
}
function cargar(reproducir: boolean) {
  const a = el(); const t = PLAYLIST[estado.orden[estado.pos]];
  if (!a || !t) return;
  a.src = t.archivo;
  set({ tiempo: 0, duracion: 0 });
  if (reproducir) a.play().catch(() => set({ sonando: false }));
}
/** Deja cargado el tema actual (solo sus datos) para mostrar cuánto dura antes de darle play. */
export function preparar() {
  const a = el(); const t = PLAYLIST[estado.orden[estado.pos]];
  if (a && t && !a.src) { a.preload = "metadata"; a.src = t.archivo; }
}
export function irA(segundos: number) {
  const a = el();
  if (!a || !estado.duracion) return;
  a.currentTime = Math.min(Math.max(0, segundos), estado.duracion);
  set({ tiempo: a.currentTime });
}
export function alternar() {
  const a = el(); const t = PLAYLIST[estado.orden[estado.pos]];
  if (!a || !t) return;
  if (!a.src) a.src = t.archivo;
  if (a.paused) a.play().catch(() => {}); else a.pause();
}
export function siguiente() { set({ pos: (estado.pos + 1) % estado.orden.length }); cargar(true); }
export function anterior() { set({ pos: (estado.pos - 1 + estado.orden.length) % estado.orden.length }); cargar(true); }
export function elegir(i: number) { set({ pos: i }); cargar(true); }
export function mezclar() { set({ orden: [...estado.orden].sort(() => Math.random() - 0.5), pos: 0 }); cargar(estado.sonando); }

export function useMusica() {
  const e = useSyncExternalStore((f) => { oyentes.add(f); return () => { oyentes.delete(f); }; }, () => estado, () => estado);
  return { ...e, actual: PLAYLIST[e.orden[e.pos]] };
}
