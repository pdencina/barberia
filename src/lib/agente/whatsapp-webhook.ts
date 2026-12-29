import { tokenDesdeCifrado } from "./token-meta";
import { opcionPropia, menuDelNegocio, pideInfoGeneral } from "./menu-propio";
import { multiPreguntaActivo, responderPartes } from "./multi-pregunta";
import { responderFaq, normalizar, type DatosFaq } from "./faq-fija";
const INTENCION_AGENDAR = /\b(agendar|agendame|agendarme|reservar|reservame|reserva|agenda|confirmo|quiero)\b/;
import { conLlamadaAReservar, DE_QUIMICOS, TEXTO_CTA } from "./cta";
import { esRisa, TEXTO_RISA, esTextoMenu, listaDeMenu, textoDerivacionTelefono, pideHumano, pideCambio, textoCambio, textoNoTexto, esCierreConversacion, textoDeCierre, esAfirmativoSuelto, TEXTO_AFIRMATIVO_SUELTO, esTextoCurso, textoResumenCurso, listaDeCurso, textoCurso, textoDeBoton, pideInfoCursoGeneral, esAutorespuestaAjena } from "./menu";
import { DEL_CURSO } from "./cta";
import { senalCurso, enConversacionDeCurso, quiereInscribirse, TEXTO_CURSO_SI, TEXTO_CURSO_PENDIENTE, esNumeroEnCurso } from "./curso";
import { negocioConArchivos } from "./archivos";
import { enlacesPedidos } from "./archivos";
import { opcionMenu, esSaludo, esSoloSaludo, esVolver, esConsultaLarga, textoMenu, infoGeneral, CONSULTA_POR_OPCION } from "./menu";
import { manejarReservaChat, listaDeHoras, cuerpoConBotones, VIGENCIA_MIN, type EstadoChat, type CampoIndicador, type ResultadoCreacion, type ListaReserva } from "./reserva-chat";
import { responderPrecioServicio } from "./precio-servicio";
import { listaDePrecios, pideListaDePrecios } from "./lista-precios";
import { responderMiCita, type BuscarCitas } from "./mi-cita";
import { servicioPedido, introServicio } from "./servicio-profesional";
import { responderServicioProfesional, type ServiciosPorProfesional } from "./servicio-profesional";
import { dudaDeHorario, confirmarHorario, responderHorarioProfesional, type HorariosProfesionales } from "./horario-profesional";
import { responderDisponibilidad, ahoraChile, sumar, textoDeFecha, type DependenciasDisponibilidad, type Oferta } from "./disponibilidad";
import { cabeEnRango, horasALaVista, interpretarPedido, type Rango } from "./pedido-hora";
import { momentoDelCurso, TEXTO_CURSO_CARO, TEXTO_CURSO_PAGO, TEXTO_CURSO_PENSAR } from "./curso-cierre";
import { conAmPm, horaAmPm } from "../hora-ampm";
import { manejarAdmin, pideHorario, conAvisos, type OperacionesAdmin } from "./admin";
import { manejarConsultaAdmin, botonesDeConsulta, esBotonDeConsulta, TEXTO_AL_CLIENTE, TEXTO_YA_AVISADO, TEXTO_IMAGEN_CLIENTE, type OperacionesConsulta } from "./consultas";
import type { Decision } from "./comprension";
import type { ResultadoCerebro } from "./cerebro";
import { pideDatosTransferencia, datosBancarios, textoTransferencia, conDatosBancarios, esTextoTransferencia } from "./transferencia";
import { directaDelCurso, respuestaDelCurso, pideTodoElCurso, TEXTO_CURSO_QUE_SABER, TEXTO_PAGO_TARJETA } from "./curso-datos";
import { manejarAprendizaje, botonesDeAprender, esBotonDeAprender, type OperacionesAprender } from "./aprender-whatsapp";
import { respuestaDeAtraso, atrasoSobreElMargen, AVISO_ATRASO_LARGO } from "./atraso";
import { pideCambiar, cambiarPorChat, pideCancelar, cancelarPorChat, ofrecerCancelar, proponerCancelar, type OperacionesCancelar, type RespuestaCancelar } from "./cancelar-chat";
import { paredSantiago } from "./recordatorios-whatsapp";
import { TEXTO_COMPROBANTE } from "./pausa";
import { extraerEcosTelefono } from "./eco-telefono";
import { extraerHistorial, type MensajeHistorial } from "./historial-coexistencia";
import { esperaPara, juntar, MARGEN_MS, type FilaReciente } from "./juntar-mensajes";
import { diceConfirmarHora, respuestaConfirmaHora, pideCotizacionSinDetalle, preguntaDatoDelCurso, TEXTO_COTIZACION } from "./pedidos-claros";
import { nombreTrasSuHora } from "./mensaje-suelto";
import { intencionDeDerivacion, esManipulacion, TEXTO_DERIVADO } from "./derivacion";
import { anunciosDelAviso } from "./embudo-anuncios";
import { armarOpciones, botonesTrasCurso, claveDeBoton, esBotonDeAgenda, filaPorNumero, horasDeUno, opcionesCancelar, pideOtraHora, opcionesCupo, opcionesDeDia, opcionesDeProfesional, opcionesDudaCurso, opcionesOtras, TEXTO_CUENTAME, type Opciones } from "./botones";
import { origenesDelAviso, aceptaPromociones, textoAceptaPromociones } from "./interesados";
import { responderAviso, tipoDeAviso, estaAfuera } from "./aviso-cliente";
import { pideAgregarCejas, agregarCejas, type OperacionesAgregar } from "./agregar-servicio";
import { esPedidoGeneral, preguntaPreferencia, consultaDePreferencia, pideHoraYLlegada, preguntaOrdenDeLlegada, precioSinServicio, PREGUNTA_PRECIO } from "./pedir-hora";
import { respuestaManicure, textoManicure, esTextoManicure, esRespuestaManicure, listaDeManicure, TITULO_MANICURE_SEGUIR } from "./manicure";
import { fetchAllRows } from "../accounting";
import { esSiDeConfirmacion } from "./respuesta-cliente";
import { tipoEntrante, textoEntrante, type RegistroChat } from "./chats";
import { seleccionarRecordatorioUnico, recordatoriosCandidatos, patronTelefonoCanonico, type Cliente, type Registro } from "./referencia-alternativa";
import { createHmac } from "node:crypto";
import { verificarFirmaWebhook } from "./webhook-firma";
import { crearClaveEventoEntrante } from "./clave-deduplicacion";
import { evaluarLimiteDeUso, type EventoUso } from "./limite-de-uso";
import { clasificarRespuestaCliente } from "./respuesta-cliente";
import { extraerMensajesEntrantes, resolverDesafioWebhook, hashContactoWhatsApp, normalizarTelefonoWhatsApp } from "./whatsapp-meta";
import { confirmarCitaPropia, cancelarCitaPropia, crearRepositorioAccionesCita, type ResultadoAccionCita, EMPATIA, AVISO_PLAZO } from "./acciones-cita";

export interface NegocioWebhook { tenantId: string; phoneNumberId: string; enabled: boolean; /** Token propio de Meta (migración 204); vacío = el de siempre. */ token?: string | null }
export interface RepositorioWebhook {
  negocio: (phoneId: string) => Promise<NegocioWebhook | null>;
  admitir: (evento: { key: string; tenantId: string; contactHash: string; messageHash: string; ahora: number }) => Promise<{ repetido: boolean; historial: EventoUso[]; consecutivos: number }>;
  terminar: (tenantId: string, key: string, estado: "procesado" | "limitado" | "fallido") => Promise<void>;
  baja: (tenantId: string, contactHash: string) => Promise<boolean>;
  guardarBaja: (tenantId: string, contactHash: string) => Promise<void>;
  reclamarAviso: (tenantId: string, contactHash: string, eventKey: string, ahora: number) => Promise<boolean>;
  referenciaAlternativa: (tenantId: string, contactHash: string, ahora: number) => Promise<{registroId:string;clienteId:string}|null>;
  referencia: (tenantId: string, providerId: string, contactHash: string) => Promise<{ registroId: string; clienteId: string } | null>;
}
export interface DependenciasWebhook {
  repo: RepositorioWebhook;
  ahora: () => number;
  datosDelNegocio?: (tenantId: string) => Promise<DatosFaq | null>;
  // Horas libres de un profesional (misma regla que la reserva web). Sin esto no se atiende la consulta de disponibilidad.
  horasLibres?: DependenciasDisponibilidad["horasLibres"];
  negocioInactivo?: (tenantId: string) => Promise<boolean>;
  /** Número administrador: desde ahí el dueño pide reportes y deja avisos (ver admin.ts). Sin esto, nadie es administrador. */
  admin?: {
    esAdmin: (tenantId: string, telefono: string) => Promise<boolean>;
    operaciones: (tenantId: string) => OperacionesAdmin;
    /** Textos de los avisos vigentes que se muestran a los clientes que preguntan por horarios u horas. */
    avisosVigentes: (tenantId: string, hoy: string) => Promise<string[]>;
  };
  /** Consultas difíciles (consultas.ts): el agente se las pasa al dueño por WhatsApp y guarda lo que él responda. Sin esto se deriva al teléfono como antes. */
  consultas?: {
    operaciones: (n: NegocioWebhook) => OperacionesConsulta;
    /** true = quedó registrada y el dueño fue avisado. false = no se pudo (sin migración, sin ventana de 24 h...): se deriva como antes. */
    abrir: (n: NegocioWebhook, contactHash: string, telefono: string, pregunta: string, medio?: { tipo: "image" | "document"; id: string }, urgente?: boolean) => Promise<boolean>;
  };
  /** Qué servicios hace cada profesional (Profesionales > Servicios). Sin esto no se responde "¿quién hace rizos?". */
  serviciosPorProfesional?: (tenantId: string, ids: string[]) => Promise<ServiciosPorProfesional>;
  /** Horario de trabajo de cada profesional (Profesionales > Horario). Sin esto no se responde "¿Nicolás atiende en las mañanas?". */
  horariosProfesionales?: (tenantId: string, ids: string[]) => Promise<HorariosProfesionales>;
  /** Aprender por WhatsApp (aprender-whatsapp.ts): preguntas al dueño y lo que responde. */
  aprendizaje?: (tenantId: string) => OperacionesAprender;
  /** Lo último que el agente le dijo a este contacto (sin registro de conversaciones: null). */
  ultimoMensajeAgente?: (tenantId: string, contactHash: string, minutos?: number) => Promise<string | null>;
  /** Cuántas veces se le dijo "lo confirmo con el equipo" a este cliente en las últimas horas (para no repetir la misma frase). */
  derivacionesRecientes?: (tenantId: string, contactHash: string) => Promise<number>;
  /** Entender antes de responder (comprension.ts). Sin esto, o con el interruptor apagado, se responde como siempre. */
  /** "Agente inteligente" (migración 225): lee el mensaje con la conversación y las horas del cliente, y decide. null = se sigue como siempre. */
  cerebro?: { activo: (tenantId: string) => Promise<boolean>; pensar: (negocio: NegocioWebhook, contactHash: string, telefono: string, texto: string, datos: DatosFaq | null) => Promise<ResultadoCerebro | null> };
  /** Juntar mensajes seguidos (juntar-mensajes.ts). Sin esto cada mensaje se contesta por separado. */
  juntar?: { activo: (tenantId: string) => Promise<boolean>; recientes: (tenantId: string, contactHash: string) => Promise<FilaReciente[]>; esperar: (ms: number) => Promise<void> };
  comprender?: (negocio: NegocioWebhook, contactHash: string, texto: string) => Promise<Decision | null>;
  /** Cancelar por pedido escrito ("cancelar por favor"). Sin esto lo ve el equipo. */
  /** "Agrégame las cejas": cambia la hora ya tomada al servicio combinado del catálogo. */
  agregarServicio?: (negocio: any, telefono: string) => OperacionesAgregar;
  cancelarChat?: (negocio: NegocioWebhook, telefono: string, contactHash?: string) => OperacionesCancelar;
  /** Citas próximas de un cliente por su correo o código de reserva. Sin esto no se responde "¿quedó agendada mi hora?". */
  buscarCitas?: (tenantId: string, id: Parameters<BuscarCitas>[0]) => ReturnType<BuscarCitas>;
  /** Registro de conversaciones para que el dueño las revise (solo si el negocio lo encendió). Mejor esfuerzo: nunca debe romper la atención. */
  registrarChat?: (r: RegistroChat) => Promise<void>;
  /** true = el dueño le escribió a mano a este contacto hace poco: el agente no responde "No entendí"; lo que no sepa se lo pasa al dueño. */
  /** ¿Una persona del equipo le escribió a mano a este cliente en las últimas `horas` (por defecto 12)? */
  conversacionHumana?: (n: NegocioWebhook, contactHash: string, horas?: number) => Promise<boolean>;
  /** Permiso para promociones: "acepta" (escribió que quiere recibirlas) o "baja". Sin esto no se guarda. */
  promociones?: (tenantId: string, telefono: string, estado: "acepta" | "baja") => Promise<void>;
  /** El dueño pausó al agente en este chat: no se responde. */
  pausado?: (tenantId: string, contactHash: string) => Promise<boolean>;
  /** Coexistencia: anota lo que el negocio escribió desde la app del teléfono. */
  anotarDesdeTelefono?: (tenantId: string, contactHash: string, telefono: string, texto: string) => Promise<void>;
  importarHistorial?: (tenantId: string, mensajes: (MensajeHistorial & { contactHash: string })[]) => Promise<void>;
  /** ¿El negocio contestó hace poco desde el teléfono? Entonces el agente no habla en ese chat. */
  contestaDesdeTelefono?: (tenantId: string, contactHash: string) => Promise<boolean>;
  /** ¿Lo último que se le envió fue la confirmación de su hora? null = no se sabe (sin registro de conversaciones). */
  ultimoEnvioEsConfirmacion?: (tenantId: string, contactHash: string) => Promise<boolean | null>;
  // Modo Avanzado (IA): última etapa, solo si todo lo anterior no pudo responder. null = lo ve una persona.
  ia?: (tenantId: string, texto: string, datos: DatosFaq | null, contactHash?: string, opciones?: { soloCurso?: boolean }) => Promise<string | null>;
  // true: las respuestas informativas (reglas e IA) terminan con "¿Quieres agendar? Reserva aquí: <link>". Apagado si no se indica.
  conCta?: boolean;
  // true: si nada entiende el mensaje (o solo saluda) se muestra el menú de opciones en vez de "Te contactará una persona.".
  conMenu?: boolean;
  /** Lo último que escribió este contacto (del más antiguo al más nuevo): con eso se sabe si está hablando del curso. */
  mensajesDelCliente?: (tenantId: string, contactHash: string) => Promise<string[]>;
  // true: cuando debe intervenir una persona, se le da al cliente el teléfono real del negocio (piloto con número aparte para el agente).
  derivarAlTelefono?: boolean;
  // Reserva por chat: memoria mínima del contacto (30 min), creación de la cita e indicadores. Sin esto no se agenda por chat.
  chat?: {
    leerEstado: (tenantId: string, contactHash: string, ahora: number) => Promise<EstadoChat | null>;
    guardarEstado: (tenantId: string, contactHash: string, estado: EstadoChat, expiraMs: number) => Promise<void>;
    borrarEstado: (tenantId: string, contactHash: string) => Promise<void>;
    reservasFuturas: (tenantId: string, telefono: string, ahora: number) => Promise<number>;
    detalleFuturas?: (tenantId: string, telefono: string, ahora: number) => Promise<Array<{ profesional: string; fecha: string; hora: string }>>;
    /** Cambio de cita en curso (botón «Modificar mi cita»): datos ya conocidos del cliente, y cierre cancelando la cita anterior. */
    /** Quien ya es cliente, por su número: una sola ficha con ese celular, con nombre y correo. */
    conocido?: (tenantId: string, telefono: string) => Promise<{ cliente: string; correo: string; servicioId: string | null } | null>;
    precargado?: (tenantId: string, contactHash: string, ahora: number) => Promise<{ cliente: string; correo: string; servicioId: string } | null>;
    alReprogramar?: (tenantId: string, contactHash: string, citaNuevaId: string, ahora: number) => Promise<void>;
    crearReserva: (tenantId: string, a: { profesionalId: string; fecha: string; hora: string; servicioId: string; nombre: string; correo: string; telefono: string }) => Promise<ResultadoCreacion>;
    contar: (tenantId: string, campo: CampoIndicador, ahora: number) => Promise<void>;
    /** Se le mostraron horas a este contacto (para medir los anuncios). */
    vioHoras?: (tenantId: string, telefono: string) => Promise<void>;
  };
  /** Botón «Modificar mi cita»: valida el plazo (más de 3 h), anota qué cita se reemplaza y devuelve qué decirle al cliente. */
  modificarCita?: (c: { tenantId: string; clienteId: string; referenciaRecordatorio: string; contactHash: string }) => Promise<{ texto: string }>;
  /** Cuenta cuántas veces se toca cada botón (migración 227). Sin quién ni cuándo exacto. */
  contarBoton?: (tenantId: string, boton: string, ahora: number) => Promise<void>;
  accion: (tipo: "confirmar" | "cancelar", c: { tenantId: string; clienteId: string; referenciaRecordatorio: string }) => Promise<ResultadoAccionCita>;
  responder: (negocio: NegocioWebhook, para: string, texto: string) => Promise<unknown>;
  // Archivos (malla del curso, folletos): se envían después del texto cuando el cliente los pide. Opcional.
  // Menú como lista de WhatsApp (botón). Si falla o no existe, se envía el menú numerado de siempre.
  responderLista?: (negocio: NegocioWebhook, para: string, lista: ReturnType<typeof listaDeMenu>) => Promise<unknown>;
  /** Mensaje con botones para el dueño (opciones de una consulta). Sin esto sale el texto solo. */
  responderBotones?: (negocio: NegocioWebhook, para: string, cuerpo: string, botones: { id: string; title: string }[]) => Promise<unknown>;
  archivos?: { pedidos: (consulta: string, linkReserva: string | null | undefined) => unknown[]; enviar: (negocio: NegocioWebhook, para: string, archivo: any) => Promise<unknown> };
  avisarAdministrador: (tenantId: string) => Promise<unknown>;
}
/** ¿Se le pregunta al dueño? Todo lo que el agente no entendió y diga algo (2 palabras o más); nunca un saludo, un número ni una palabra suelta. */
const DICE_CUANDO = /\b(hoy|ma[nñ]ana|lunes|martes|miercoles|jueves|viernes|sabado|domingo|tarde|noche|a las?|\d{1,2} de [a-z]+)\b/;
export const esConsultable = (t: string) => !esSaludo(t) && !esManipulacion(t) && (t.match(/[a-záéíóúüñ]{2,}/gi)?.length ?? 0) >= 2;
export class MigracionWebhookPendiente extends Error { constructor() { super("Falta aplicar la migración del webhook"); } }
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const hour = 60 * 60 * 1000;
const conTiempoMaximo = <T,>(promesa: Promise<T>, ms: number) => new Promise<T>((resolve, reject) => {
  const t = setTimeout(() => reject(new Error("tiempo agotado")), ms);
  promesa.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
});

