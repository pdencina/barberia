import { botonesValidos } from "./menu-propio";
import { atiende } from "@/lib/profesional-unico";
import { fetchAllRows } from "../accounting";
import { tenantBookingUrl } from "../retention";
import type { DatosFaq } from "./faq-fija";
import { preguntaPropiaValida } from "./faq-extra";
export interface DatosNegocio extends DatosFaq {}
class EsquemaAusente extends Error {}
const revisar=(r:any)=>{
 if(r?.error){if(["42P01","42703","PGRST204","PGRST205"].includes(r.error.code))throw new EsquemaAusente();throw new Error("Lectura comercial no disponible");}
 return r;
};
// Compatibilidad sin SELECT *: solo columnas comerciales autorizadas, incluso si falta una.
async function lecturaCompatible(consultar:(columns:string)=>Promise<any>,columns:string,obligatorias:string[]){
 const base=await consultar(obligatorias.join(","));
 if(base===null)return null;
 const esLista=Array.isArray(base),filas:any[]=esLista?base:[base];
 for(const campo of columns.split(",").filter(c=>!obligatorias.includes(c))){
  let valor:any;
  try{valor=await consultar([...obligatorias,campo].join(","));}catch(e){if(e instanceof EsquemaAusente)continue;throw e;}
  const rows:any[]=Array.isArray(valor)?valor:valor?[valor]:[];
  // Un cambio de identidad o conjunto concurrente nunca mezcla proyecciones parciales.
  if(rows.length!==filas.length||rows.some((row,i)=>obligatorias.some(key=>row[key]!==filas[i][key])))throw new Error("Lectura comercial cambió");
  rows.forEach((row,i)=>{if(campo in row)filas[i][campo]=row[campo];});
 }
 return esLista?filas:filas[0]??null;
}
const texto=(v:unknown)=>typeof v==="string"&&v.trim()?v.trim():null;
const numero=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0?v:null;
const hora=(v:unknown)=>typeof v==="string"&&/^([01]\d|2[0-3]):[0-5]\d(?::00(?:\.0+)?)?$/.test(v)?v.slice(0,5):null;

