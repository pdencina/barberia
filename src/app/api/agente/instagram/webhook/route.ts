import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { verificarFirmaWebhook } from "@/lib/agente/webhook-firma";
import { resolverDesafioWebhook } from "@/lib/agente/whatsapp-meta";
import { extraerMensajesInstagram, hashContactoInstagram, responderInstagram, enviarTextoInstagram, usuarioInstagram, respuestaMenuInstagram, TEXTO_SIN_RESPUESTA_INSTAGRAM, yaDerivado } from "@/lib/agente/instagram";
import { esPalabraSuelta, TEXTO_PEDIR_DETALLE } from "@/lib/agente/mensaje-suelto";
import { crearRepositorioDatosNegocio } from "@/lib/agente/datos-negocio";
import { registrarChat } from "@/lib/agente/chats";
import { createHash } from "node:crypto";
import { notify } from "@/lib/notify";
import { crearIaNegocio } from "@/lib/agente/ia-negocio";
import { crearComprension } from "@/lib/agente/comprender-negocio";
import { cerebroActivo, consultarCerebro } from "@/lib/agente/cerebro-negocio";
import { esConsultable } from "@/lib/agente/whatsapp-webhook";
import { esTextoCurso, esAutorespuestaAjena, opcionMenu } from "@/lib/agente/menu";
import { enConversacionDeCurso, senalCurso } from "@/lib/agente/curso";
import { conAmPm } from "@/lib/hora-ampm";
import { datosBancarios, pideDatosTransferencia, textoTransferencia } from "@/lib/agente/transferencia";
import { responderCursoInstagram, TEXTO_CURSO_AVISO } from "@/lib/agente/curso-instagram";
import { tenantAlumnos as tenantCurso } from "@/lib/alumnos";
import { extraerComentariosInstagram, pideCurso, publicacionEsDeCurso, leyendaPublicacion, textoPrivadoCurso, enviarPrivadoPorComentario, responderComentario, RESPUESTA_PUBLICA_CURSO, TITULO_RESUMEN_CURSO, type ComentarioInstagram } from "@/lib/agente/instagram-comentarios";
import { tenantAlumnos } from "@/lib/alumnos";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Meta verifica el webhook con GET (mismo token de verificación que WhatsApp).
export async function GET(req: NextRequest) {
  const desafio = resolverDesafioWebhook(req.nextUrl.searchParams, process.env.INSTAGRAM_VERIFY_TOKEN || process.env.WHATSAPP_VERIFY_TOKEN);
  return desafio ? new NextResponse(desafio, { status: 200 }) : new NextResponse("forbidden", { status: 403 });
}

