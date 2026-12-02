import { Suspense } from "react";
import { VentaMembresias } from "./venta";

export const metadata = { title: "Membresías" };

export default function Page() {
  return <Suspense fallback={null}><VentaMembresias /></Suspense>;
}
