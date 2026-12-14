// Primera pantalla alternativa para el tráfico de anuncios. APAGADA salvo que el enlace del anuncio la pida:
//   utm_source=meta&rb_v=rapida  -> siempre la pantalla nueva
//   utm_source=meta&rb_v=ab      -> mitad nueva, mitad actual (para comparar); cada navegador ve siempre la misma
export type Variante = "rapida" | "actual";
const CLAVE = "rb_entrada";

export function varianteEntrada(search?: string): Variante | null {
  try {
    const q = new URLSearchParams(search ?? window.location.search);
    if (q.get("utm_source") !== "meta" || q.get("kiosko")) return null;
    const pedida = q.get("rb_v");
    if (pedida === "rapida") return "rapida";
    if (pedida !== "ab") return null;
    let v = window.localStorage.getItem(CLAVE);
    if (v !== "rapida" && v !== "actual") {
      v = Math.random() < 0.5 ? "rapida" : "actual";
      window.localStorage.setItem(CLAVE, v);
    }
    return v as Variante;
  } catch { return null; }
}
