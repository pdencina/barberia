import { NextRequest, NextResponse } from "next/server";
import { contextoChats } from "@/lib/agente/chats-acceso";
import { armarTareaOti } from "@/lib/agente/tarea-oti";

// Crea la tarea en GitHub para que el asistente la corrija y abra un pull request. Solo administración. Apagado hasta configurar las variables.
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const c = await contextoChats(req); if ("error" in c) return c.error;
  const token = process.env.OTI_GITHUB_TOKEN, repo = process.env.OTI_GITHUB_REPO || "pdencina/barberia";
  if (!token || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return NextResponse.json({ error: "Aún no está conectado. Falta configurar el asistente OTI." }, { status: 409 });
  const body = await req.json().catch(() => null);
  const tarea = armarTareaOti(body?.problema, body?.solucion);
  if (!tarea) return NextResponse.json({ error: "No hay un problema claro que enviar" }, { status: 400 });
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/issues`, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json", "User-Agent": "oti-panel" },
      body: JSON.stringify({ title: tarea.titulo, body: tarea.cuerpo, labels: [process.env.OTI_ISSUE_LABEL || "oti-solucionar"] }),
    });
    if (!res.ok) return NextResponse.json({ error: `GitHub no aceptó la tarea (${res.status})` }, { status: 502 });
    const j: any = await res.json().catch(() => null);
    return NextResponse.json({ ok: true, numero: typeof j?.number === "number" ? j.number : null });
  } catch { return NextResponse.json({ error: "No se pudo contactar a GitHub. Intenta de nuevo." }, { status: 502 }); }
}
