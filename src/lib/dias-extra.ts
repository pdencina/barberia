// Dias de atencion extra (migracion 195): una fecha puntual en que un profesional SI atiende, con su horario, aunque su semana diga otra cosa.
// Sin la migracion (o si falla la lectura) no hay dias extra y todo funciona como siempre.
export interface DiaExtra { barber_id: string; date: string; start_time: string; end_time: string }

export async function diasExtra(supabase: any, barberIds: string[], desde: string, hasta?: string): Promise<DiaExtra[]> {
  if (!barberIds.length) return [];
  let q = supabase.from("barber_extra_days").select("barber_id, date, start_time, end_time").in("barber_id", barberIds).gte("date", desde);
  if (hasta) q = q.lte("date", hasta);
  const { data, error } = await q.order("date").limit(1000);
  if (error) return [];
  return ((data as DiaExtra[]) || []).map((d) => ({ ...d, start_time: String(d.start_time).slice(0, 5), end_time: String(d.end_time).slice(0, 5) }));
}
