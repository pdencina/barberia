import { abrirArchivo, exigirNegocio } from "@/lib/asesoria/servidor";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: { id: string } }) {
  const g = await exigirNegocio();
  return g.ok ? abrirArchivo(g.db, params.id, g.tenantId) : g.response;
}