export function crearManejadoresWebhook(config: {
  secretoFirma?: string; tokenVerificacion?: string; salHashes?: string;
  crearDependencias: () => DependenciasWebhook;
}) {
  return {
    async GET(req: Request) {
      const desafio = resolverDesafioWebhook(new URL(req.url).searchParams, config.tokenVerificacion);
      return desafio === null ? json({ autorizado: 0 },403) : new Response(desafio, { headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
    },
    async POST(req: Request) {
      const totals = { procesados: 0, repetidos: 0, limitados: 0, omitidos: 0, acciones: 0, fallidos: 0, migracion_pendiente: 0 };
      if (!config.secretoFirma?.trim() || !config.salHashes?.trim()) return json(totals,503);
      const raw = await req.text();
      if (!verificarFirmaWebhook(req.headers.get("x-hub-signature-256"), raw, config.secretoFirma)) return json(totals,401);
      let payload: unknown;
      try { payload = JSON.parse(raw); } catch { totals.omitidos++; return json(totals); }
      try {
        const deps = config.crearDependencias(), businesses = new Map<string,NegocioWebhook>();
        // Descubrir metadatos con el extractor, sin aceptar aún ningún tenant.
        const ids = new Set<string>();
        extraerMensajesEntrantes(payload,{sal:config.salHashes,resolverTenant:id=>{ids.add(id);return null;}});
        for (const id of Array.from(ids)) {
          const n = await deps.repo.negocio(id);
          if (n && n.phoneNumberId === id && n.enabled && n.tenantId !== "ALL") businesses.set(id,n);
        }
        const messages = extraerMensajesEntrantes(payload,{sal:config.salHashes,resolverTenant:id=>businesses.get(id)?.tenantId ?? null});
        const origenes = origenesDelAviso(payload), anuncios = anunciosDelAviso(payload);
        for (const eco of extraerEcosTelefono(payload)) {
          if (!deps.anotarDesdeTelefono) break;
          try {
            const n = await deps.repo.negocio(eco.phoneNumberId);
            if (!n || n.phoneNumberId !== eco.phoneNumberId || !n.enabled || n.tenantId === "ALL") { totals.omitidos++; continue; }
            await deps.anotarDesdeTelefono(n.tenantId, hashContactoWhatsApp(config.salHashes, n.tenantId, eco.para), eco.para, eco.texto);
            totals.procesados++;
          } catch { totals.fallidos++; }
        }
        for (const lote of extraerHistorial(payload, deps.ahora())) {
          if (!deps.importarHistorial) break;
          try {
            const n = await deps.repo.negocio(lote.phoneNumberId);
            if (!n || n.phoneNumberId !== lote.phoneNumberId || !n.enabled || n.tenantId === "ALL") { totals.omitidos++; continue; }
            await deps.importarHistorial(n.tenantId, lote.mensajes.map(m => ({ ...m, contactHash: hashContactoWhatsApp(config.salHashes!, n.tenantId, m.contacto) })));
            totals.procesados++;
          } catch { totals.fallidos++; }
        }
        for (const entry of messages) {
          const n = businesses.get(entry.persistible.phone_number_id)!;
          let key: string | null = null;
          try {
            const p = entry.persistible, textoRecibido = entry.memoria.leerTexto(), para = entry.memoria.leerRemitente();
            // Botones y listas llegan como su id: se traducen al texto que el flujo ya entiende.
            const textoBoton = textoDeBoton(p.tipo, textoRecibido), tocoBoton = textoBoton !== null, textoPropio = textoBoton ?? textoRecibido;
            if (!para) { totals.omitidos++; continue; }
            const eventKey = crearClaveEventoEntrante({tenantId:n.tenantId,referenciaProveedor:p.id});
            // No se guarda texto: HMAC evita diccionarios de frases frecuentes sobre el hash.
            // Un texto que excede la memoria del extractor no trae contenido: se agrupa bajo un marcador fijo para que el límite de repetidos lo alcance.
            const messageHash = createHmac("sha256",config.salHashes).update(JSON.stringify([n.tenantId,p.tipo,textoRecibido ?? (p.tipo === "text" ? "texto-fuera-de-memoria" : p.id)])).digest("hex");
            const ahora = deps.ahora();
            const admitted = await deps.repo.admitir({key:eventKey,tenantId:n.tenantId,contactHash:p.remitenteHash,messageHash,ahora});
            if (admitted.repetido) { totals.repetidos++; continue; }
            key = eventKey;
            const limit = evaluarLimiteDeUso({tenantId:n.tenantId,contactHash:p.remitenteHash,messageHash,ahoraMs:ahora,historial:admitted.historial,
              reglas:{contacto:{max:20,ventanaMs:hour},negocio:{max:Number.MAX_SAFE_INTEGER,ventanaMs:hour},bucle:{max:Number.MAX_SAFE_INTEGER,ventanaMs:hour}}});
            // El helper cuenta repeticiones en ventana; el RPC aporta las dos inmediatamente anteriores.
            if (!limit.permitido || admitted.consecutivos >= 2) { await deps.repo.terminar(n.tenantId,key,"limitado"); totals.limitados++; continue; }
            if (await deps.repo.baja(n.tenantId,p.remitenteHash)) { await deps.repo.terminar(n.tenantId,key,"procesado"); totals.omitidos++; continue; }
            const current = await deps.repo.negocio(n.phoneNumberId);
            if (!current?.enabled || current.tenantId !== n.tenantId) { await deps.repo.terminar(n.tenantId,key,"procesado"); totals.omitidos++; continue; }
            const guardar = async (direccion: "entrante" | "saliente", tipoMsg: RegistroChat["tipo"], texto: string) => {
              const origen = direccion === "entrante" ? origenes.get(p.id) : undefined, anuncio = direccion === "entrante" ? anuncios.get(p.id) : undefined;
              if (!deps.registrarChat) return;
              try { await deps.registrarChat({ tenantId: n.tenantId, contactHash: p.remitenteHash, telefono: para, direccion, tipo: tipoMsg, texto, ...(origen ? { origen } : {}), ...(anuncio ? { anuncio } : {}) }); } catch { /* el registro es un extra */ }
            };
            const medioEntrante = entry.memoria.leerMedio();
            // De una foto o documento solo se guarda el número de Meta, para poder mostrarlo en la pantalla de conversaciones.
            await guardar("entrante", tipoEntrante(p.tipo, tocoBoton), medioEntrante && !(typeof textoPropio === "string" && textoPropio.trim()) ? `[${medioEntrante.tipo === "image" ? "imagen" : "documento"}:${medioEntrante.id}]` : textoEntrante(p.tipo, typeof textoPropio === "string" ? textoPropio : null));
            // Varios mensajes cortos seguidos se contestan juntos. Fuera de eso: botones, el número del dueño y una reserva en curso (cada paso se responde solo).
            let unido = textoPropio;
            if (deps.juntar && p.tipo === "text" && typeof textoPropio === "string" && !p.context_id) {
              try {
                if (await deps.juntar.activo(n.tenantId) && !(await deps.admin?.esAdmin(n.tenantId,para)) && !(await deps.chat?.leerEstado(n.tenantId,p.remitenteHash,deps.ahora()))) {
                  const espera = esperaPara(textoPropio);
                  if (espera) await deps.juntar.esperar(espera + MARGEN_MS);
                  const u = juntar(await deps.juntar.recientes(n.tenantId,p.remitenteHash),textoPropio);
                  if (u === "ceder") { await deps.repo.terminar(n.tenantId,key,"procesado"); totals.procesados++; continue; }
                  unido = u;
                }
              } catch { unido = textoPropio; }
            }
            // Responde con el número a una lista de opciones: vale lo mismo que tocarla.
            let porNumero: string | null = null;
            if (p.tipo === "text" && typeof unido === "string" && /^\s*\d{1,2}\s*[.)]?\s*$/.test(unido) && deps.ultimoMensajeAgente && deps.datosDelNegocio) {
              try { porNumero = filaPorNumero(await deps.ultimoMensajeAgente(n.tenantId,p.remitenteHash,360),unido,ahoraChile(deps.ahora()).fecha,await deps.datosDelNegocio(n.tenantId)); } catch { porNumero = null; }
            }
            // «Otro día», «¿qué horas más tienes?», «otro profesional» justo después de ver horas: es lo mismo que tocar el botón (antes repetía la lista o avisaba al equipo).
            if (!porNumero && p.tipo === "text" && deps.chat && deps.horasLibres && pideOtraHora(unido)) {
              try {
                const e = await deps.chat.leerEstado(n.tenantId,p.remitenteHash,deps.ahora()), otra = pideOtraHora(unido);
                // «¿Qué horas tiene?» hablando de UNA persona pide las de ella, no otro día.
                const deElla = (!e || (e.etapa === "oferta" && e.datos.opciones.length === 1)) && /\b(?:tiene|tendra|tendría|le quedan?)\b/i.test(String(unido));
                if (!deElla && (e?.etapa === "oferta" || (!e && otra === "h_mas" && /\b(?:horas?|horarios?)\b/i.test(String(unido))))) porNumero = otra; // sin oferta vigente (venció), sigue buscando hora
              } catch { porNumero = null; }
            }
            const idBoton = porNumero ?? (tocoBoton ? String(textoRecibido) : null);
            // Los botones de «Otras preguntas» son frases que el agente ya sabe contestar: siguen el camino de un mensaje escrito.
            const esBoton = idBoton !== null && !/^o_/.test(idBoton);
            const text = porNumero ? textoDeBoton("interactive",porNumero) ?? unido : unido;
            // Un toque en «Otras preguntas» nunca se toma como la respuesta al recordatorio (cancelar pide siempre un segundo paso).
            const tipo = idBoton && /^o_/.test(idBoton) ? "desconocido" : clasificarRespuestaCliente(text);
            if (deps.contarBoton) {
              try {
                const e = idBoton && /^r[1-8]$/.test(idBoton) ? await deps.chat?.leerEstado(n.tenantId,p.remitenteHash,deps.ahora()) : null;
                const clave = idBoton ? claveDeBoton(idBoton,e?.etapa === "oferta" ? "hora" : e?.datos.confirmar ? "confirmar" : "datos") : p.tipo === "button" && ["confirmar","cancelar","modificar"].includes(tipo) ? `t_${tipo}` : null;
                if (clave) await deps.contarBoton(n.tenantId,clave,deps.ahora());
              } catch { /* contador: nunca frena la respuesta */ }
            }
            // Negocio inactivo o suspendido: no se responde ni se avisa. Solo se conserva una baja pedida por el cliente.
            if (deps.negocioInactivo && await deps.negocioInactivo(n.tenantId)) {
              if (tipo === "no_quiero_mensajes") await deps.repo.guardarBaja(n.tenantId,p.remitenteHash);
              await deps.repo.terminar(n.tenantId,key,"procesado"); totals.omitidos++; continue;
            }
            const habilitado = async (acuseBaja: boolean) => {
              if (!acuseBaja && await deps.repo.baja(n.tenantId,p.remitenteHash)) return false;
              const vigente = await deps.repo.negocio(n.phoneNumberId);
              return !!vigente?.enabled && vigente.tenantId === n.tenantId && vigente.phoneNumberId === n.phoneNumberId;
            };
            const responder = async (body: string, acuseBaja = false) => {
              if (!(await habilitado(acuseBaja))) return;
              // Derivación al equipo: la primera vez se adapta a lo que pidió (cancelar, cambiar hora...) y pide los datos que el equipo necesita;
              // la segunda se cambia la frase y la tercera no se repite.
              if (body === TEXTO_AL_CLIENTE) {
                // Si una persona del equipo le escribió hace poco, el agente no se mete con "déjame confirmarlo": la consulta igual queda avisada.
                if (deps.conversacionHumana) { let humana = false; try { humana = await deps.conversacionHumana(n,p.remitenteHash,4); } catch { humana = false; } if (humana) return; }
                let veces = 0;
                if (deps.derivacionesRecientes) { try { veces = await deps.derivacionesRecientes(n.tenantId,p.remitenteHash); } catch { veces = 0; } }
                if (veces >= 2) return;
                if (veces === 1) body = TEXTO_YA_AVISADO;
                else { const intencion = typeof text === "string" ? intencionDeDerivacion(text) : null; if (intencion) body = TEXTO_DERIVADO[intencion]; }
              }
              if (deps.responderLista && (esTextoMenu(body) || esTextoCurso(body) || esTextoManicure(body))) {
                try { const r: any = await deps.responderLista(n,para,esTextoCurso(body) ? listaDeCurso() : esTextoManicure(body) ? listaDeManicure() : listaDeMenu(body)); if (r && r.estado === "aceptado") { await guardar("saliente","lista",body); return; } } catch { /* se envía el menú de texto */ }
              }
              body = conAmPm(body); // toda hora sale con AM o PM
              await deps.responder(n,para,body);
              await guardar("saliente","texto",body);
            };
            // Opciones para tocar; si WhatsApp no las acepta, sale el mismo mensaje con las opciones numeradas.
            const responderOpciones = async (o: Opciones) => {
              if (deps.responderLista) { try { if (await habilitado(false)) { const r: any = await deps.responderLista(n,para,o.lista); if (r?.estado === "aceptado") { await guardar("saliente","lista",o.texto); return; } } } catch { /* sale como texto */ } }
              await responder(o.texto);
            };
            // Tras «¿qué día y hora prefieres?» (cambiar su hora), los días van a un toque.
            const conDias = async (t: string) => /Dime qué día y hora prefieres/.test(t) && deps.horasLibres && deps.chat
              ? opcionesDeDia(deps.datosDelNegocio ? await deps.datosDelNegocio(n.tenantId).catch(() => null) : null,ahoraChile(deps.ahora()).fecha,ahoraChile(deps.ahora()).minutos,t.replace(/Dime qué día y hora prefieres[^]*?(?=Apenas quede)/,"¿Para cuándo la quieres? Elige abajo o escríbeme el día y la hora. ")) : null;
            // Número administrador (solo el registrado): sus comandos claros (ayuda, reporte, aviso:, avisos, borrar, guardar) los atiende manejarAdmin; lo demás se responde como a cualquier cliente.
            if (deps.admin && typeof text === "string" && (p.tipo === "text" || esBoton || esBotonDeConsulta(text) || esBotonDeAprender(text))) {
              let esAdmin = false;
              try { esAdmin = await deps.admin.esAdmin(n.tenantId,para); } catch { /* sin tabla o falla: se atiende como cliente */ }
              if (esAdmin) {
                let respuestaAdmin: string | null = null;
                // Primero las consultas difíciles ("3: dile que sí...", o citando el aviso); si no es una, los comandos de siempre.
                if (deps.consultas) { try { respuestaAdmin = await manejarConsultaAdmin(text,p.context_id,deps.consultas.operaciones(n)); } catch { respuestaAdmin = null; } }
                if (respuestaAdmin === null && deps.aprendizaje) { try { respuestaAdmin = await manejarAprendizaje(text,deps.aprendizaje(n.tenantId)); } catch { respuestaAdmin = null; } }
                if (respuestaAdmin === null) {
                try { respuestaAdmin = await manejarAdmin(text,deps.admin.operaciones(n.tenantId),deps.ahora()); }
                catch { respuestaAdmin = null; /* sin tabla o falla: se atiende como cliente */ }
                }
                // null = no es un comando de administrador: el mensaje sigue el camino normal de cualquier cliente.
                if (respuestaAdmin !== null) {
                  const botones = botonesDeConsulta(respuestaAdmin) ?? botonesDeAprender(respuestaAdmin);
                  let conBotones = false;
                  if (botones && deps.responderBotones && await habilitado(false)) {
                    try { const r: any = await deps.responderBotones(n,para,respuestaAdmin,botones); conBotones = r?.estado === "aceptado"; } catch { /* sale como texto */ }
                    if (conBotones) await guardar("saliente","texto",respuestaAdmin);
                  }
                  if (!conBotones) await responder(respuestaAdmin);
                  await deps.repo.terminar(n.tenantId,key,"procesado"); totals.procesados++; continue; }
              }
            }
            // Chat pausado por el dueño: el agente no responde. Solo una imagen o documento se le avisa al dueño y se acusa recibo.
            if (deps.contestaDesdeTelefono && tipo !== "no_quiero_mensajes") {
              let conPersona = false;
              try { conPersona = await deps.contestaDesdeTelefono(n.tenantId,p.remitenteHash); } catch { conPersona = false; }
              if (conPersona) { await deps.repo.terminar(n.tenantId,key,"procesado"); totals.procesados++; continue; }
            }
            if (deps.pausado && tipo !== "no_quiero_mensajes") {
              let enPausa = false;
              try { enPausa = await deps.pausado(n.tenantId,p.remitenteHash); } catch { enPausa = false; }
              if (enPausa) {
                if (medioEntrante && deps.consultas) {
                  let abierta = false;
                  try { abierta = await deps.consultas.abrir(n,p.remitenteHash,para,"imagen",medioEntrante); } catch { abierta = false; }
                  if (abierta) await responder(TEXTO_COMPROBANTE);
                }
                await deps.repo.terminar(n.tenantId,key,"procesado"); totals.procesados++; continue;
              }
            }
            if (typeof text === "string" && esAutorespuestaAjena(text)) { await deps.repo.terminar(n.tenantId,key,"procesado"); totals.procesados++; continue; }
            if (tipo === "no_quiero_mensajes") {
              await deps.repo.guardarBaja(n.tenantId,p.remitenteHash);
              try { await deps.promociones?.(n.tenantId,para,"baja"); } catch { /* extra */ }
              await responder("Tu solicitud de baja quedó registrada.",true);
            } else if (deps.promociones && typeof text === "string" && aceptaPromociones(text)) {
              try { await deps.promociones(n.tenantId,para,"acepta"); } catch { /* extra */ }
              await responder(textoAceptaPromociones((await deps.datosDelNegocio?.(n.tenantId).catch(() => null))?.negocio.nombre));
            } else {
              let res: ResultadoAccionCita | null = null;
              // NUNCA extraer appointmentId ni referencia del texto, botón o payload de interacción.
              if (tipo === "modificar" && deps.modificarCita) {
                // Botón «Modificar mi cita» de la confirmación (o escrito a mano): el asistente ayuda a elegir otra hora y reemplaza la anterior.
                const refM = p.context_id ? await deps.repo.referencia(n.tenantId,p.context_id,p.remitenteHash)
                  : await deps.repo.referenciaAlternativa(n.tenantId,p.remitenteHash,deps.ahora());
                if (refM) {
                  let m: { texto: string } | null = null;
                  try { m = await deps.modificarCita({tenantId:n.tenantId,clienteId:refM.clienteId,referenciaRecordatorio:refM.registroId,contactHash:p.remitenteHash}); } catch { m = null; }
                  if (m) { totals.acciones++; const op = await conDias(m.texto); if (op) await responderOpciones(op); else await responder(m.texto); await deps.repo.terminar(n.tenantId,key,"procesado"); totals.procesados++; continue; }
                }
              }
              if (tipo === "confirmar" || tipo === "cancelar") {
                const ref = p.context_id ? await deps.repo.referencia(n.tenantId,p.context_id,p.remitenteHash)
                  : await deps.repo.referenciaAlternativa(n.tenantId,p.remitenteHash,deps.ahora());
                if (ref) res = await deps.accion(tipo,{tenantId:n.tenantId,clienteId:ref.clienteId,referenciaRecordatorio:ref.registroId});
              }
              // "Si" a secas respondiendo la confirmación (sin tocar el botón): confirma, siempre que no haya otra pregunta pendiente.
              let confirmoConSi = false;
              if (tipo === "desconocido" && p.tipo === "text" && esSiDeConfirmacion(text)) {
                try {
                  let ref = p.context_id ? await deps.repo.referencia(n.tenantId,p.context_id,p.remitenteHash) : null;
                  if (!p.context_id) {
                    const pendiente = deps.chat ? await deps.chat.leerEstado(n.tenantId,p.remitenteHash,deps.ahora()) : null;
                    const ultima = !pendiente && deps.ultimoEnvioEsConfirmacion ? await deps.ultimoEnvioEsConfirmacion(n.tenantId,p.remitenteHash) : null;
                    if (!pendiente && ultima !== false) ref = await deps.repo.referenciaAlternativa(n.tenantId,p.remitenteHash,deps.ahora());
                  }
                  if (ref) {
                    const r = await deps.accion("confirmar",{tenantId:n.tenantId,clienteId:ref.clienteId,referenciaRecordatorio:ref.registroId});
                    if (r.motivo === "ok" || r.motivo === "ya_estaba") { res = r; confirmoConSi = true; }
                  }
                } catch { /* no se pudo confirmar: sigue el camino normal */ }
              }
              // Tocó «Confirmo mi cita» pero el recordatorio no quedó vinculado (p. ej. Meta no devolvió su identificador):
              // no se deriva a una persona; se le agradece y se le muestra su hora si se encuentra por su número.
              let confirmaSinVinculo: string | null = null;
              if (tipo === "confirmar" && !res && deps.buscarCitas) {
                try {
                  const f = await deps.buscarCitas(n.tenantId,{ telefono: para });
                  const hoyChile = ahoraChile(deps.ahora()).fecha;
                  const lista = (f?.citas ?? []).slice(0,3).map((c) => `• *${c.profesional}*, ${textoDeFecha(c.fecha,hoyChile)} a las *${horaAmPm(c.hora)}*`).join("\n");
                  const cod = typeof f?.codigo === "string" && /^[A-Za-z0-9]{3,12}$/.test(f.codigo.trim()) ? `\n\n*Tu código de reserva es: ${f.codigo.trim().toUpperCase()}*` : "";
                  if (lista) confirmaSinVinculo = `¡Gracias por confirmar! 🙌 Tu hora:\n\n${lista}${cod}\n\n¡Te esperamos!`;
                } catch { /* sin agenda: sigue el camino de siempre */ }
              }
              if (res && (res.motivo === "ok" || res.motivo === "ya_estaba")) {
                totals.acciones++;
                let lineaCodigo = "";
                // Al confirmar, el mensaje lleva siempre el código de reserva del cliente (se busca por el número que escribe).
                if ((tipo === "confirmar" || confirmoConSi) && deps.buscarCitas) {
                  try { const cod = (await deps.buscarCitas(n.tenantId,{ telefono: para }))?.codigo; if (typeof cod === "string" && /^[A-Za-z0-9]{3,12}$/.test(cod.trim())) lineaCodigo = `\n\n*Tu código de reserva es: ${cod.trim().toUpperCase()}*`; } catch { /* sin código: el mensaje sale igual */ }
                }
                // Con dos horas reservadas hay que decir cuál quedó confirmada o cancelada.
                const c = res.cuando, cual = c ? `\n📅 ${textoDeFecha(c.fecha,ahoraChile(deps.ahora()).fecha)} a las *${horaAmPm(c.hora)}*` : "";
                await responder(tipo === "confirmar" || confirmoConSi ? `Tu cita está confirmada.${cual}${lineaCodigo}` : `Tu cita está cancelada.${cual}`);
              } else if (confirmaSinVinculo) {
                totals.acciones++;
                await responder(confirmaSinVinculo);
              } else if (res && res.motivo === "fuera_de_plazo" && tipo === "cancelar") {
                // Faltan menos de 3 horas (o ya pasó): ya no se puede cancelar desde aquí.
                totals.acciones++;
                await responder(`${EMPATIA}\n\nComo faltan menos de 3 horas, no puedo cancelar tu cita desde aquí. Si no podrás asistir, cuéntanos por este chat.\n\n${AVISO_PLAZO}`);
              } else {
                let respuestaFaq: string | null = null;
                let delCursoYa = false; // la respuesta salió de la conversación del curso, aunque el texto no lo nombre
                let derivarChat = false;
                let listaChat: ListaReserva | null = null, respaldo: string | null = null;
                const mostrar = (o: Opciones) => { respaldo = o.texto; listaChat = o.lista; return o.lista.cuerpo; };
                let datosMenu: DatosFaq | null = null;
                let desdeMenu = false;
                let recordarReserva: string | null = null, otroTema = false, ofrecerDespues = false, esListaPrecios = false, antesDeHoras: string | null = null;
                let consulta: string = typeof text === "string" ? text : "";
                const chat = deps.chat;
                const contar = async (c: CampoIndicador) => { if (chat) { try { await chat.contar(n.tenantId,c,deps.ahora()); if (c === "ofertas_horas") await chat.vioHoras?.(n.tenantId,para); } catch { /* indicador: no debe romper la respuesta */ } } };
                const entradaTexto = p.tipo === "text" || idBoton !== null; // los botones del menú llegan como su texto equivalente
                if (entradaTexto && typeof text === "string" && deps.datosDelNegocio && (tipo === "desconocido" || chat)) {
                  // Solo una respuesta CITADA al recordatorio lo vincula. Un mensaje suelto ("hola", "tienen hora hoy", "Pablo a las 5") sigue el camino normal del agente:
                  // antes, durante 48 h después de recibir la confirmación, todo lo que escribía el cliente se trataba como respuesta al recordatorio y el agente dejaba de entenderlo.
                  const ref = p.context_id ? await deps.repo.referencia(n.tenantId,p.context_id,p.remitenteHash) : null;
                  if (!ref) {
                    // Solo datos comerciales del tenant verificado; el texto vive únicamente en memoria.
                    const datosNegocio = await deps.datosDelNegocio(n.tenantId);
                    datosMenu = datosNegocio;
                    // Tocar un botón es una decisión nueva: se deja atrás cualquier reserva a medias.
                    if (esBoton && chat && !/^r[1-8]$/.test(idBoton) && !esBotonDeAgenda(idBoton)) {
                      try {
                        // Tocó otra cosa del menú con la reserva casi lista: se le responde eso, pero su hora no se pierde.
                        const enCurso = /^(?:m[2-5]|c_(?!menu))/.test(idBoton) ? await chat.leerEstado(n.tenantId,p.remitenteHash,deps.ahora()) : null;
                        if (enCurso?.etapa === "datos") { otroTema = true; recordarReserva = `Tu hora con *${enCurso.datos.nombre}* a las *${horaAmPm(enCurso.datos.hora)}* sigue esperándote. ${enCurso.datos.confirmar ? "Responde *sí* y queda lista." : !enCurso.datos.cliente ? "Mándame tu nombre completo y seguimos." : !enCurso.datos.correo ? "Mándame tu correo y seguimos." : "Dime qué servicio quieres y queda lista."}`; }
                        else await chat.borrarEstado(n.tenantId,p.remitenteHash);
                      } catch { /* sin memoria: nada que borrar */ }
                    }
                    let reiniciado = false;
                    const tocoOpcion = esBoton && /^r[1-8]$/.test(idBoton); // una hora, un profesional o un servicio de la reserva
                    let conCerebro = false;
                    const contarEscrito = async (clave: string) => { try { await deps.contarBoton?.(n.tenantId,clave,deps.ahora()); } catch { /* sin la migración 227 no se cuenta */ } };
                    // Lo que necesita la conversación de reserva, en un solo lugar.
                    const depsReserva = (toco: boolean) => ({
                      ahora: deps.ahora, contar, toco,
                      leerEstado: () => chat!.leerEstado(n.tenantId,p.remitenteHash,deps.ahora()),
                      guardarEstado: (e: EstadoChat) => chat!.guardarEstado(n.tenantId,p.remitenteHash,e,deps.ahora() + VIGENCIA_MIN * 60000),
                      borrarEstado: () => chat!.borrarEstado(n.tenantId,p.remitenteHash),
                      reservasFuturas: (tel: string) => chat!.reservasFuturas(n.tenantId,tel,deps.ahora()),
                      ...(chat?.detalleFuturas ? { detalleFuturas: (tel: string) => chat.detalleFuturas!(n.tenantId,tel,deps.ahora()) } : {}),
                      ...(chat?.conocido ? { conocido: () => chat.conocido!(n.tenantId,para) } : {}),
                      crearReserva: (a: Parameters<NonNullable<DependenciasWebhook["chat"]>["crearReserva"]>[1]) => chat!.crearReserva(n.tenantId,a),
                      ...(chat?.precargado ? { precargado: () => chat.precargado!(n.tenantId,p.remitenteHash,deps.ahora()) } : {}),
                      ...(chat?.alReprogramar ? { alReprogramar: (id: string) => chat.alReprogramar!(n.tenantId,p.remitenteHash,id,deps.ahora()) } : {}),
                      ...(deps.consultas ? { avisarAbono: async (t: string) => { await deps.consultas!.abrir(n,p.remitenteHash,para,t); }, avisarFalla: async (t: string) => { await deps.consultas!.abrir(n,p.remitenteHash,para,`🚨 URGENTE, ${t}`.slice(0,300),undefined,true); } } : {}),
                    });
                    // Horas reales para tocar, listas para seguir reservando. null = no hay o la agenda no respondió.
                    const ofrecerHoras = async (frase: string, servicioId?: string, solo?: { ids?: string[]; rango?: Rango }): Promise<{ texto: string; lista: ListaReserva | null; oferta: Oferta } | null> => {
                      if (!chat || !deps.horasLibres) return null;
                      const sv = servicioId ? (datosNegocio?.servicios ?? []).find((x) => x.id === servicioId) : undefined;
                      const horasLibres: NonNullable<DependenciasWebhook["horasLibres"]> = solo?.rango ? async (id,f,dur) => { const h = await deps.horasLibres!(id,f,dur); return { ...h, slots: h.slots.filter((x) => cabeEnRango(x.slice(11,16),solo.rango!)) }; } : deps.horasLibres;
                      const quienes = solo?.ids && datosNegocio ? { ...datosNegocio, profesionales: (datosNegocio.profesionales ?? []).filter((x) => x.id && solo.ids!.includes(x.id)) } : datosNegocio;
                      const d = await conTiempoMaximo(responderDisponibilidad(frase,quienes,{ ahora: deps.ahora, horasLibres, ...(sv && typeof sv.duracionMin === "number" ? { servicio: { id: servicioId as string, nombre: sv.nombre, duracionMin: sv.duracionMin } } : {}) }),6000);
                      if (d.tipo !== "respuesta" || !d.oferta?.opciones.length) return null;
                      await chat.guardarEstado(n.tenantId,p.remitenteHash,{ etapa: "oferta", datos: d.oferta },deps.ahora() + VIGENCIA_MIN * 60000);
                      await contar("ofertas_horas");
                      return { texto: d.texto, lista: listaDeHoras(d.oferta,ahoraChile(deps.ahora()).fecha), oferta: d.oferta };
                    };
                    if (deps.cerebro && tipo === "desconocido" && !esBoton) { try { conCerebro = await deps.cerebro.activo(n.tenantId); } catch { conCerebro = false; } }
                    // Modo curso: quien está preguntando por el curso no es llevado a agendar horas.
                    let curso = false;
                    if (deps.mensajesDelCliente && deps.conMenu && tipo === "desconocido" && entradaTexto && !datosNegocio?.botones?.length && negocioConArchivos(datosNegocio?.negocio.linkReserva)) {
                      try {
                        const previos = await deps.mensajesDelCliente(n.tenantId,p.remitenteHash);
                        curso = enConversacionDeCurso(previos[previos.length - 1] === text ? previos : [...previos, text]);
                      } catch { curso = false; }
                      // Con una reserva casi lista, su nombre o correo son para esa reserva, no para el curso.
                      if (/^c_(?!menu)/.test(idBoton ?? "")) curso = true;
                      else if (tocoOpcion || esBotonDeAgenda(idBoton) || /^o_|^m4$/.test(idBoton ?? "")) curso = false;
                      // Un número en medio de una reserva es elegir de la lista: el «2» del servicio abría el curso y se perdía la hora.
                      else if (curso && chat && !otroTema && (senalCurso(text) !== "curso" || /^\s*\d{1,2}\s*[.)]?\s*$/.test(text))) { try { if (await chat.leerEstado(n.tenantId,p.remitenteHash,deps.ahora())) curso = false; } catch { /* sin memoria */ } }
                    }
                    const banco = datosBancarios(datosNegocio);
                    // Otro día, otra franja u otra persona: horas reales de lo que tocó, conservando el servicio que ya había elegido (o el de la hora que está cambiando).
                    if (esBotonDeAgenda(idBoton) && chat && deps.horasLibres) {
                      const ah = ahoraChile(deps.ahora());
                      const [previo, cambiando] = await Promise.all([chat.leerEstado(n.tenantId,p.remitenteHash,deps.ahora()).catch(() => null), chat.precargado ? chat.precargado(n.tenantId,p.remitenteHash,deps.ahora()).catch(() => null) : null]);
                      if (idBoton === "h_mas") respuestaFaq = mostrar(opcionesDeDia(datosNegocio,ah.fecha,ah.minutos));
                      else if (idBoton === "h_prof") {
                        const fecha = previo?.etapa === "oferta" ? previo.datos.opciones[0]?.fecha ?? ah.fecha : ah.fecha;
                        const ps = (datosNegocio?.profesionales ?? []).filter((x) => x.id).slice(0,15);
                        const con = await Promise.all(ps.map(async (x) => { try { return (await conTiempoMaximo(deps.horasLibres!(x.id!,fecha,x.duracionMin ?? 45),4000)).slots.length ? x.id! : ""; } catch { return ""; } }));
                        const o = opcionesDeProfesional(datosNegocio,con.filter(Boolean));
                        respuestaFaq = o ? mostrar(o) : "Dime con quién te gustaría y qué día, y te busco horas.";
                      } else {
                        const quien = idBoton!.startsWith("q_") ? (datosNegocio?.profesionales ?? []).find((x) => x.id === idBoton!.slice(2)) : undefined;
                        const servicioId = previo?.datos.servicioId ?? cambiando?.servicioId ?? undefined;
                        let o: Awaited<ReturnType<typeof ofrecerHoras>> = null;
                        if (quien || !idBoton!.startsWith("q_")) { try { o = await ofrecerHoras(quien ? `tienen horas con ${quien.nombre}` : text as string,servicioId); } catch { o = null; } }
                        const deUno = quien && o?.lista ? horasDeUno(o.lista,quien.nombre) : null;
                        if (deUno) respuestaFaq = mostrar(deUno);
                        else if (o) { respuestaFaq = o.texto; listaChat = o.lista; }
                        else respuestaFaq = mostrar(opcionesDeDia(datosNegocio,ah.fecha,ah.minutos,"No encontré horas para eso. ¿Probamos con otra opción?"));
                      }
                      reiniciado = true; await contar("respuestas_automaticas");
                    }
                    // «Otras preguntas»: lo que más se necesita, a un toque. Escribir también sirve.
                    if (!reiniciado && idBoton === "o_persona") { respuestaFaq = textoDerivacionTelefono(datosNegocio,"Claro, te atiende una persona del equipo.") ?? TEXTO_CUENTAME; reiniciado = true; await contar("respuestas_automaticas"); }
                    if (curso) {
                      if (chat && !otroTema) { try { if (await chat.leerEstado(n.tenantId,p.remitenteHash,deps.ahora())) await chat.borrarEstado(n.tenantId,p.remitenteHash); } catch { /* sin memoria */ } }
                      const avisar = async (motivo: string) => { if (!deps.consultas) return false; try { return await deps.consultas.abrir(n,p.remitenteHash,para,motivo.slice(0,300)); } catch { return false; } };
                      const op = opcionMenu(text), video = enlacesPedidos(text,datosNegocio?.negocio.linkReserva);
                      const archivo = deps.archivos && text.split(/\s+/).filter(Boolean).length <= 10 ? (deps.archivos.pedidos(text,datosNegocio?.negocio.linkReserva) as any[])[0] : undefined;
                      delCursoYa = true;
                      let momento: ReturnType<typeof momentoDelCurso> = null;
                      if (!esBoton) { let ultimo: string | null = null; try { ultimo = (await deps.ultimoMensajeAgente?.(n.tenantId,p.remitenteHash,360)) ?? null; } catch { /* sin memoria */ } momento = momentoDelCurso(text,ultimo); if (momento) await contarEscrito(`e_c_${momento}`); }
                      if (momento === "pago") { await avisar(`🔥 CURSO, dice que ya pagó: ${text}`); respuestaFaq = TEXTO_CURSO_PAGO; delCursoYa = false; await contar("respuestas_automaticas"); }
                      else if (momento === "caro" || momento === "pensar") { respuestaFaq = momento === "caro" ? TEXTO_CURSO_CARO : TEXTO_CURSO_PENSAR; await contar("respuestas_automaticas"); }
                      else if (idBoton === "c_cupo" || momento === "quiere" || (!esBoton && quiereInscribirse(text) && text.split(/\s+/).length <= 8 && !/[?¿]|\bpero\b|transf|tarjeta|cuota|deposit/i.test(text))) {
                        // Quiere su cupo: se cierra aquí mismo, y el equipo se entera para acompañar la venta.
                        respuestaFaq = mostrar(opcionesCupo()); if (!esBoton && momento !== "quiere") await contarEscrito("e_c_quiere");
                        await avisar(`🔥 CURSO, quiere inscribirse${esBoton ? " (tocó «Reservar mi cupo»)" : `: ${text}`}`); await contar("respuestas_automaticas");
                      }
                      else if (idBoton === "c_tarjeta" || momento === "tarjeta") { respuestaFaq = TEXTO_PAGO_TARJETA; await contar("respuestas_automaticas"); }
                      else if (idBoton === "c_transf") { respuestaFaq = banco ? textoTransferencia(banco,true) : respuestaDelCurso("como me inscribo al curso","whatsapp"); await contar("respuestas_automaticas"); }
                      else if (idBoton === "c_mas" || idBoton === "c_otras") { respuestaFaq = mostrar(opcionesDudaCurso()); await contar("respuestas_automaticas"); }
                      else if (idBoton === "c_nogracias") { respuestaFaq = "¡Sin problema! 🙌 Si más adelante te interesa, escríbeme por aquí."; await contar("respuestas_automaticas"); }
                      else if (idBoton === "c_persona") { const ok = await avisar("CURSO, quiere hablar con el equipo (tocó el botón)"); respuestaFaq = ok ? "Listo 🙌 Le avisé al equipo y te escriben por aquí. Si quieres, adelántame tu duda." : TEXTO_CURSO_PENDIENTE; await contar("derivadas_persona"); }
                      else if (banco && !pideHumano(text) && pideDatosTransferencia(text,true)) {
                        // Pidió los datos para transferir: se le dan aquí mismo.
                        respuestaFaq = textoTransferencia(banco,true);
                        if (quiereInscribirse(text)) await avisar(`🔥 CURSO, quiere inscribirse: ${text}`);
                        await contar("respuestas_automaticas");
                      }
                      else if (op === 2 || pideTodoElCurso(text)) respuestaFaq = textoResumenCurso();
                      else if (esSoloSaludo(text)) respuestaFaq = textoCurso();
                      else if (!/[a-záéíóúüñ0-9]/i.test(text)) respuestaFaq = TEXTO_CURSO_QUE_SABER; // "????"
                      else if (pideInfoCursoGeneral(text) && /\b(info\w*|saber|conocer|detalles?)\b/.test(normalizar(text))) respuestaFaq = textoResumenCurso();
                      else if (/^(info|informacion|mas info|mas informacion)$/.test(normalizar(text).replace(/[^a-z ]/g," ").replace(/\s+/g," ").trim())) respuestaFaq = textoResumenCurso();
                      else if (op !== 5 && esNumeroEnCurso(text)) { respuestaFaq = mostrar(opcionesDudaCurso()); await contar("respuestas_automaticas"); } // un número que no calza con nada: las opciones, nunca una frase sin salida
                      else if (!pideHumano(text) && !quiereInscribirse(text) && directaDelCurso(text,"whatsapp") !== null) respuestaFaq = directaDelCurso(text,"whatsapp");
                      else if (esBoton && respuestaDelCurso(text,"whatsapp") !== null && !video.length && !archivo) respuestaFaq = respuestaDelCurso(text,"whatsapp");
                      else if (video.length > 0) respuestaFaq = video[0];
                      else if (typeof archivo?.caption === "string") respuestaFaq = archivo.caption;
                      else if (esCierreConversacion(text)) respuestaFaq = textoDeCierre(text);
                      else if (esAfirmativoSuelto(text)) respuestaFaq = TEXTO_CURSO_SI;
                      else {
                        const dato = preguntaDatoDelCurso(text), inscribe = !dato && quiereInscribirse(text);
                        if (deps.ia && !pideHumano(text)) { try { respuestaFaq = await conTiempoMaximo(deps.ia(n.tenantId,text,datosNegocio,p.remitenteHash,{ soloCurso: true }),26000); } catch { respuestaFaq = null; } }
                        if (inscribe) await avisar(`🔥 CURSO, quiere inscribirse: ${text}`);
                        // Sin IA (tope, demora) o si la IA no supo: los datos fijos del curso.
                        if (respuestaFaq === null && !pideHumano(text)) respuestaFaq = respuestaDelCurso(text,"whatsapp");
                        // Antes de pasarlo al equipo: si no está claro qué quiere, una pregunta corta.
                        if (respuestaFaq === null && !inscribe && conCerebro && !pideHumano(text)) {
                          try { const d = await conTiempoMaximo(deps.cerebro!.pensar(n,p.remitenteHash,para,text,datosNegocio),20000); if (d?.tipo === "responder" || d?.tipo === "preguntar") { respuestaFaq = d.texto; await contar("respuestas_automaticas"); } } catch { /* se deriva como siempre */ }
                        }
                        if (respuestaFaq === null && !inscribe && !conCerebro && deps.comprender && !pideHumano(text)) {
                          try { const d = await deps.comprender(n,p.remitenteHash,text); if (d?.tipo === "preguntar") respuestaFaq = d.pregunta; } catch { /* se deriva como siempre */ }
                        }
                        // Precio o fecha están en el resumen: nunca se molesta al equipo por eso.
                        if (respuestaFaq === null && dato) respuestaFaq = textoResumenCurso();
                        if (respuestaFaq === null) {
                          const avisado = inscribe || await avisar(`CURSO: ${text}`);
                          respuestaFaq = avisado ? TEXTO_AL_CLIENTE : TEXTO_CURSO_PENDIENTE;
                          await contar("derivadas_persona");
                        }
                      }
                      if (respuestaFaq !== null) respuestaFaq = conDatosBancarios(respuestaFaq,banco);
                      reiniciado = true;
                    }
                    // Lo mismo fuera del curso (no toca una reserva en curso).
                    if (!reiniciado && banco && tipo === "desconocido" && entradaTexto && !esBoton && !pideHumano(text) && pideDatosTransferencia(text)) {
                      respuestaFaq = textoTransferencia(banco,false); reiniciado = true;
                      await contar("respuestas_automaticas");
                    }
                    // 0) "menú", "volver" o un saludo suelto: se sale de cualquier reserva en curso y se empieza de cero.
                    if (!reiniciado && deps.conMenu && tipo === "desconocido" && (esVolver(text) || esSoloSaludo(text))) {
                      if (chat) { try { await chat.borrarEstado(n.tenantId,p.remitenteHash); } catch { /* sin memoria: nada que borrar */ } }
                      respuestaFaq = textoMenu(datosNegocio, esSoloSaludo(text) ? "saludo" : "volver");
                      reiniciado = true;
                      await contar("respuestas_automaticas");
                    }
                    // 0b) Manicure: otra línea de negocio, aparte de la barbería. Sale de cualquier reserva en curso y NO pasa por disponibilidad, reservas ni IA.
                    if (!reiniciado && deps.conMenu && tipo === "desconocido") {
                      const mani = negocioConArchivos(datosNegocio?.negocio.linkReserva) ? respuestaManicure(text) : null;
                      if (mani !== null) {
                        if (chat) { try { await chat.borrarEstado(n.tenantId,p.remitenteHash); } catch { /* sin memoria: nada que borrar */ } }
                        respuestaFaq = mani; reiniciado = true;
                        await contar("respuestas_automaticas");
                      }
                    }
                    // Responde solo el nombre del profesional a la confirmación de su hora: se pregunta qué necesita, no se ofrecen horas.
                    if (!reiniciado && tipo === "desconocido" && entradaTexto && !esBoton && deps.ultimoMensajeAgente && datosNegocio?.profesionales?.length) {
                      try {
                        const aclarar = nombreTrasSuHora(text,await deps.ultimoMensajeAgente(n.tenantId,p.remitenteHash,360),datosNegocio.profesionales);
                        if (aclarar) { respuestaFaq = aclarar; reiniciado = true; await contar("respuestas_automaticas"); }
                      } catch { /* sin historial: sigue el camino de siempre */ }
                    }
                    // "Agrégame las cejas" a una hora ya tomada: se cambia el servicio solo; con dudas, avisa al equipo.
                    if (!reiniciado && deps.agregarServicio && entradaTexto && !esBoton && pideAgregarCejas(text)) {
                      try {
                        const enCurso = chat ? await chat.leerEstado(n.tenantId,p.remitenteHash,deps.ahora()) : null;
                        const r = enCurso ? null : await agregarCejas(deps.agregarServicio(n,para));
                        if (r) {
                          respuestaFaq = r.texto; reiniciado = true;
                          if (r.avisar && deps.consultas) { try { await deps.consultas.abrir(n,p.remitenteHash,para,`🚨 URGENTE, ${r.avisar}: ${text}`.slice(0,300),undefined,true); } catch { /* el aviso es un extra */ } }
                          await contar("respuestas_automaticas");
                        }
                      } catch { /* agenda no disponible: sigue el camino de siempre */ }
                    }
                    // "Quiero cambiar mi hora": el agente deja anotada la actual, ofrece otra y la cancela solo cuando la nueva queda creada.
                    if (!reiniciado && deps.cancelarChat && (tipo === "desconocido" || tipo === "modificar") && entradaTexto && !esBoton) {
                      const cambio = pideCambiar(text);
                      if (cambio) {
                        try {
                          const enCurso = chat ? await chat.leerEstado(n.tenantId,p.remitenteHash,deps.ahora()) : null;
                          if (enCurso?.etapa !== "datos") {
                            const r = await cambiarPorChat(cambio.numero,paredSantiago(deps.ahora()),deps.cancelarChat(n,para,p.remitenteHash));
                            { const op = r.avisar ? null : await conDias(r.texto); respuestaFaq = op ? mostrar(op) : r.texto; } reiniciado = true;
                            if (chat) { try { await chat.borrarEstado(n.tenantId,p.remitenteHash); } catch { /* sin memoria */ } }
                            if (r.avisar && deps.consultas) { try { await deps.consultas.abrir(n,p.remitenteHash,para,`🚨 URGENTE, ${r.avisar}: ${text}`.slice(0,300),undefined,true); } catch { /* el aviso es un extra */ } }
                            await contar("respuestas_automaticas");
                          }
                        } catch { /* agenda no disponible: sigue el camino de siempre */ }
                      }
                    }
                    // "Cancelar por favor": dentro del plazo lo hace el agente. En medio de una reserva, "cancelar" es abandonar esa reserva.
                    if (!reiniciado && deps.cancelarChat && (tipo === "desconocido" || tipo === "cancelar") && entradaTexto && !esBoton) {
                      const pedido = pideCancelar(text), noAsiste = !pedido && tipoDeAviso(text) === "noasisto";
                      if (pedido || noAsiste) {
                        try {
                          const estadoCancelar = chat ? await chat.leerEstado(n.tenantId,p.remitenteHash,deps.ahora()) : null;
                          if (!estadoCancelar) {
                            const ops = deps.cancelarChat(n,para), ahoraPared = paredSantiago(deps.ahora());
                            const r: RespuestaCancelar | null = idBoton === "o_cancelar" ? await proponerCancelar(ahoraPared,ops) : pedido ? await cancelarPorChat(pedido.numero,ahoraPared,ops,pedido.dia) : await ofrecerCancelar(ahoraPared,ops);
                            if (r) {
                              { const op = r.avisar ? null : opcionesCancelar(r.texto); respuestaFaq = op ? mostrar(op) : r.texto; } reiniciado = true;
                              if (r.avisar && deps.consultas) { try { await deps.consultas.abrir(n,p.remitenteHash,para,`🚨 URGENTE, ${r.avisar}: ${text}`.slice(0,300),undefined,true); } catch { /* el aviso es un extra */ } }
                              await contar("respuestas_automaticas");
                            }
                          }
                        } catch { /* agenda no disponible: lo ve el equipo como siempre */ }
                      }
                    }
                    // El cliente cuenta algo ("ya reagendé para más tarde"): se le agradece y se le confirma; no es una consulta de horas.
                    if (!reiniciado && tipo === "desconocido" && entradaTexto && !esBoton && tipoDeAviso(text)) {
                      try {
                        const estadoAviso = chat ? await chat.leerEstado(n.tenantId,p.remitenteHash,deps.ahora()) : null;
                        if (estadoAviso?.etapa !== "datos") {
                          const av = await responderAviso(text,ahoraChile(deps.ahora()).fecha,para,deps.buscarCitas ? (id) => deps.buscarCitas!(n.tenantId,id) : undefined);
                          if (av) {
                            respuestaFaq = av; reiniciado = true;
                            if (chat) { try { await chat.borrarEstado(n.tenantId,p.remitenteHash); } catch { /* sin memoria */ } }
                            const urgencia = { puerta: "está afuera y no le abren", problema: "tiene un problema con su hora", noasisto: "no va a asistir o quiere cancelar" }[String(tipoDeAviso(text)) as "puerta"];
                            const aviso = estaAfuera(text) ? "{cliente} está afuera, ya le avisé que vamos de inmediato" : urgencia;
                            if (aviso && deps.consultas) { try { await deps.consultas.abrir(n,p.remitenteHash,para,`🚨 URGENTE, ${aviso}: ${text}`.slice(0,300),undefined,true); } catch { /* el aviso es un extra */ } }
                            await contar("respuestas_automaticas");
                          }
                        }
                      } catch { /* sin memoria: sigue el camino de siempre */ }
                    }
                    // "¿De la mañana?", "¿no está mal el horario?": se confirma el horario real de quien se estaba hablando.
                    if (!reiniciado && respuestaFaq === null && tipo === "desconocido" && entradaTexto && !esBoton && deps.ultimoMensajeAgente && deps.horariosProfesionales && datosNegocio && dudaDeHorario(text)) {
                      try {
                        const ultimo = await deps.ultimoMensajeAgente(n.tenantId,p.remitenteHash);
                        const ids = (datosNegocio.profesionales ?? []).map((x) => x.id).filter((x): x is string => !!x);
                        const c = ultimo && ids.length ? confirmarHorario(ultimo,datosNegocio,await deps.horariosProfesionales(n.tenantId,ids)) : null;
                        if (c) { respuestaFaq = c; reiniciado = true; await contar("respuestas_automaticas"); }
                      } catch { /* sin ese dato se sigue como siempre */ }
                    }
                    // «Confirmo la de mañana a las 8»: se revisa en la agenda y se contesta, sin avisar a nadie.
                    if (!reiniciado && respuestaFaq === null && tipo === "desconocido" && entradaTexto && !esBoton && deps.buscarCitas) {
                      const confirma = diceConfirmarHora(text);
                      if (confirma) {
                        try {
                          const ok = respuestaConfirmaHora(confirma,await deps.buscarCitas(n.tenantId,{ telefono: para }),ahoraChile(deps.ahora()).fecha);
                          if (ok) { respuestaFaq = ok; reiniciado = true; await contar("respuestas_automaticas"); }
                        } catch { /* agenda no disponible: sigue el camino de siempre */ }
                      }
                    }
                    if (!reiniciado && respuestaFaq === null && tipo === "desconocido" && entradaTexto && !esBoton && pideCotizacionSinDetalle(text)) { respuestaFaq = TEXTO_COTIZACION; reiniciado = true; await contar("respuestas_automaticas"); }
                    // Entender antes de responder: si falta información, se pregunta; si necesita a una persona, va con un resumen.
                    // No interviene en saludos, opciones del menú, avisos ya reconocidos ni en medio de una reserva.
                    if (!reiniciado && respuestaFaq === null && !conCerebro && deps.comprender && tipo === "desconocido" && entradaTexto && !esBoton && esConsultable(text) && !esCierreConversacion(text) && !esAfirmativoSuelto(text) && !tipoDeAviso(text) && !respuestaDeAtraso(text,datosNegocio) && !esPedidoGeneral(text)) {
                      try {
                        const enCurso = chat ? await chat.leerEstado(n.tenantId,p.remitenteHash,deps.ahora()) : null;
                        const cambiando = chat?.precargado ? await chat.precargado(n.tenantId,p.remitenteHash,deps.ahora()) : null;
                        const d = enCurso || cambiando ? null : await deps.comprender(n,p.remitenteHash,text);
                        if (d?.tipo === "preguntar") { respuestaFaq = d.pregunta; reiniciado = true; await contar("respuestas_automaticas"); }
                        else if (d?.tipo === "persona" && deps.consultas && await deps.consultas.abrir(n,p.remitenteHash,para,`${d.resumen} (escribió: ${text})`.slice(0,300))) { respuestaFaq = TEXTO_AL_CLIENTE; reiniciado = true; await contar("derivadas_persona"); }
                      } catch { /* si falla la comprensión, se responde como siempre */ }
                    }
                    // 0c) "¿Quedó agendada mi hora?" / "no me llegó el correo": pide correo o código y revisa la agenda. No interviene mientras entrega sus datos para reservar.
                    if (!reiniciado && deps.buscarCitas && tipo === "desconocido" && entradaTexto && !esBoton) {
                      try {
                        const estadoCita = chat ? await chat.leerEstado(n.tenantId,p.remitenteHash,deps.ahora()) : null;
                        if (estadoCita?.etapa !== "datos") {
                          const mc = await responderMiCita(text,ahoraChile(deps.ahora()).fecha,(id) => deps.buscarCitas!(n.tenantId,id),para);
                          if (mc) {
                            respuestaFaq = mc.texto; reiniciado = true;
                            if (chat) { try { await chat.borrarEstado(n.tenantId,p.remitenteHash); } catch { /* sin memoria */ } }
                            if (mc.sinResultado && deps.consultas) { try { await deps.consultas.abrir(n,p.remitenteHash,para,`No encuentro su hora: ${text}`.slice(0,300)); } catch { /* el aviso es un extra */ } }
                            await contar("respuestas_automaticas");
                          }
                        }
                      } catch { /* agenda no disponible: sigue el flujo de siempre */ }
                    }
                    // 1) Conversación de reserva en curso (elegir hora, enviar datos).
                    // "Voy atrasado": la regla de espera del negocio, antes de que se lea como otra cosa.
                    if (respuestaFaq === null && tipo === "desconocido" && !esBoton) {
                      const atraso = respuestaDeAtraso(text,datosNegocio);
                      if (atraso) {
                        respuestaFaq = atraso;
                        if (deps.consultas && atrasoSobreElMargen(text,atraso)) {
                          let avisado = false;
                          try { avisado = await deps.consultas.abrir(n,p.remitenteHash,para,`🚨 URGENTE, avisa un atraso mayor al margen: ${text}`.slice(0,300),undefined,true); } catch { /* se responde la regla */ }
                          if (avisado) respuestaFaq = `${atraso}\n\n${AVISO_ATRASO_LARGO}`;
                        }
                        await contar("respuestas_automaticas");
                      } else if (idBoton === "o_atraso") {
                        // El negocio no tiene cargada una regla de espera: no se inventa, se le avisa al equipo.
                        let ok = false;
                        if (deps.consultas) { try { ok = await deps.consultas.abrir(n,p.remitenteHash,para,"🚨 URGENTE, avisa que viene con atraso (tocó el botón)",undefined,true); } catch { ok = false; } }
                        respuestaFaq = ok ? "Gracias por avisar 🙌 Ya le dije al equipo y te responden por aquí." : "Gracias por avisar 🙌 Escríbeme cuántos minutos te faltan para llegar.";
                        await contar("respuestas_automaticas");
                      }
                    }
                    // «Lo voy a pensar», «después te aviso»: se le deja la puerta abierta, sin insistir ni molestar al equipo.
                    if (!curso && !reiniciado && !otroTema && respuestaFaq === null && tipo === "desconocido" && entradaTexto && !esBoton && momentoDelCurso(text) === "pensar") {
                      respuestaFaq = "¡Claro, sin apuro! 🙌 Cuando te decidas, escríbeme *reservar* y te muestro las horas que queden."; reiniciado = true; await contarEscrito("e_pensar"); await contar("respuestas_automaticas");
                    }
                    if (chat && !reiniciado && !otroTema && respuestaFaq === null) {
                      try {
                        const rc = await manejarReservaChat(text,para,datosNegocio,depsReserva(esBoton));
                        if (rc) {
                          respuestaFaq = rc.texto; derivarChat = !!rc.derivar; listaChat = rc.lista ?? null;
                          if (rc.reofrecer) {
                            let o: Awaited<ReturnType<typeof ofrecerHoras>> = null;
                            try { o = await ofrecerHoras(`tienen horas ${textoDeFecha(rc.reofrecer.fecha,ahoraChile(deps.ahora()).fecha)}`,rc.reofrecer.servicioId); } catch { o = null; }
                            respuestaFaq = o ? `${rc.texto}\n\n${o.texto}` : `${rc.texto.split(". ")[0]}. Escríbeme otro día u otra hora y la busco.`; listaChat = o?.lista ?? null;
                          }
                        }
                      } catch { /* memoria o agenda no disponible: se sigue como antes */ }
                    }
                    // Pidió hora con sus palabras («corte y barba hoy en la tarde», «después de las 6», «y Pablo o Enzo?»): horas reales al tiro, sin gastar IA.
                    if (chat && deps.horasLibres && !reiniciado && !otroTema && respuestaFaq === null && tipo === "desconocido" && entradaTexto && !esBoton) {
                      try {
                        const ah = ahoraChile(deps.ahora()), previo = await chat.leerEstado(n.tenantId,p.remitenteHash,deps.ahora());
                        const cambiando = chat.precargado ? await chat.precargado(n.tenantId,p.remitenteHash,deps.ahora()) : null;
                        const pedido = previo?.etapa === "datos" ? null : interpretarPedido(text,datosNegocio,previo?.etapa === "oferta" ? previo.datos : null,ah.fecha,!!cambiando);
                        if (pedido) {
                          const servicioId = pedido.servicioId ?? cambiando?.servicioId;
                          let o = await ofrecerHoras(pedido.consulta,servicioId,pedido);
                          if (!o && pedido.ids && !pedido.nombro) o = await ofrecerHoras(pedido.consulta,servicioId,{ rango: pedido.rango }); // esa persona no tiene: quizás otra sí
                          // Más horas que las que caben en una lista: las escribe todas la consulta de disponibilidad, por franja.
                          const muchas = !!pedido.todas && (o?.oferta.opciones[0]?.horas.length ?? 0) > 8; if (muchas) o = null;
                          if (o && (pedido.todas || (pedido.ids?.length ?? 0) === 2)) {
                            // Todas las horas de esa persona, o una de cada uno si nombró a dos.
                            const ops = o.oferta.opciones, sugeridas = (pedido.todas ? ops.slice(0,1).flatMap((x) => x.horas.map((hora) => ({ x, hora }))) : ops.map((x) => ({ x, hora: x.horas[0] }))).slice(0,8).map(({ x, hora }) => ({ id: x.id, nombre: x.nombre, duracionMin: x.duracionMin, fecha: x.fecha, hora }));
                            const oferta = { ...o.oferta, sugeridas, numeradas: true, ...(pedido.todas ? { completa: true } : {}) };
                            if (sugeridas.length) { await chat.guardarEstado(n.tenantId,p.remitenteHash,{ etapa: "oferta", datos: oferta },deps.ahora() + VIGENCIA_MIN * 60000); const lista = listaDeHoras(oferta,ah.fecha); o = { ...o, oferta, lista }; if (lista && ops.length > 1) o.texto = `${textoDeFecha(ops[0].fecha,ah.fecha).replace(/^./,(c) => c.toUpperCase())} tengo estas horas:\n${sugeridas.map((x,i) => `${i + 1}. *${x.hora}* con ${x.nombre.trim().split(" ").slice(0,2).join(" ")}`).join("\n")}\n\n¿Cuál te acomoda?`; }
                          }
                          const uno = o?.oferta.opciones.length === 1 ? o.oferta.opciones[0] : null, fecha = o?.oferta.opciones[0]?.fecha;
                          if (o && fecha) {
                            const deUno = uno && o.lista && !/\bno (?:tiene|atiende|hay)\b/.test(o.texto) ? horasDeUno(o.lista,uno.nombre) : null;
                            const dicho = pedido.todas && uno ? `Estas son todas las horas de *${uno.nombre.trim()}* ${textoDeFecha(uno.fecha,ah.fecha)}. ¿Cuál te acomoda?` : pedido.rango ? o.texto.replace(/no hay horas disponibles\./,`no me quedan horas ${pedido.rango.texto}.`).replace(/no tiene horas disponibles/,`no tiene horas ${pedido.rango.texto}`) : o.texto;
                            respuestaFaq = deUno && dicho === o.texto ? mostrar(deUno) : dicho; if (!respaldo) listaChat = o.lista;
                          } else if (pedido.rango) respuestaFaq = mostrar(opcionesDeDia(datosNegocio,ah.fecha,ah.minutos,`No encontré horas ${pedido.rango.texto}. ¿Probamos con otra opción?`));
                          if (respuestaFaq !== null) { await contar("consultas_disponibilidad"); await contarEscrito("e_hora"); }
                        }
                      } catch { /* agenda no disponible: sigue el camino de siempre */ }
                    }
                    // Tocó una opción de una lista vencida (o la agenda falló): nunca se lee como el menú (el "2" abría el curso); se le muestran las horas de ahora.
                    if (tocoOpcion && !reiniciado && respuestaFaq === null) {
                      let o: Awaited<ReturnType<typeof ofrecerHoras>> = null;
                      try { o = await ofrecerHoras("tienen horas disponibles"); } catch { o = null; }
                      respuestaFaq = o ? `Esa lista ya no está al día. Esto es lo que hay ahora:\n\n${o.texto}` : "Esa lista ya no está al día. Dime qué día y a qué hora te acomoda y la busco."; listaChat = o?.lista ?? null;
                      await contar("respuestas_automaticas");
                    }
                    // "¿Y los precios?": la lista del catálogo, ordenada. Si venían hablando del curso, manicure o un trabajo químico, lo ve la IA con la conversación.
                    if (!curso && !reiniciado && !otroTema && respuestaFaq === null && tipo === "desconocido" && entradaTexto && !esBoton && pideListaDePrecios(text)) {
                      let previo: string | null = null;
                      try { previo = (await deps.ultimoMensajeAgente?.(n.tenantId,p.remitenteHash,360)) ?? null; } catch { /* sin memoria */ }
                      const otro = previo && !esTextoMenu(previo) && !previo.includes("*Cortes*") && (DEL_CURSO.test(previo) || DE_QUIMICOS.test(previo) || esRespuestaManicure(previo));
                      const precios = otro ? null : listaDePrecios(datosNegocio);
                      if (precios) { respuestaFaq = precios; esListaPrecios = true; await contar("respuestas_automaticas"); }
                    }
                    // Agente inteligente: lo que no fue un paso claro de la reserva lo entiende la IA antes que las reglas de palabras.
                    if (conCerebro && !reiniciado && respuestaFaq === null && entradaTexto && !esManipulacion(text) && /[a-záéíóúüñ]{2,}/i.test(text) && !esCierreConversacion(text) && !esRisa(text) && !pideHumano(text) && opcionMenu(text) === null && !esPedidoGeneral(text) && !pideHoraYLlegada(text) && !(precioSinServicio(text) && !(await chat?.leerEstado(n.tenantId,p.remitenteHash,deps.ahora()).catch(() => null)))) {
                      try {
                        const d = await conTiempoMaximo(deps.cerebro!.pensar(n,p.remitenteHash,para,text,datosNegocio),20000);
                        const avisar = async (t: string, urgente: boolean) => { if (!deps.consultas) return false; try { return await deps.consultas.abrir(n,p.remitenteHash,para,t.slice(0,300),undefined,urgente); } catch { return false; } };
                        if (d?.tipo === "responder" || d?.tipo === "preguntar") { respuestaFaq = d.texto; ofrecerDespues = d.tipo === "responder" && d.ofrecerHoras === true; await contar("respuestas_automaticas"); }
                        else if (d?.tipo === "persona") { if (await avisar(`${d.resumen} (escribió: ${text})`,false)) { respuestaFaq = TEXTO_AL_CLIENTE; await contar("derivadas_persona"); } }
                        else if (d?.tipo === "accion" && d.accion === "ver_horas") { consulta = d.consulta; }
                        else if (d?.tipo === "accion" && d.accion === "llego") {
                          if (await avisar(`🚨 URGENTE, {cliente} está afuera, ya le avisé que vamos de inmediato: ${text}`,true)) { respuestaFaq = "¡Gracias por avisar! 🙌 Ya le avisé al equipo, vamos de inmediato."; await contar("respuestas_automaticas"); }
                        }
                        else if (d?.tipo === "accion" && deps.cancelarChat) {
                          const cambiando = d.accion === "cambiar" && chat?.precargado ? await chat.precargado(n.tenantId,p.remitenteHash,deps.ahora()) : null;
                          if (!cambiando) {
                            const pared = paredSantiago(deps.ahora());
                            const r = d.accion === "cambiar" ? await cambiarPorChat(null,pared,deps.cancelarChat(n,para,p.remitenteHash)) : await proponerCancelar(pared,deps.cancelarChat(n,para));
                            { const op = d.accion === "cambiar" && !r.avisar ? await conDias(r.texto) : r.avisar ? null : opcionesCancelar(r.texto); respuestaFaq = op ? mostrar(op) : r.texto; }
                            if (chat) { try { await chat.borrarEstado(n.tenantId,p.remitenteHash); } catch { /* sin memoria */ } }
                            if (r.avisar) await avisar(`🚨 URGENTE, ${r.avisar}: ${text}`,true);
                            await contar("respuestas_automaticas");
                          }
                        }
                      } catch { /* sin IA o demora: responde el agente de siempre */ }
                    }
                    // «Uf, es caro» sin IA que lo lea: la lista de precios reales, por si le acomoda otra opción. Nunca se ofrece un descuento.
                    if (!curso && !conCerebro && !reiniciado && respuestaFaq === null && tipo === "desconocido" && entradaTexto && !esBoton && momentoDelCurso(text) === "caro") {
                      const precios = listaDePrecios(datosNegocio);
                      if (precios) { respuestaFaq = `Te entiendo 🙌 Estos son los precios, por si te acomoda otra opción:\n\n${precios}`; esListaPrecios = true; await contarEscrito("e_caro"); await contar("respuestas_automaticas"); }
                    }
                    if (respuestaFaq === null && tipo === "desconocido" && deps.conMenu) {
                      // Respuesta a las opciones del menú: 1 reservar, 2 curso, 3 precios/horarios/ubicación, 4 una persona.
                      const op = opcionMenu(text);
                      const suMenu = menuDelNegocio(datosNegocio), propia = opcionPropia(op, suMenu), conCurso = negocioConArchivos(datosNegocio?.negocio.linkReserva);
                      if (propia?.tipo === "otras") { respuestaFaq = mostrar(opcionesOtras()); await contar("respuestas_automaticas"); }
                      else if (propia?.tipo === "boton" && propia.boton.respuesta) { respuestaFaq = propia.boton.respuesta; await contar("respuestas_automaticas"); }
                      else if (propia?.tipo === "boton" && !(pideInfoGeneral(propia.boton) && infoGeneral(datosNegocio))) { consulta = propia.boton.titulo; desdeMenu = true; }
                      else if (propia?.tipo === "reservar") { consulta = CONSULTA_POR_OPCION[1]; desdeMenu = true; }
                      else if (op === 4) { respuestaFaq = mostrar(opcionesOtras()); await contar("respuestas_automaticas"); }
                      else if (((op === 3 && !suMenu.length) || (propia?.tipo === "boton" && pideInfoGeneral(propia.boton)) || (op === null && !conCurso && /^(?:hola )?(?:(?:quiero|necesito|me das|dame) )?(?:mas )?(?:info|informacion)$/.test(normalizar(text).replace(/[^a-zñ ]/g," ").replace(/\s+/g," ").trim()))) && infoGeneral(datosNegocio)) { const info = infoGeneral(datosNegocio) as string; respuestaFaq = deps.conCta ? conLlamadaAReservar(info,datosNegocio?.negocio.linkReserva) : info; ofrecerDespues = esListaPrecios = true; await contar("respuestas_automaticas"); }
                      else if (op !== null && suMenu.length && propia === null) { respuestaFaq = textoMenu(datosNegocio,"no_entendi"); await contar("respuestas_automaticas"); } // un número que su menú no tiene
                      else if (conCurso && (op === 2 || (op === null && pideInfoCursoGeneral(text)))) { respuestaFaq = textoResumenCurso(); await contar("respuestas_automaticas"); }
                      else if (op === 5) { respuestaFaq = textoManicure(); await contar("respuestas_automaticas"); } // sin reserva en curso, el 5 del menú es Manicure
                      else if (op !== null) {
                        // "1. Deseo reservar" cuando ya vio horas: se le pregunta con quién, en vez de repetir la misma lista.
                        let yaVio = false;
                        if (op === 1 && chat) { try { yaVio = (await chat.leerEstado(n.tenantId,p.remitenteHash,deps.ahora()))?.etapa === "oferta"; } catch { yaVio = false; } }
                        const preferencia = yaVio ? preguntaPreferencia(datosNegocio) : null;
                        if (preferencia) { respuestaFaq = preferencia; await contar("respuestas_automaticas"); }
                        else { consulta = CONSULTA_POR_OPCION[op]; desdeMenu = true; }
                      }
                    }
                    // Pide el video del curso: el enlace va tal cual, sin pasar por la IA.
                    if (respuestaFaq === null && tipo === "desconocido") {
                      const enl = enlacesPedidos(consulta,datosNegocio?.negocio.linkReserva);
                      if (enl.length > 0) { respuestaFaq = enl[0]; await contar("respuestas_automaticas"); }
                    }
                    // Pide un archivo ("la malla del curso"): se responde corto y el archivo sale después, sin pasar por la IA.
                    if (respuestaFaq === null && tipo === "desconocido" && deps.archivos && text.split(/\s+/).filter(Boolean).length <= 10) {
                      const pedidos = deps.archivos.pedidos(consulta,datosNegocio?.negocio.linkReserva) as any[];
                      if (pedidos.length > 0 && typeof pedidos[0]?.caption === "string") { respuestaFaq = pedidos[0].caption; await contar("respuestas_automaticas"); }
                    }
                    // Gracias / chao, y un "sí" suelto sin pregunta pendiente: respuesta corta, sin IA.
                    if (respuestaFaq === null && tipo === "desconocido" && deps.conMenu && !esBoton) {
                      if (esRisa(text)) { respuestaFaq = TEXTO_RISA; await contar("respuestas_automaticas"); }
                      else if (esCierreConversacion(text)) { respuestaFaq = textoDeCierre(text); await contar("respuestas_automaticas"); }
                      else if (esAfirmativoSuelto(text)) { respuestaFaq = TEXTO_AFIRMATIVO_SUELTO; await contar("respuestas_automaticas"); }
                    }
                    // Pedir a una persona, o cambiar / cancelar una hora: respuesta directa (con el teléfono real), sin pasar por la IA.
                    if (respuestaFaq === null && tipo === "desconocido" && deps.derivarAlTelefono && !esBoton) {
                      // Sin teléfono público cargado no se manda a nadie a llamar: se le pasa el mensaje al equipo y se le responde por este mismo chat.
                      const pasarAlEquipo = async () => {
                        let ok = false;
                        if (deps.consultas && entradaTexto) { try { ok = await deps.consultas.abrir(n,p.remitenteHash,para,text); } catch { ok = false; } }
                        respuestaFaq = ok ? TEXTO_AL_CLIENTE : "Listo, le paso tu mensaje al equipo y te responden por aquí en cuanto puedan.";
                        if (ok) await contar("derivadas_persona"); else derivarChat = true;
                      };
                      if (pideCambio(text)) { const t = textoCambio(datosNegocio); if (t) { respuestaFaq = t; await contar("respuestas_automaticas"); } else await pasarAlEquipo(); }
                      else if (pideHumano(text)) { const t = textoDerivacionTelefono(datosNegocio,"Claro, te atiende una persona del equipo."); if (t) { respuestaFaq = t; derivarChat = true; } else await pasarAlEquipo(); }
                    }
                    // Pide el teléfono y el negocio no tiene uno público: se atiende por este mismo WhatsApp.
                    if (respuestaFaq === null && tipo === "desconocido" && entradaTexto && !esBoton && datosNegocio && !datosNegocio.negocio.telefono && /\b(telefono|llamarlos|llamarte|numero de contacto|numero de telefono)\b/.test(normalizar(text))) {
                      respuestaFaq = "Puedes escribirnos por aquí mismo, en este WhatsApp: te atendemos y te respondemos por este chat."; await contar("respuestas_automaticas");
                    }
                    // Pide hora sin decir más: se le pregunta con quién (o el primero disponible) y se sigue por el chat.
                    if (respuestaFaq === null && tipo === "desconocido" && entradaTexto && !esBoton && chat && deps.horasLibres) {
                      // Pide hora: se le muestran altiro horas concretas para tocar, sin preguntarle nada antes.
                      if (esPedidoGeneral(consulta) || pideHoraYLlegada(consulta)) {
                        let o: Awaited<ReturnType<typeof ofrecerHoras>> = null;
                        try { o = await ofrecerHoras("tienen horas disponibles"); } catch { o = null; }
                        const llegada = preguntaOrdenDeLlegada(consulta) ? responderFaq("atienden por orden de llegada",datosNegocio) : null;
                        const antes = llegada?.tipo === "respuesta" ? `${llegada.texto}\n\n` : "";
                        const texto = o?.texto ?? preguntaPreferencia(datosNegocio);
                        if (texto) { respuestaFaq = `${antes}${texto}`; listaChat = o?.lista ?? null; await contar("respuestas_automaticas"); }
                      }
                      else if (precioSinServicio(consulta)) {
                        // Barbería: casi siempre preguntan por el corte. En otro rubro va la lista completa.
                        if ((datosNegocio?.servicios ?? []).some((x) => /\bcortes?\b/i.test(x.nombre))) consulta = "cuanto sale el corte";
                        else { const l = listaDePrecios(datosNegocio); if (l) { respuestaFaq = l; esListaPrecios = true; await contar("respuestas_automaticas"); } }
                      }
                      else consulta = consultaDePreferencia(consulta,datosNegocio) ?? consulta;
                    }
                    // 1b) Quién hace qué servicio, con los datos reales de la agenda de cada profesional.
                    if (respuestaFaq === null && tipo === "desconocido" && deps.serviciosPorProfesional && entradaTexto && !esBoton && datosNegocio) {
                      try {
                        const ids = (datosNegocio.profesionales ?? []).map((x) => x.id).filter((x): x is string => !!x);
                        if (ids.length > 0) {
                          const r = responderServicioProfesional(consulta,datosNegocio,await deps.serviciosPorProfesional(n.tenantId,ids));
                          if (r) { respuestaFaq = r; await contar("respuestas_automaticas"); }
                        }
                      } catch { /* sin ese dato se sigue con el flujo de siempre */ }
                    }
                    // 1b-2) Precio o duración de un servicio, con el catálogo real (sin confundirse por nombres repetidos).
                    if (respuestaFaq === null && tipo === "desconocido" && entradaTexto && !esBoton && datosNegocio) {
                      const r = responderPrecioServicio(consulta,datosNegocio);
                      if (r) { respuestaFaq = r; await contar("respuestas_automaticas"); }
                    }
                    // 1c) Horario de trabajo de un profesional ("¿Nicolás atiende en las mañanas?"): días y horas reales + su próxima hora libre.
                    if (respuestaFaq === null && tipo === "desconocido" && deps.horariosProfesionales && entradaTexto && !esBoton && datosNegocio) {
                      try {
                        const ids = (datosNegocio.profesionales ?? []).map((x) => x.id).filter((x): x is string => !!x);
                        if (ids.length > 0) {
                          const hor = await deps.horariosProfesionales(n.tenantId,ids);
                          // Se resuelve la próxima hora libre solo del profesional nombrado (hasta 7 días), antes de redactar.
                          let proxima: Record<string,string> = {};
                          const previa = responderHorarioProfesional(consulta,datosNegocio,hor,ahoraChile(deps.ahora()).fecha);
                          if (previa && deps.horasLibres) {
                            const nom = (datosNegocio.profesionales ?? []).find((x) => x.id && previa.includes(`*${x.nombre}*`));
                            if (nom?.id) {
                              const ah = ahoraChile(deps.ahora());
                              for (let i = 0; i < 7; i++) {
                                const f = sumar(ah.fecha,i);
                                const r = await conTiempoMaximo(deps.horasLibres(nom.id,f,nom.duracionMin ?? 45),4000);
                                const hs = r.slots.map((x) => x.slice(11,16)).filter((x) => i > 0 || Number(x.slice(0,2)) * 60 + Number(x.slice(3,5)) > ah.minutos);
                                if (!r.cerrado && hs.length > 0) { proxima[nom.id] = `${i === 0 ? "Hoy" : i === 1 ? "Mañana" : textoDeFecha(f,ah.fecha).replace(/^el /,"El ")} tiene horas libres: ${hs.slice(0,3).join(" · ")}.`; break; }
                              }
                              if (!proxima[nom.id]) proxima[nom.id] = "En los próximos 7 días no le veo horas libres.";
                            }
                          }
                          const r = responderHorarioProfesional(consulta,datosNegocio,hor,ahoraChile(deps.ahora()).fecha,(id) => proxima[id] ?? null);
                          if (r) { respuestaFaq = r; await contar("respuestas_automaticas"); }
                        }
                      } catch { /* sin ese dato se sigue con el flujo de siempre */ }
                    }
                    if (respuestaFaq === null && tipo === "desconocido") {
                      // 2) Consulta de disponibilidad ("¿Matías tiene hora a las 3?"); si no aplica o falla, la FAQ.
                      if (deps.horasLibres) {
                        try {
                          // Si ya se le ofreció algo, el seguimiento ("¿y Valentina a las 10:15?") hereda esa fecha y responde más corto.
                          let previo: EstadoChat | null = null;
                          if (chat) { try { previo = await chat.leerEstado(n.tenantId,p.remitenteHash,deps.ahora()); } catch { /* sin memoria: respuesta normal */ } }
                          // Si ya estaba en el paso de datos, se sigue hablando de ese día y esa hora ("¿qué barberos más tienen a esa hora?").
                          const fechaOferta = previo?.etapa === "oferta" ? previo.datos.opciones[0]?.fecha : previo?.etapa === "datos" ? previo.datos.fecha : undefined;
                          const horaContexto = previo?.etapa === "datos" ? previo.datos.hora : previo?.etapa === "oferta" ? (previo.datos.horaPendiente ?? previo.datos.horaExacta ?? undefined) : undefined;
                          if (horaContexto && /\b(esa|misma|esta) hora\b/i.test(consulta)) consulta = consulta.replace(/\b(a )?(esa|misma|esta) hora\b/i, `a las ${horaContexto}`);
                          const unica = previo?.etapa === "oferta" && previo.datos.opciones.length === 1 ? previo.datos.opciones[0] : undefined;
                          // Servicio pedido ("quiero reservar rizos"): solo quienes lo hacen y con su duración; se conserva hasta el cierre.
                          const svTxt = servicioPedido(consulta,datosNegocio);
                          const svId = svTxt?.id ?? (previo?.etapa === "oferta" ? previo.datos.servicioId : undefined);
                          const sv = svId ? (datosNegocio?.servicios ?? []).find((x) => x.id === svId) : undefined;
                          // Cambiando su hora, basta que diga el día o la hora ("el viernes en la tarde").
                          const cambiaHora = !previo && chat?.precargado && DICE_CUANDO.test(normalizar(consulta)) ? await chat.precargado(n.tenantId,p.remitenteHash,deps.ahora()).catch(() => null) : null;
                          const consultaDisp = svTxt || cambiaHora ? `${consulta} tienen horas` : consulta;
                          const d = await conTiempoMaximo(responderDisponibilidad(consultaDisp,datosNegocio,{ahora:deps.ahora,horasLibres:deps.horasLibres,...(sv && typeof sv.duracionMin === "number" ? { servicio: { id: svId as string, nombre: sv.nombre, duracionMin: sv.duracionMin } } : {}),...(fechaOferta ? { fechaPorDefecto: fechaOferta } : {}),...(unica ? { profesionalPorDefecto: unica.id, horasOfrecidas: unica.horas } : {})}),6000);
                          if (d.tipo === "respuesta") {
                            // Pidió un servicio: se le dice quiénes lo hacen y cuánto dura, antes de las horas.
                            const intro = svTxt && sv && typeof sv.duracionMin === "number" ? introServicio({ id: svId as string, nombre: sv.nombre, duracionMin: sv.duracionMin },datosNegocio) : null;
                            respuestaFaq = intro ? `${intro}\n\n${d.texto}` : d.texto;
                            if (d.oferta) listaChat = listaDeHoras(d.oferta,ahoraChile(deps.ahora()).fecha);
                            // «¿Vicente tiene horas?»: se muestran para tocar, en vez de preguntarle en qué horario busca (en un chat real se le preguntó dos veces seguidas).
                            const uno = !intro && listaChat && d.oferta?.opciones.length === 1 && /¿En qué horario buscas\?/.test(d.texto) ? horasDeUno(listaChat,d.oferta.opciones[0].nombre) : null;
                            if (uno) { respuestaFaq = mostrar(uno); respaldo = d.texto; }
                            await contar("consultas_disponibilidad");
                            if (chat && d.oferta) {
                              try { await chat.guardarEstado(n.tenantId,p.remitenteHash,{ etapa: "oferta", datos: d.oferta },deps.ahora() + VIGENCIA_MIN * 60000); await contar("ofertas_horas"); } catch { /* sin memoria: igual se muestra la respuesta */ }
                              // Cierre rápido: si ya dijo con quién y a qué hora quiere agendar y esa hora está libre, se piden los datos de una vez.
                              if (d.oferta.horaExacta && d.oferta.opciones.length === 1 && INTENCION_AGENDAR.test(normalizar(text)) && !/\b(?:cer[cd]a|cercan[oa]s?|algo|saber|ver|mas o menos)\b/.test(normalizar(text))) {
                                try {
                                  const rc = await manejarReservaChat("si",para,datosNegocio,depsReserva(false));
                                  if (rc) { respuestaFaq = rc.texto; derivarChat = !!rc.derivar; listaChat = rc.lista ?? null; }
                                } catch { /* se deja la respuesta de disponibilidad */ }
                              }
                            }
                          }
                        } catch { /* agenda no disponible o demora: se sigue con la FAQ */ }
                      }
                      if (respuestaFaq === null) {
                        const faq = responderFaq(consulta,datosNegocio);
                        if (faq.tipo === "respuesta") { respuestaFaq = deps.conCta ? conLlamadaAReservar(faq.texto,datosNegocio?.negocio.linkReserva,consulta) : faq.texto; await contar("respuestas_automaticas"); }
                      }
                      // 2b) Varias preguntas en un mensaje (AGENTE_MULTI_PREGUNTA=1, apagado por defecto): cada parte pasa por la FAQ y, si no, por la IA.
                      // Solo responde si TODAS las partes tienen respuesta; si no, sigue el flujo de siempre.
                      if (respuestaFaq === null && multiPreguntaActivo()) {
                        try {
                          const multi = await responderPartes(consulta, async (parte) => {
                            const f = responderFaq(parte,datosNegocio);
                            if (f.tipo === "respuesta") return f.texto;
                            return deps.ia ? await conTiempoMaximo(deps.ia(n.tenantId,parte,datosNegocio,p.remitenteHash),26000) : null;
                          });
                          if (multi !== null) { respuestaFaq = deps.conCta ? conLlamadaAReservar(multi,datosNegocio?.negocio.linkReserva,consulta) : multi; await contar("respuestas_automaticas"); }
                        } catch { /* sin respuesta múltiple: sigue el flujo normal */ }
                      }
                      // 3) Modo Avanzado (IA) con el contexto del negocio, solo si lo anterior no respondió.
                      if (respuestaFaq === null && deps.ia) {
                        try { const ia = await conTiempoMaximo(deps.ia(n.tenantId,consulta,datosNegocio,p.remitenteHash),26000); respuestaFaq = ia !== null && deps.conCta ? conLlamadaAReservar(ia,datosNegocio?.negocio.linkReserva,consulta) : ia; } catch { /* sin IA: se deriva a una persona */ }
                      }
                    }
                    // A punto de contestar exactamente lo mismo que recién: no le sirvió. La IA lo mira con la conversación completa.
                    if (respuestaFaq !== null && conCerebro && !listaChat && !derivarChat && entradaTexto && !esBoton && deps.ultimoMensajeAgente && respuestaFaq !== TEXTO_AL_CLIENTE && !esCierreConversacion(text) && !esSoloSaludo(text)) {
                      try {
                        if (await deps.ultimoMensajeAgente(n.tenantId,p.remitenteHash,30) === conAmPm(respuestaFaq)) {
                          const d = await conTiempoMaximo(deps.cerebro!.pensar(n,p.remitenteHash,para,text,datosNegocio),20000);
                          if (d?.tipo === "responder" || d?.tipo === "preguntar") respuestaFaq = d.texto;
                        }
                      } catch { /* sale la respuesta que había */ }
                    }
                    // Preguntó un precio (o la IA vio que quiere atenderse) y ya tiene su respuesta: se le muestran horas para que reserve de inmediato. Una vez por conversación.
                    if (respuestaFaq !== null && chat && !reiniciado && !otroTema && !derivarChat && !listaChat && tipo === "desconocido" && (!esBoton || ofrecerDespues) && respuestaFaq !== TEXTO_AL_CLIENTE
                      && (ofrecerDespues || (PREGUNTA_PRECIO.test(normalizar(text)) && /\$\s?\d/.test(respuestaFaq))) && (esListaPrecios || ![respuestaFaq,text].some((x) => DEL_CURSO.test(x) || DE_QUIMICOS.test(x))) && !esRespuestaManicure(respuestaFaq)) {
                      try {
                        const enCurso = await chat.leerEstado(n.tenantId,p.remitenteHash,deps.ahora());
                        const cambiando = chat.precargado ? await chat.precargado(n.tenantId,p.remitenteHash,deps.ahora()) : null;
                        // Quien ya tiene una hora tomada no necesita que le ofrezcan otra.
                        let yaTiene = false;
                        if (deps.buscarCitas) { try { yaTiene = ((await deps.buscarCitas(n.tenantId,{ telefono: para }))?.citas ?? []).length > 0; } catch { yaTiene = false; } }
                        if (!enCurso && !cambiando && !yaTiene) {
                          const sv = servicioPedido(text,datosNegocio), o = await ofrecerHoras("tienen horas disponibles",sv && respuestaFaq.includes(sv.nombre) ? sv.id : undefined);
                          if (o) { antesDeHoras = respuestaFaq.split(`\n\n${TEXTO_CTA}`)[0]; respuestaFaq = o.texto; listaChat = o.lista; } // la respuesta y las horas van en dos mensajes
                        }
                      } catch { /* la respuesta sale igual, sin las horas */ }
                    }
                  }
                }
                if (respuestaFaq !== null && deps.admin && !derivarChat && !DEL_CURSO.test(consulta) && !DEL_CURSO.test(respuestaFaq) && !esTextoMenu(respuestaFaq) && !esTextoCurso(respuestaFaq) && !esTextoManicure(respuestaFaq) && !esRespuestaManicure(respuestaFaq) && pideHorario(consulta)) {
                  // Avisos del dueño (p. ej. "el viernes 27 cerramos a las 13:00") en las respuestas sobre horarios u horas.
                  try { respuestaFaq = conAvisos(respuestaFaq, await deps.admin.avisosVigentes(n.tenantId, ahoraChile(deps.ahora()).fecha)); } catch { /* sin avisos: la respuesta sale igual */ }
                }
                // El curso siempre deja el siguiente paso a un toque (en el mismo mensaje; si va la malla en PDF, justo después).
                const delCurso = respuestaFaq !== null && !listaChat && !derivarChat && p.tipo !== "button" && deps.responderLista && negocioConArchivos(datosMenu?.negocio.linkReserva) && respuestaFaq !== TEXTO_AL_CLIENTE && idBoton !== "c_nogracias" && idBoton !== "c_persona"
                  && !esTextoCurso(respuestaFaq) && !esTextoTransferencia(respuestaFaq) && !esCierreConversacion(consulta) && (delCursoYa || DEL_CURSO.test(respuestaFaq) || DEL_CURSO.test(consulta)) && respuestaFaq !== TEXTO_CURSO_PAGO && !esTextoMenu(respuestaFaq);
                let trasElArchivo: Opciones | null = null;
                if (delCurso && respuestaFaq !== null) {
                  const filas = botonesTrasCurso(idBoton,respuestaFaq);
                  const conMalla = respuestaFaq === textoResumenCurso() || /\bmalla\b/i.test(consulta) || (!esBoton && pideInfoCursoGeneral(consulta));
                  if (conMalla || respuestaFaq.length > 900) trasElArchivo = armarOpciones("¿Te ayudo con algo más del curso?",filas);
                  else respuestaFaq = mostrar(armarOpciones(respuestaFaq,filas));
                }
                if (respuestaFaq !== null) {
                  // Opciones para tocar (profesional o servicio): se envían como lista con el texto de cuerpo; si falla, va el texto.
                  let comoLista = false;
                  if (antesDeHoras && !derivarChat) await responder(antesDeHoras);
                  if (listaChat && deps.responderLista && !derivarChat) {
                    try { if (await habilitado(false)) { const cuerpo = conAmPm(respuestaFaq), r: any = await deps.responderLista(n,para,{ ...listaChat, cuerpo: conAmPm(cuerpoConBotones(respuestaFaq,listaChat)) }); comoLista = !!(r && r.estado === "aceptado"); if (comoLista) await guardar("saliente","lista",conAmPm(respaldo ?? cuerpo)); } } catch { /* se envía el texto */ }
                  }
                  if (!comoLista) await responder(respaldo ?? respuestaFaq);
                  if (recordarReserva && !derivarChat) await responder(recordarReserva);
                  if (deps.archivos && !derivarChat && entradaTexto) {
                    try {
                    // Quien pide información general del curso recibe también la malla en PDF, sin tener que pedirla.
                    const link = datosMenu?.negocio.linkReserva, lista = [...deps.archivos.pedidos(typeof text === "string" ? text : "", link)] as any[];
                    const deBoton = esBoton && /^c_/.test(idBoton); // «Qué debo llevar» o «Tengo una duda» no piden la malla otra vez
                    if (typeof text === "string" && respuestaFaq !== TEXTO_AL_CLIENTE && (respuestaFaq === textoResumenCurso() || (!deBoton && pideInfoCursoGeneral(text)) || /^(info|informacion|mas info|mas informacion)$/.test(normalizar(text).replace(/[^a-z ]/g," ").replace(/\s+/g," ").trim())) && !lista.some((x) => x?.clave === "malla-curso")) lista.push(...(deps.archivos.pedidos("malla", link) as any[]));
                    for (const a of lista) { await deps.archivos.enviar(n,para,a); await guardar("saliente","archivo",`[archivo enviado: ${String((a as any)?.nombre ?? "documento")}]`); } } catch { /* el texto ya salió; el archivo es un extra */ }
                  }
                  if (trasElArchivo) await responderOpciones(trasElArchivo);
                  if (deps.responderLista && !derivarChat && p.tipo !== "button" && esRespuestaManicure(respuestaFaq)) {
                    try { if (await habilitado(false)) await deps.responderLista(n,para,listaDeManicure(TITULO_MANICURE_SEGUIR)); } catch { /* la respuesta ya salió */ }
                  }
                  if (derivarChat) {
                    await contar("derivadas_persona");
                    if (await deps.repo.reclamarAviso(n.tenantId,p.remitenteHash,key,deps.ahora())) await deps.avisarAdministrador(n.tenantId);
                  }
                } else if (deps.conMenu && tipo === "desconocido" && entradaTexto && typeof text === "string" && !desdeMenu && !esConsultaLarga(text)) {
                  // Una pregunta de verdad (con "?" y 3 palabras o más) que nada supo responder: se la consulta al dueño. Si no se puede, el menú de siempre.
                  let consultada = false;
                  let humana = false;
                  if (deps.conversacionHumana) { try { humana = await deps.conversacionHumana(n,p.remitenteHash); } catch { humana = false; } }
                  if (deps.consultas && (humana || esConsultable(text))) { try { consultada = await deps.consultas.abrir(n,p.remitenteHash,para,text); } catch { consultada = false; } }
                  if (consultada) { await responder(TEXTO_AL_CLIENTE); await contar("derivadas_persona"); }
                  else if (humana) { await contar("derivadas_persona"); } // el dueño ya está atendiendo a mano: no se le tira el menú
                  else if (!/[a-záéíóúüñ0-9]/i.test(text)) { /* solo emojis o signos (un 😐, un 👍): no se responde con el menú */ }
                  else {
                  // No entendido o solo saluda: opciones en vez de derivar (no se avisa al administrador).
                  await responder(textoMenu(datosMenu, esSaludo(text) ? "saludo" : "no_entendi"));
                  await contar("respuestas_automaticas");
                  }
                  // Los números del menú no deben leerse como elección de una oferta anterior: se empieza de cero.
                  if (chat) { try { await chat.borrarEstado(n.tenantId,p.remitenteHash); } catch { /* sin memoria: nada que borrar */ } }
                } else if (deps.consultas && !entradaTexto && entry.memoria.leerMedio() && await (async () => {
                  // Imagen o documento (comprobante de abono, fotos de referencia): se le reenvía al dueño, que la revisa y responde.
                  try { return await deps.consultas!.abrir(n,p.remitenteHash,para,"imagen",entry.memoria.leerMedio()!); } catch { return false; }
                })()) {
                  await responder(TEXTO_IMAGEN_CLIENTE); await contar("derivadas_persona");
                } else if (deps.derivarAlTelefono && !entradaTexto && p.tipo !== "button" && p.tipo !== "interactive") {
                  // Foto, audio, documento...: no se leen. Se le dice qué hacer (o se ignora si es una reacción o un sticker).
                  const dn = datosMenu ?? (deps.datosDelNegocio ? await deps.datosDelNegocio(n.tenantId).catch(() => null) : null);
                  const t = textoNoTexto(p.tipo, dn);
                  if (t) { await responder(t); await contar("respuestas_automaticas"); }
                } else {
                  await contar("derivadas_persona");
                  // Consulta difícil: se le pregunta al dueño por WhatsApp y se le responde al cliente por aquí. Si no se puede, se deriva al teléfono como antes.
                  let consultada = false;
                  if (deps.consultas && entradaTexto && typeof text === "string" && esConsultable(text)) { try { consultada = await deps.consultas.abrir(n,p.remitenteHash,para,text); } catch { consultada = false; } }
                  if (consultada) await responder(TEXTO_AL_CLIENTE);
                  else await responder((deps.derivarAlTelefono && textoDerivacionTelefono(datosMenu,"Para esto te atiende una persona del equipo.")) || "Te contactará una persona.");
                  if (await deps.repo.reclamarAviso(n.tenantId,p.remitenteHash,key,deps.ahora())) await deps.avisarAdministrador(n.tenantId);
                }
              }
            }
            await deps.repo.terminar(n.tenantId,key,"procesado"); totals.procesados++;
          } catch (e) {
            if (e instanceof MigracionWebhookPendiente) totals.migracion_pendiente++;
            totals.fallidos++;
            if (key) { try { await deps.repo.terminar(n.tenantId,key,"fallido"); } catch {} }
          }
        }
      } catch (e) { if (e instanceof MigracionWebhookPendiente) totals.migracion_pendiente++; else totals.fallidos++; }
      return json(totals);
    },
  };
}

