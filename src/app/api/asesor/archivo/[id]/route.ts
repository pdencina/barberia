import { abrirArchivo, exigirAsesor } from "@/lib/asesoria/servidor";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: { id: string } }) {
  const g = await exigirAsesor();
  return g.ok ? abrirArchivo(g.db, params.id, null) : g.response;
}
