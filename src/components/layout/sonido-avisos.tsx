"use client";

import { useEffect, useRef } from "react";
import { useNotificationCenter } from "@/lib/use-notification-center";
import { prepararSonido, sonarAviso } from "@/lib/sonido-avisos";

// Sin pantalla: hace sonar el sonido de re-booking cuando llega un aviso con la app abierta.
export function SonidoAvisos() {
  const { unread, loaded } = useNotificationCenter();
  const antes = useRef<number | null>(null);

  useEffect(() => {
    prepararSonido();
    if (!("serviceWorker" in navigator)) return;
    const alMensaje = (e: MessageEvent) => { if (e.data?.type === "rb-sonido-aviso") sonarAviso(); };
    navigator.serviceWorker.addEventListener("message", alMensaje);
    return () => navigator.serviceWorker.removeEventListener("message", alMensaje);
  }, []);

  // Avisos nuevos en la campanita (la primera lectura no suena).
  useEffect(() => {
    if (!loaded) return;
    if (antes.current !== null && unread > antes.current) sonarAviso();
    antes.current = unread;
  }, [unread, loaded]);

  return null;
}
