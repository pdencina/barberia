import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { verifyCron } from "@/lib/cron-auth";
import { conciliarCobrosTotem } from "@/lib/totem-conciliar";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Vercel Cron: registra las ventas de cobros de la máquina del tótem que quedaron sin confirmar. Una vez al día repasa 30 días.
export async function GET(req: NextRequest) {
  const denied = verifyCron(req);
  if (denied) return denied;
  const ahora = new Date();
  const repaso = ahora.getUTCHours() === 7 && ahora.getUTCMinutes() < 5;
  return NextResponse.json(await conciliarCobrosTotem(createAdminSupabase(), { dias: repaso ? 30 : 3 }));
}