// HECHO: tenants.id es la identidad padre (no tiene tenant_id):
// src/app/api/public/tenant-booking/route.ts:13-18. Todas las tablas hijas filtran tenant_id.
// Direcciones y horarios separados por sucursal; nunca se elige una por defecto.
export function crearRepositorioDatosNegocio(db:any,dependencias:{enlace?:typeof tenantBookingUrl}={}){
 const enlace=dependencias.enlace??tenantBookingUrl;
 async function negocio(tenant:string){
  const consultar=async(columns:string)=>revisar(await db.from("tenants").select(columns).eq("id",tenant).eq("active",true).maybeSingle()).data;
  const leer=(columns:string)=>columns==="*"?lecturaCompatible(consultar,"id,name,address,phone,slug,active,status",["id","active"]):consultar(columns);
  try{return await leer("id,name,address,phone,slug,active,status");}
  catch(e){if(!(e instanceof EsquemaAusente))throw e;try{return await leer("*");}catch(next){if(next instanceof EsquemaAusente)return null;throw next;}}
 }
 async function filas(table:"business_hours"|"services"|"branches"|"profiles",tenant:string,columns:string):Promise<any[]>{
  const consultar=(selection:string)=>fetchAllRows(()=>{
   let q=db.from(table).select(selection).eq("tenant_id",tenant);
   if(table==="services"||table==="branches"||table==="profiles")q=q.eq("active",true);
   return {order:(col:string,opt:unknown)=>({range:async(from:number,to:number)=>revisar(await q.order(col,opt).range(from,to))})};
  });
  const leer=(selection:string)=>selection==="*"?lecturaCompatible(consultar,columns,table==="business_hours"?["id","tenant_id"]:["id","tenant_id","active"]):consultar(selection);
  // Nunca retirar filtros tenant/active ni descargar columnas no comerciales al reintentar.
  try{return await leer(columns);}
  catch(e){if(!(e instanceof EsquemaAusente))throw e;try{return await leer("*");}catch(next){if(next instanceof EsquemaAusente){if(table==="branches")throw next;return [];}throw next;}}
 }
 return {
  async negocioInactivo(tenantId:string):Promise<boolean>{
   try{const t=await negocio(tenantId);return !t||t.id!==tenantId||t.active!==true||t.status==="suspended";}catch{return false;}
  },
  async datosDelNegocio(tenantId:string):Promise<DatosNegocio|null>{
   if(typeof tenantId!=="string"||!tenantId.trim()||tenantId!==tenantId.trim()||tenantId==="ALL")return null;
   try{
    const t=await negocio(tenantId);
    if(!t||t.id!==tenantId||t.active!==true||t.status==="suspended")return null;
    // HECHO: business_hours campos en src/app/api/public/business-info/route.ts:50-55;
    // services activos/precio/duración en src/app/api/public/services/route.ts:24-32.
    const hours=await filas("business_hours",tenantId,"id,tenant_id,branch_id,day_of_week,open_time,close_time,is_closed");
    const services=await filas("services",tenantId,"id,tenant_id,name,price,duration,active,internal_only");
    if(hours.some(r=>r.tenant_id!==tenantId)||services.some(r=>r.tenant_id!==tenantId))return null;
    let branches:any[]|null=null;
    // Fuente: src/app/api/branches/route.ts:15-21, 31-32, 47-56 (nombre/dirección, tenant, activo).
    try{branches=await filas("branches",tenantId,"id,tenant_id,name,address,active");}catch(e){if(!(e instanceof EsquemaAusente))throw e;}
    if(branches?.some(b=>b.tenant_id!==tenantId||!texto(b.id)))return null;
    const adaptarHorario=(branchId:string|null):DatosNegocio["horario"]=>{
     const horario:DatosNegocio["horario"]=[],dias=new Set<number>();
     for(const h of hours){
      if((h.branch_id??null)!==branchId)continue;
      if(!Number.isInteger(h.day_of_week)||h.day_of_week<0||h.day_of_week>6||typeof h.is_closed!=="boolean")return [];
      if(dias.has(h.day_of_week))return [];dias.add(h.day_of_week);
      horario.push({dia:h.day_of_week,cerrado:h.is_closed,abre:h.is_closed?null:hora(h.open_time),cierra:h.is_closed?null:hora(h.close_time)});
     }
     return horario.sort((a,b)=>a.dia-b.dia);
    };
    const sucursales=branches===null?null:branches.filter(b=>b.active===true).map(b=>({id:b.id,nombre:texto(b.name),direccion:texto(b.address),horario:adaptarHorario(b.id)}));
    // Sin semana por branch_id no se extrapolan open_time/close_time a días desconocidos.
    const horario=adaptarHorario(null);
    const active=services.filter(s=>s.active===true);
    // Sin nombre no se puede demostrar coincidencia única: no publicar catálogo parcial de precios.
    const catalogo:DatosNegocio["servicios"]=active.some(s=>!texto(s.name))?[]:active.map(s=>({id:texto(s.id)??undefined,nombre:texto(s.name)!,precio:numero(s.price),duracionMin:Number.isInteger(s.duration)?numero(s.duration):null,...(s.internal_only===true?{interno:true}:{})}));
    let linkReserva:string|null=null;
    const slug=texto(t.slug);
    if(slug&&!/[\s/\\?#\u0000-\u001f\u007f]/.test(slug)){
     // tenant-booking RESUELVE slug, no crea URL. Reutiliza fuente real src/lib/retention.ts:214-220.
     // No aceptar su fallback genérico /booking ni otro negocio ante error/cambio concurrente (el link limpio es /<negocio>).
     const candidate=await enlace(db,tenantId),url=new URL(candidate);
     if(!["https:","http:"].includes(url.protocol)||url.username||url.password||url.search||url.hash||!decodeURIComponent(url.pathname).endsWith(`/${slug}`))return null; // link limpio /<negocio> (el antiguo /b/<negocio> también termina así)
     linkReserva=candidate;
    }
    // Profesionales reservables y su link personal: re-booking.cl/<negocio>/<booking_slug> (src/app/[slug]/[barber]/page.tsx).
    // Fuente de quién es reservable: src/app/api/public/barbers/route.ts (barber, o admin que atiende clientes; activo).
    // Si algo falla aquí no se pierde el resto de los datos: solo no se ofrecen links por profesional.
    let profesionales:DatosNegocio["profesionales"]=null;
    try{
     if(linkReserva&&slug){
      const origen=new URL(linkReserva).origin;
      const perfiles=await filas("profiles",tenantId,"id,tenant_id,name,booking_slug,active,role,also_attends_clients,slot_duration");
      if(!perfiles.some(r=>r.tenant_id!==tenantId)){
       const lista:{id:string;nombre:string;link:string;duracionMin:number|null;serviciosIds?:string[]|null;citas?:number}[]=[];
       for(const r of perfiles){
        const reservable=r.active===true&&(r.role==="barber"||((r.role==="admin"||r.role==="super_admin")&&r.also_attends_clients===true));
        const nombre=texto(r.name),corto=texto(r.booking_slug);
        if(!reservable||!nombre||!corto||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(corto))continue;
        const id=texto(r.id);if(!id)continue;
        // Tiempo base del profesional (slot_duration) para calcular los huecos de la consulta de disponibilidad.
        lista.push({id,nombre,link:`${origen}/${slug}/${corto}-whatsapp`,duracionMin:Number.isInteger(r.slot_duration)&&r.slot_duration>=5&&r.slot_duration<=240?r.slot_duration:null});
       }
       // Servicios que hace cada profesional (sin ninguno marcado = hace todos). Si la tabla falta, se asume que todos hacen todo.
       try{
        const as=await db.from("barber_service_assignments").select("barber_id,service_id").in("barber_id",lista.map(x=>x.id));
        if(!as.error&&Array.isArray(as.data)&&perfiles.filter(atiende).length!==1){ // independiente: hace todo
         const m=new Map<string,string[]>();
         for(const x of as.data as any[])if(x&&typeof x.barber_id==="string"&&typeof x.service_id==="string"){const a=m.get(x.barber_id)??[];a.push(x.service_id);m.set(x.barber_id,a);}
         for(const x of lista)x.serviciosIds=m.get(x.id)??null;
        }
       }catch{/* sin asignaciones: todos hacen todo */}
       // Cuántas citas tiene cada uno (7 días atrás a 7 adelante): el agente ofrece primero a quien va más vacío. Si falla, se ofrece como siempre.
       try{
        if(lista.length>1){
         const dia=(n:number)=>new Date(Date.now()+n*86400000).toISOString().slice(0,10),cuenta=new Map<string,number>();
         for(let i=0;i<5;i++){
          const r=await db.from("appointments").select("barber_id,status").eq("tenant_id",tenantId).gte("start_time",`${dia(-7)}T00:00:00`).lt("start_time",`${dia(8)}T00:00:00`).order("id",{ascending:true}).range(i*1000,i*1000+999);
          if(r.error||!Array.isArray(r.data)){cuenta.clear();break;}
          for(const x of r.data as any[])if(x&&typeof x.barber_id==="string"&&!/cancel|no_?show/i.test(String(x.status)))cuenta.set(x.barber_id,(cuenta.get(x.barber_id)??0)+1);
          if(r.data.length<1000)break;
         }
         if(cuenta.size)for(const x of lista)x.citas=cuenta.get(x.id)??0;
        }
       }catch{/* sin conteo */}
       profesionales=lista;
      }
     }
    }catch{profesionales=null;}
    // Preguntas y respuestas escritas por el administrador (migración 011). Si falta la tabla o falla, se sigue sin ellas.
    let personalizadas:DatosNegocio["personalizadas"]=null;
    try{
     const r=await db.from("agent_faq_custom").select("id,claves,respuesta").eq("tenant_id",tenantId).eq("activo",true).order("orden",{ascending:true}).limit(200);
     if(!r.error&&Array.isArray(r.data))personalizadas=r.data.filter(preguntaPropiaValida);
    }catch{personalizadas=null;}
    // Botones propios del menú (migración 203). Sin la columna se sigue con el menú de siempre.
    let botones:DatosNegocio["botones"]=null;
    try{
     const r=await db.from("agent_whatsapp_settings").select("botones_menu").eq("tenant_id",tenantId).maybeSingle();
     if(!r.error&&r.data){const v=botonesValidos(r.data.botones_menu);botones=v.length?v:null;}
    }catch{botones=null;}
    return {botones,negocio:{nombre:texto(t.name),direccion:texto(t.address),telefono:texto(t.phone),linkReserva:linkReserva?`${linkReserva.replace(/\/+$/,"")}/whatsapp`:null},horario,servicios:catalogo,sucursales,profesionales,personalizadas};
   }catch{return null;} // Error operativo no se disfraza de dato conocido ni se serializa en logs.
  },
 };
}
