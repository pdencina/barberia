// Cierre «00:00» = medianoche: la ruta REAL de horas (link, tótem y WhatsApp) con base en memoria. Ejecutar: npx tsx scripts/test-hora-medianoche.ts
import { baseFalsa } from "./_base-falsa";
import { minutosFin } from "../src/lib/hora-fin";
let fallas = 0; const ok = (c: unknown, m: string, x: unknown = "") => { console.log(`${c ? "OK   " : "FALLA"} ${m}${!c && x !== "" ? " -> " + JSON.stringify(x) : ""}`); if (!c) fallas++; };
const dia = (() => { const d = new Date(Date.now() + 3 * 86400000); return d.toISOString().slice(0, 10); })();
const dow = new Date(dia + "T00:00:00Z").getUTCDay();
const t: any = { profiles: [{ id: "p1", tenant_id: "t1", slot_duration: 30 }], tenants: [{ id: "t1" }], barber_schedule: [{ barber_id: "p1", day_of_week: dow, is_working: true, start_time: "22:00:00", end_time: "00:00:00" }], barber_extra_days: [], barber_breaks: [], barber_blocks: [], barber_vacations: [], appointments: [] };
const id = require.resolve("../src/lib/supabase/server"), real = require(id); require.cache[id]!.exports = { ...real, createAdminSupabase: () => baseFalsa(t) };
const { NextRequest } = require("next/server");
(async () => {
  const { publicAvailability } = require("../src/lib/public-availability");
  const horas = async () => (await (await publicAvailability(new NextRequest(`http://x/api?barberId=p1&date=${dia}&duration=30`))).json()).slots.map((h: string) => h.slice(11, 16));
  ok(minutosFin("00:00:00") === 1440 && minutosFin(`${dia}T00:00:00+00:00`) === 1440 && minutosFin("24:00") === 1440 && minutosFin("23:30") === 1410 && minutosFin(null) === null, "lectura de la hora de término");
  let h = await horas(); ok(h.join() === "22:00,22:30,23:00,23:30", "cierre 00:00: la última hora es 23:30", h);
  t.appointments.push({ id: "a1", barber_id: "p1", date: dia, status: "scheduled", start_time: `${dia}T23:30:00+00:00`, end_time: `${new Date(Date.parse(dia) + 86400000).toISOString().slice(0, 10)}T00:00:00+00:00` });
  h = await horas(); ok(h.join() === "22:00,22:30,23:00", "una cita 23:30 a 00:00 deja de ofrecerse", h);
  t.appointments = []; t.barber_blocks = [{ barber_id: "p1", date: dia, all_day: false, start_time: "23:00:00", end_time: "00:00:00" }];
  h = await horas(); ok(h.join() === "22:00,22:30", "un bloqueo hasta las 00:00 cierra el final", h);
  if (fallas) process.exit(1);
})();