export async function POST(req: NextRequest) {
  const crudo = await req.text();
  const secreto = process.env.INSTAGRAM_APP_SECRET || process.env.WHATSAPP_APP_SECRET;
  if (process.env.AGENTE_INSTAGRAM !== "1" || !verificarFirmaWebhook(req.headers.get("x-hub-signature-256"), crudo, secreto)) {
    return new NextResponse(process.env.AGENTE_INSTAGRAM !== "1" ? "ok" : "forbidden", { status: process.env.AGENTE_INSTAGRAM !== "1" ? 200 : 403 });
  }
  let payload: unknown;
  try { payload = JSON.parse(crudo); } catch { return new NextResponse("ok", { status: 200 }); }
  const sal = process.env.AGENTE_CONTACT_HASH_SALT, token = process.env.INSTAGRAM_ACCESS_TOKEN ?? "";
  if (!sal || !token) return new NextResponse("ok", { status: 200 });
  const db = createAdminSupabase();
  const mensajes = extraerMensajesInstagram(payload);
  if (process.env.AGENTE_IA_USO_LOG === "1") console.info(`[instagram] eventos=${mensajes.length}`);
  for (const m of mensajes) {
    let evento: { tenantId: string; clave: string } | null = null, fallo = false;
    try {
      let n: any = await db.from("agent_whatsapp_settings").select("tenant_id,instagram_enabled").eq("instagram_account_id", m.cuentaId).maybeSingle();
      if (!n.error && !n.data) {
        // Meta puede entregar otro identificador de la misma cuenta. Si hay un único negocio con Instagram activado, es ese
        // (el mensaje ya pasó la firma de Meta). Con varios negocios, solo se atiende el identificador registrado.
        console.error(`[instagram] cuenta no registrada: ${m.cuentaId}`);
        const todos = await db.from("agent_whatsapp_settings").select("tenant_id,instagram_enabled").eq("instagram_enabled", true).limit(2);
        n = !todos.error && todos.data?.length === 1 ? { data: todos.data[0], error: null } : n;
      }
      if (n.error || !n.data || n.data.instagram_enabled !== true) continue;
      const tenantId = String(n.data.tenant_id), hash = hashContactoInstagram(sal, tenantId, m.remitenteId);
      // La función de la base exige clave "agente-entrada-v1:" + 64 hex y huella del mensaje de 64 hex.
      const sha = (s: string) => createHash("sha256").update(s).digest("hex");
      const clave = `agente-entrada-v1:${sha(`instagram:${tenantId}:${m.mid}`)}`;
      const claim = await db.rpc("agent_claim_whatsapp_event", { p_event_key: clave, p_tenant_id: tenantId, p_contact_hash: hash, p_message_hash: sha(m.texto), p_received_at: new Date().toISOString() });
      if (claim.error) { console.error("[instagram] no se pudo registrar el evento", claim.error.message); continue; }
      if (claim.data?.repetido) continue;
      evento = { tenantId, clave };
      const baja = await db.from("agent_contact_optouts").select("id").eq("tenant_id", tenantId).eq("contact_hash", hash).maybeSingle();
      if (baja.data) continue;
      const apiIg = { token, version: process.env.INSTAGRAM_API_VERSION || "v21.0", fetch: (u: any, o: any) => fetch(u, { ...o, signal: AbortSignal.timeout(4000) }) as any };
      // El usuario se consulta una sola vez por conversación y se guarda con los mensajes.
      let usuario: string | null = null;
      const previo = await db.from("agent_chats").select("usuario").eq("tenant_id", tenantId).eq("contact_hash", hash).not("usuario", "is", null).limit(1);
      usuario = !previo.error && previo.data?.length ? String(previo.data[0].usuario) : await usuarioInstagram(m.remitenteId, apiIg);
      const canal = { canal: "instagram" as const, usuario, contactoId: m.remitenteId };
      await registrarChat(db, { tenantId, contactHash: hash, telefono: null, direccion: "entrante", tipo: "texto", texto: m.texto, ...canal });
      if (esAutorespuestaAjena(m.texto)) continue;
      // Si ya se avisó que una persona atenderá, el agente no repite el aviso: solo responde si tiene una respuesta real.
      const ultimo = await db.from("agent_chats").select("texto").eq("tenant_id", tenantId).eq("contact_hash", hash).eq("direccion", "saliente").gte("created_at", new Date(Date.now() - 12 * 3600000).toISOString()).order("created_at", { ascending: false }).limit(1);
      const derivadoAntes = !ultimo.error && yaDerivado(ultimo.data?.[0]?.texto);
      const datos = await crearRepositorioDatosNegocio(db).datosDelNegocio(tenantId);
      const menu = respuestaMenuInstagram(m.texto, datos);
      // Modo curso, igual que en WhatsApp: mientras se habla del curso, responde el curso (antes que las preguntas guardadas y el menú).
      const banco = datosBancarios(datos);
      let avisarCurso = false, curso: string | null = null;
      if (tenantId === tenantCurso() && (menu === null || opcionMenu(m.texto) === 2)) {
        const prev = await db.from("agent_chats").select("texto,direccion").eq("tenant_id", tenantId).eq("contact_hash", hash).gte("created_at", new Date(Date.now() - 24 * 3600000).toISOString()).order("created_at", { ascending: false }).limit(20);
        const filas = ((prev.error ? [] : prev.data) ?? []).reverse() as { texto: string; direccion: string }[];
        const previos = filas.filter((x) => x.direccion === "entrante").map((x) => String(x.texto));
        // Quien recibió el curso por un comentario responde sin nombrarlo ("valor", "fechas").
        const recibioCurso = filas.filter((x) => x.direccion === "saliente").slice(-1).some((x) => esTextoCurso(x.texto) || String(x.texto).startsWith(TITULO_RESUMEN_CURSO));
        if (enConversacionDeCurso([...previos, m.texto]) || (recibioCurso && senalCurso(m.texto) !== "barberia")) {
          const r = await responderCursoInstagram(m.texto, (t) => Promise.race([crearIaNegocio(db)(tenantId, t, datos, hash, { soloCurso: true }), new Promise<null>((ok) => setTimeout(() => ok(null), 26000))]), banco);
          curso = r.texto; avisarCurso = r.avisar;
        }
      }
      let respuesta: string | null = curso ?? menu?.texto ?? (banco && pideDatosTransferencia(m.texto) ? textoTransferencia(banco, false) : null) ?? responderInstagram(menu?.consulta ?? m.texto, datos);
      let derivar = curso === null && menu?.derivar === true;
      // "Entender antes" (mismo interruptor de Mensajes): si no está claro qué quiere, pregunta; si no está a su alcance, lo ve una persona.
      let paraPersona = false, conCerebro = false;
      if (respuesta === null && menu === null && esConsultable(m.texto)) {
        try {
          conCerebro = await cerebroActivo(db, tenantId);
          const d = conCerebro ? await consultarCerebro(db, { tenantId, contactHash: hash, texto: m.texto, datos, citas: async () => null }) : null;
          if (d && d !== "sin_cupo") {
            if (d.tipo === "responder" || d.tipo === "preguntar") respuesta = d.texto;
            else if (d.tipo === "accion" && d.accion === "ver_horas" && datos?.negocio.linkReserva) respuesta = `¡Claro! 🙌 Aquí ves todas las horas disponibles y reservas al tiro:\n${datos.negocio.linkReserva}`;
            else paraPersona = true; // en Instagram no se sabe quién es: su hora la revisa el equipo
          }
        } catch { /* se responde como siempre */ }
      }
      if (respuesta === null && menu === null && !conCerebro && esConsultable(m.texto)) {
        try {
          const d = await crearComprension(db)(tenantId, hash, m.texto);
          if (d?.tipo === "preguntar") respuesta = d.pregunta;
          else if (d?.tipo === "persona") paraPersona = true;
        } catch { /* se responde como siempre */ }
      }
      // Sin respuesta fija: la misma IA de WhatsApp (contexto del negocio, memoria de la conversación, topes de uso).
      if (respuesta === null && !paraPersona && esConsultable(m.texto)) {
        try { respuesta = await Promise.race([crearIaNegocio(db)(tenantId, m.texto, datos, hash), new Promise<null>((r) => setTimeout(() => r(null), 26000))]); } catch { respuesta = null; }
      }
      // Ya derivado y sin respuesta útil (o pidiendo otra vez "otras consultas"): se queda callado, sin avisar de nuevo.
      if (derivadoAntes && (respuesta === null || derivar || respuesta === TEXTO_CURSO_AVISO)) continue;
      // Una palabra suelta que no se entiende: primero se pregunta; si tampoco así, pasa al equipo.
      if (respuesta === null && !derivar && esPalabraSuelta(m.texto) && (ultimo.error || ultimo.data?.[0]?.texto !== TEXTO_PEDIR_DETALLE)) {
        if (await enviarTextoInstagram({ cuentaId: m.cuentaId, para: m.remitenteId, texto: TEXTO_PEDIR_DETALLE }, { token, version: process.env.INSTAGRAM_API_VERSION || "v21.0", fetch: (u, o) => fetch(u, { ...o, signal: AbortSignal.timeout(5000) }) }))
          await registrarChat(db, { tenantId, contactHash: hash, telefono: null, direccion: "saliente", tipo: "texto", texto: TEXTO_PEDIR_DETALLE, ...canal });
        continue;
      }
      const texto = conAmPm(respuesta ?? TEXTO_SIN_RESPUESTA_INSTAGRAM);
      const ok = await enviarTextoInstagram({ cuentaId: m.cuentaId, para: m.remitenteId, texto }, { token, version: process.env.INSTAGRAM_API_VERSION || "v21.0", fetch: (u, o) => fetch(u, { ...o, signal: AbortSignal.timeout(5000) }) });
      if (ok) await registrarChat(db, { tenantId, contactHash: hash, telefono: null, direccion: "saliente", tipo: "texto", texto, ...canal });
      if (respuesta === null || derivar || avisarCurso) {
        await notify({ tenantId, kind: "whatsapp_attention", roles: ["admin"], title: "💬 Un cliente necesita atención por Instagram", body: `Preguntó: «${m.texto.replace(/\s+/g, " ").slice(0, 140)}». Respóndele desde Instagram.`, url: "/dashboard/whatsapp-chats" });
      }
    } catch (e) { fallo = true; console.error("[instagram] error", e instanceof Error ? e.message : "desconocido"); }
    // Queda anotado cómo terminó, igual que en WhatsApp: así un mensaje que falló se ve en Mensajes.
    if (evento) await db.from("agent_whatsapp_events").update({ status: fallo ? "fallido" : "procesado" }).eq("tenant_id", evento.tenantId).eq("event_key", evento.clave).eq("status", "procesando");
  }
  // Comentarios que preguntan por el curso. APAGADO por defecto: AGENTE_INSTAGRAM_COMENTARIOS=1.
  if (process.env.AGENTE_INSTAGRAM_COMENTARIOS === "1") {
    for (const c of extraerComentariosInstagram(payload)) {
      try { await atenderComentario(db, c, sal, token); } catch (e) { console.error("[instagram] error en comentario", e instanceof Error ? e.message : "desconocido"); }
    }
  }
  return new NextResponse("ok", { status: 200 });
}

