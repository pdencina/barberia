import { redirect } from "next/navigation";
import { cargarAsesor } from "@/lib/asesoria/servidor";
import { PortalAsesor, SinAcceso } from "@/components/asesoria/portal";

export const dynamic = "force-dynamic";

export default async function AsesorLayout({ children }: { children: React.ReactNode }) {
  const { sesion, asesor } = await cargarAsesor();
  if (!sesion) redirect("/login");
  if (!asesor) redirect("/dashboard");
  if (!asesor.active) return <SinAcceso />;   // sin redirigir: /login y /dashboard lo devolverían aquí en un ciclo
  return <PortalAsesor userId={asesor.user_id} nombre={asesor.display_name}>{children}</PortalAsesor>;
}
