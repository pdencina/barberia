"use client";
// Reproductor único para toda la app (vive fuera de las páginas: sigue sonando al navegar).
import { useSyncExternalStore } from "react";
import { PLAYLIST } from "@/lib/music";

interface Estado { orden: number[]; pos: number; sonando: boolean }
let estado: Estado = { orden: PLAYLIST.map((_, i) => i), pos: 0, sonando: false };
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
  }
  return audio;
}
function cargar(reproducir: boolean) {
  const a = el(); const t = PLAYLIST[estado.orden[estado.pos]];
  if (!a || !t) return;
  a.src = t.archivo;
  if (reproducir) a.play().catch(() => set({ sonando: false }));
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