async function atenderComentario(db: any, c: ComentarioInstagram, sal: string, token: string): Promise<void> {
  const pide = pideCurso(c.texto);
  if (pide === "no") return;
  let n: any = await db.from("agent_whatsapp_settings").select("tenant_id,instagram_enabled").eq("instagram_account_id", c.cuentaId).maybeSingle();
  if (!n.error && !n.data) {
    const todos = await db.from("agent_whatsapp_settings").select("tenant_id,instagram_enabled").eq("instagram_enabled", true).limit(2);
    n = !todos.error && todos.data?.length === 1 ? { data: todos.data[0], error: null } : n;
  }
  // El texto del curso es el de Estudio Levels: no se usa en otros negocios.
  if (n.error || !n.data || n.data.instagram_enabled !== true || String(n.data.tenant_id) !== tenantAlumnos()) return;
  const tenantId = String(n.data.tenant_id), hash = hashContactoInstagram(sal, tenantId, c.autorId);
  const api = { token, version: process.env.INSTAGRAM_API_VERSION || "v21.0", fetch: (u: any, o: any) => fetch(u, { ...o, signal: AbortSignal.timeout(5000) }) as any };
  if (pide === "segun-publicacion" && !publicacionEsDeCurso(await leyendaPublicacion(c.publicacionId, api))) return;
  const sha = (s: string) => createHash("sha256").update(s).digest("hex");
  const claim = await db.rpc("agent_claim_whatsapp_event", { p_event_key: `agente-entrada-v1:${sha(`instagram-comentario:${tenantId}:${c.id}`)}`, p_tenant_id: tenantId, p_contact_hash: hash, p_message_hash: sha(c.texto), p_received_at: new Date().toISOString() });
  if (claim.error || claim.data?.repetido) return;
  const baja = await db.from("agent_contact_optouts").select("id").eq("tenant_id", tenantId).eq("contact_hash", hash).maybeSingle();
  if (baja.data) return;
  // Una persona que comenta varias veces recibe la info una sola vez al día.
  const ya = await db.from("agent_chats").select("texto").eq("tenant_id", tenantId).eq("contact_hash", hash).eq("direccion", "saliente").gte("created_at", new Date(Date.now() - 24 * 3600000).toISOString()).limit(20);
  if (!ya.error && ya.data?.some((m: any) => String(m.texto).startsWith(TITULO_RESUMEN_CURSO))) return;
  const texto = textoPrivadoCurso();
  if (!(await enviarPrivadoPorComentario(c, texto, api))) return;
  const canal = { canal: "instagram" as const, usuario: c.usuario, contactoId: c.autorId };
  await registrarChat(db, { tenantId, contactHash: hash, telefono: null, direccion: "entrante", tipo: "texto", texto: `Comentó: ${c.texto}`, ...canal });
  await registrarChat(db, { tenantId, contactHash: hash, telefono: null, direccion: "saliente", tipo: "texto", texto, ...canal });
  await responderComentario(c.id, RESPUESTA_PUBLICA_CURSO, api);
}
