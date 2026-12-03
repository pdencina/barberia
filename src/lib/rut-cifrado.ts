// RUT de clientes y trabajadores cifrado en la base (AES-256-GCM, misma llave SECRET_BOX_KEY que las llaves de terceros).
// Se guarda en la misma columna con el prefijo «enc1:»; los RUT antiguos en texto se siguen leyendo igual.
// Sin SECRET_BOX_KEY no se cifra (se guarda como antes) para no perder el dato.
import { decryptSecret, encryptSecret, secretBoxReady } from "@/lib/secret-box";

const PREFIJO = "enc1:";

export const rutCifrado = (v: unknown) => typeof v === "string" && v.startsWith(PREFIJO);

export function cifrarRut(v: string | null | undefined): string | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  if (rutCifrado(s) || !secretBoxReady()) return s;
  try { return PREFIJO + encryptSecret(s); } catch { return s; }
}

export function descifrarRut(v: string | null | undefined): string | null {
  if (v == null || v === "") return null;
  if (!rutCifrado(v)) return v;
  try { return decryptSecret(v.slice(PREFIJO.length)); } catch { return null; }
}