export function crearRepositorioWebhook(db: any, sal: string): RepositorioWebhook {
  const check = (r: any) => { if (r.error) { if (["42P01","42703","42883","PGRST202","PGRST204","PGRST205"].includes(r.error.code)) throw new MigracionWebhookPendiente(); throw new Error("Operación de webhook no disponible"); } return r; };
  return {
    async negocio(id) {
      const r=check(await db.from("agent_whatsapp_settings").select("*").eq("phone_number_id",id).maybeSingle()).data;
      // Token propio del negocio (migración 204) viene en la misma fila: "*" no falla si la columna aún no existe.
      const conToken=(f:any)=>f?.access_token_cifrado?{token:tokenDesdeCifrado(f.access_token_cifrado)}:{};
      if (r) return {tenantId:r.tenant_id,phoneNumberId:r.phone_number_id,enabled:r.enabled===true,...conToken(r)};
      // Segundo número del mismo negocio (migración 018): atiende igual y responde desde el número que recibió el mensaje.
      // Si la columna no existe todavía, simplemente no hay segundo número (no es una migración pendiente del webhook).
      const q=await db.from("agent_whatsapp_settings").select("*").eq("phone_number_id_2",id).maybeSingle();
      if (q.error) { if (["42703","PGRST204","PGRST205"].includes(q.error.code)) return null; throw new Error("Operación de webhook no disponible"); }
      return q.data ? {tenantId:q.data.tenant_id,phoneNumberId:q.data.phone_number_id_2,enabled:q.data.enabled===true,...conToken(q.data)} : null;
    },
    async admitir(e) { return check(await db.rpc("agent_claim_whatsapp_event",{p_event_key:e.key,p_tenant_id:e.tenantId,p_contact_hash:e.contactHash,p_message_hash:e.messageHash,p_received_at:new Date(e.ahora).toISOString()})).data; },
    async terminar(tenant,key,status) { check(await db.from("agent_whatsapp_events").update({status}).eq("tenant_id",tenant).eq("event_key",key).eq("status","procesando")); },
    async baja(tenant,hash) { return !!check(await db.from("agent_contact_optouts").select("id").eq("tenant_id",tenant).eq("contact_hash",hash).maybeSingle()).data; },
    async guardarBaja(tenant,hash) { check(await db.from("agent_contact_optouts").upsert({tenant_id:tenant,contact_hash:hash,source:"respuesta_cliente"},{onConflict:"tenant_id,contact_hash",ignoreDuplicates:true})); },
    async reclamarAviso(tenant,hash,key,ahora) { return check(await db.rpc("agent_claim_whatsapp_admin_notice",{p_tenant_id:tenant,p_contact_hash:hash,p_event_key:key,p_now:new Date(ahora).toISOString()})).data === true; },
    async referenciaAlternativa(tenant,hash,ahora) {
      if(!tenant||tenant==="ALL")return null;
      const todas=(build:()=>any)=>fetchAllRows(()=>({order:(col:string,opt:unknown)=>({range:async(f:number,t:number)=>check(await build().order(col,opt).range(f,t))})}));
      const records:Registro[]=await todas(()=>db.from("agent_reminder_deliveries")
        .select("id,tenant_id,appointment_id,channel,purpose,status,provider_accepted_at,provider_message_id,appointment:appointments!appointment_id!inner(id,tenant_id,client_id,start_time)")
        .eq("tenant_id",tenant).eq("channel","whatsapp").eq("purpose","recordatorio-cita-v1").eq("status","aceptado_proveedor")
        .eq("appointment.tenant_id",tenant).gte("provider_accepted_at",new Date(ahora-48*3600000).toISOString()).lte("provider_accepted_at",new Date(ahora).toISOString()));
      const candidates=recordatoriosCandidatos(tenant,ahora,records);
      const ids=Array.from(new Set(candidates.map(r=>r.appointment.client_id)));
      if(!ids.length)return null;
      const clients:Cliente[]=[];
      // Evita listas .in grandes y el límite silencioso de 1000; no descarga otros clientes.
      for(let from=0;from<ids.length;from+=100){
        const batch=ids.slice(from,from+100);
        const rows:Cliente[]=await todas(()=>db.from("clients").select("id,tenant_id,phone").eq("tenant_id",tenant).in("id",batch));
        // También falla cerrado si el adaptador devuelve una fila fuera del lote solicitado.
        if(rows.some(c=>c.tenant_id!==tenant||!batch.includes(c.id)))return null;
        clients.push(...rows);
      }
      const selected=seleccionarRecordatorioUnico(tenant,hash,ahora,clients,candidates,sal);
      if(!selected)return null;
      const canonical=normalizarTelefonoWhatsApp(clients.find(c=>c.id===selected.clienteId)?.phone);
      if(!canonical)return null;
      // Preserva el rechazo de teléfonos compartidos incluso con un cliente SIN recordatorio.
      // HEAD entrega solo un conteo: nunca descarga nombre/teléfono/id de esos otros clientes.
      // PostgREST match (~): https://docs.postgrest.org/en/v12/references/api/tables_views.html#operators
      // Consultado 2026-10-27: "match | ~". Rendimiento del plan SQL real: no verificado.
      const pattern=patronTelefonoCanonico(canonical);
      const quoted='"'+pattern.replace(/\\/g,"\\\\").replace(/"/g,'\\"')+'"';
      const duplicate=check(await db.from("clients").select("id",{count:"exact",head:true})
        .eq("tenant_id",tenant).neq("id",selected.clienteId).filter("phone","match",quoted));
      if(typeof duplicate.count!=="number"||!Number.isSafeInteger(duplicate.count)||duplicate.count<0)throw new Error("Conteo de identidad no disponible");
      return duplicate.count===0?selected:null;
    },
    async referencia(tenant,providerId,contactHash) {
      const record=check(await db.from("agent_reminder_deliveries").select("id,appointment_id").eq("tenant_id",tenant).eq("provider_message_id",providerId).eq("channel","whatsapp").in("purpose",["recordatorio-cita-v1","aviso-cancelacion-v1"]).eq("status","aceptado_proveedor").maybeSingle()).data;
      if (!record) return null;
      const appointment=check(await db.from("appointments").select("client_id,client:clients!client_id(id,phone,tenant_id)").eq("tenant_id",tenant).eq("id",record.appointment_id).maybeSingle()).data;
      const client=Array.isArray(appointment?.client)?appointment.client[0]:appointment?.client;
      const phone=normalizarTelefonoWhatsApp(client?.phone);
      if (!phone || client.id!==appointment.client_id || client.tenant_id!==tenant) return null;
      const hash=hashContactoWhatsApp(sal,tenant,phone);
      return hash===contactHash ? {registroId:record.id,clienteId:appointment.client_id} : null;
    },
  };
}

export function accionesDesdeBase(db: any) {
  const repo=crearRepositorioAccionesCita(db);
  return (tipo: "confirmar"|"cancelar",contexto: {tenantId:string;clienteId:string;referenciaRecordatorio:string}) =>
    (tipo==="confirmar"?confirmarCitaPropia:cancelarCitaPropia)(contexto,{repo,ahora:Date.now});
}
