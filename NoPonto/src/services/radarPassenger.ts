import type {TerminalRadarVehicle} from './terminalTracking';
export const RADAR_PHYSICAL_MAX_MS=300000;
export type PassengerArrival={id?:string;eventId?:string;linhaId?:string;codigo?:string;codigoLinha?:string;paradaId?:string;
 ordem?:string|null;codigoVeiculo?:string|null;vehicleId?:string|null;eventType?:string;destino?:string|null;horarioPrevistoLocal?:string|null;etaSeg?:number|null;secondsUntilEvent?:number|null;estimatedAt?:string|null;scheduledAt?:string|null;distanciaMetros?:number|null;distanciaRestanteMetros?:number|null};
export type PassengerRow<T>={kind:'physical';vehicle:TerminalRadarVehicle;arrival?:T;relatedArrivals?:T[]}|{kind:'arrival';arrival:T};
const identity=(line:string|undefined,order:string)=>line+':'+order.trim().toUpperCase();
const distance=(d:number|null|undefined)=>d!=null&&Number.isFinite(d)&&d>=0?d:undefined;
const band=(d:number|undefined)=>d==null?Infinity:Math.floor(d/100);
const forecastSeconds=(a:PassengerArrival,now:number)=>{const dated=a.estimatedAt??a.scheduledAt;return dated?(Date.parse(dated)-now)/1000:a.etaSeg??a.secondsUntilEvent??Infinity;};
/** Passenger priority only. No geometry, invented distance or departure ETA. */
export function passengerRadar<T extends PassengerArrival>(physical:readonly TerminalRadarVehicle[],arrivals:readonly T[],stopId:string|undefined,now:number,limit=Infinity):PassengerRow<T>[]{
 const live=new Map<string,Extract<PassengerRow<T>,{kind:'physical'}>>();
 const physicalByVehicle=new Map<string,{vehicle:TerminalRadarVehicle;aliases:Set<string>}>();
 for(const v of physical)if(now>=v.physicalAt&&now-v.physicalAt<=RADAR_PHYSICAL_MAX_MS&&now<=v.validUntil){
  // A chave do veiculo identifica a presenca fisica. Codigo e linhaId sao
  // apenas aliases para casar a chegada; listar os valores do mapa de
  // aliases repetia o mesmo card quando os dois eram diferentes.
  const vehicleKey=(v.key||identity(v.lineId||v.code,v.order)).trim().toUpperCase();
  const current=physicalByVehicle.get(vehicleKey);
  const aliases=current?.aliases??new Set<string>();
  aliases.add(identity(v.code||v.lineId,v.order));
  if(v.lineId)aliases.add(identity(v.lineId,v.order));
  const replace=!current||v.physicalAt>current.vehicle.physicalAt
   ||v.physicalAt===current.vehicle.physicalAt&&v.operationalConfirmed&&!current.vehicle.operationalConfirmed
   ||v.physicalAt===current.vehicle.physicalAt&&v.operationalConfirmed===current.vehicle.operationalConfirmed&&v.validUntil>current.vehicle.validUntil;
  physicalByVehicle.set(vehicleKey,{vehicle:replace?v:current.vehicle,aliases});
 }
 for(const {vehicle,aliases} of physicalByVehicle.values()){
  const row:Extract<PassengerRow<T>,{kind:'physical'}>={kind:'physical',vehicle};
  for(const alias of aliases)live.set(alias,row);
 }
 const operational:PassengerRow<T>[]=[],eventIds=new Set<string>(),semIdentidade=new Set<string>();
 for(const [index,a] of arrivals.entries()){
  const eventId=a.eventId??a.id??'unidentified:'+index;if(eventIds.has(eventId))continue;eventIds.add(eventId);
  const order=a.ordem??a.codigoVeiculo??a.vehicleId;
  const codigo=(a.codigo??a.codigoLinha??a.linhaId??'').trim().toUpperCase();
  const key=order?identity(codigo,order):undefined,prior=key?(live.get(key)??(a.linhaId?live.get(identity(a.linhaId,order!)):undefined)):undefined;
  // Dois eventos indistinguiveis na tela (mesma linha pelo codigo, tipo,
  // destino e previsao; mesmo veiculo ou mesma banda de distancia) sao
  // card duplicado, venham de padroes diferentes ou nao. Veiculos
  // distintos e passagens distintas do mesmo veiculo continuam.
  {const segundos=forecastSeconds(a,now);
   const destino=(a.destino??'').split('::')[0].trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR');
   const chave=[codigo,a.eventType??'',destino,
    a.horarioPrevistoLocal??(Number.isFinite(segundos)?Math.round(segundos/60):'sem-previsao'),
    order?'v:'+String(order).trim().toUpperCase():'d:'+band(distance(a.distanciaRestanteMetros??a.distanciaMetros))].join('|');
   if(semIdentidade.has(chave))continue;semIdentidade.add(chave);}
  if(prior){const seconds=forecastSeconds(a,now),valid=Number.isFinite(seconds)&&seconds>=0;
   if(prior.vehicle.state==='No terminal'||!valid){if(valid){prior.arrival??=a;prior.relatedArrivals=[...prior.relatedArrivals??[],a];}continue;}
   for(const [k,v] of live)if(v===prior)live.delete(k);
  }
  operational.push({kind:'arrival',arrival:a});
 }
 const rows:PassengerRow<T>[]=[...new Set(live.values()),...operational];
 const waiting=rows.flatMap(r=>r.kind==='physical'&&r.vehicle.state==='No terminal'?[r.vehicle]:[]);
 const references=waiting.flatMap(v=>{const d=v.terminalId===stopId?0:distance(v.originToStopMetres);return d==null?[]:[d];});
 const reference=references.length?Math.min(...references):undefined;
 const movingRank=(d:number|undefined)=>d==null?3:!waiting.length?0:reference!=null&&band(d)<band(reference)?0:2;
 const score=(r:PassengerRow<T>):[number,number,number,string,string]=>{
  if(r.kind==='arrival'){const a=r.arrival,d=a.paradaId&&a.paradaId!==stopId?undefined:distance(a.distanciaRestanteMetros??a.distanciaMetros),seconds=forecastSeconds(a,now);
   return [movingRank(d),band(d),d==null&&Number.isFinite(seconds)&&seconds>=0?Math.ceil(seconds/60):Infinity,a.codigoLinha??a.codigo??'',a.eventId??a.id??''];}
  const v=r.vehicle,stationary=v.state==='No terminal',d=distance(v.distanceToStopMetres),progressing=v.state==='A caminho'||v.state==='Saindo do terminal';
  const dwell=v.dwellSince!=null&&v.dwellSince<=v.physicalAt?-(v.physicalAt-v.dwellSince):0;
  return [stationary?(v.terminalId===stopId?-1:1):progressing?movingRank(d):4,stationary?Infinity:band(d),stationary?dwell:Infinity,v.code,v.key];
 };
 const ordered=rows.map(row=>({row,score:score(row)})).sort((a,b)=>{const x=a.score,y=b.score;return x[0]-y[0]||(x[1]===y[1]?0:x[1]-y[1])||(x[2]===y[2]?0:x[2]-y[2])||x[3].localeCompare(y[3],undefined,{numeric:true})||x[4].localeCompare(y[4]);}).map(r=>r.row);
 // Mantém as posições/categorias físicas; as vagas operacionais seguem ETA,
 // nunca a distância antes do tempo. O resumo é um prefixo da lista completa.
 const timed=(a:T)=>{const s=forecastSeconds(a,now);return Number.isFinite(s)&&s>=0?s:Infinity;};
 const arrivalsOrdered=ordered.flatMap(r=>r.kind==='arrival'?[r]:[]).sort((a,b)=>{
  const x=timed(a.arrival),y=timed(b.arrival);
  const da=distance(a.arrival.distanciaRestanteMetros??a.arrival.distanciaMetros)??Infinity,db=distance(b.arrival.distanciaRestanteMetros??b.arrival.distanciaMetros)??Infinity;
  return (x===y?0:x-y)||(da===db?0:da-db)||(a.arrival.eventId??a.arrival.id??'').localeCompare(b.arrival.eventId??b.arrival.id??'');
 });
 let index=0;
 return ordered.map(r=>r.kind==='arrival'?arrivalsOrdered[index++]:r).slice(0,limit);
}
export function physicalPassengerLabel(v:TerminalRadarVehicle){
 if(v.state==='No terminal'){const minutes=v.dwellSince!=null?Math.floor((v.physicalAt-v.dwellSince)/60000):0;return minutes>=1?'No terminal há '+minutes+' min':'Em espera';}
 return v.state==='Saindo do terminal'?'Saindo do terminal':v.state==='A caminho'?'A caminho':'Localização incerta';
}
