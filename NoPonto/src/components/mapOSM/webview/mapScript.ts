import { USER_LOCATION_FILTER_JS } from './userLocation';
import { TUTORIAL_MAP_BRIDGE } from './tutorialBridge';
// Responsabilidade: script que roda dentro da WebView e controla MapLibre,
// markers, animações e integração com React Native via postMessage.
// usadas pelo host React Native e por fluxos realtime/dead reckoning.
import { physicalLocationLabels } from '../../../services/physicalPresenceContract';
import { familiasIndicadores } from '../../../constants/indicadores';
import { codigoRenderizadorIndicadores } from '../../../constants/indicadoresSvg.generated';
import { DEAD_RECKONING_MS, ROAD_PROJECTION_HORIZON_MS, ROAD_PRESENCE_ENABLED } from '../../../services/roadPresence';

import { GPS_POLICY, GPS_FRESHNESS_LEVELS, GPS_FRESHNESS_HELP } from '../../../services/gpsPresentationPolicy';

export function buildMapWebViewScript(params: {
  latInicial: number;
  lngInicial: number;
  escuroInicial?: boolean;
  posicaoCreditoMapa?: "acima-navbar" | "acima-navbar-direita" | "separacao-infos";
  urlEstiloClaro?: string;
  urlEstiloClaroMinimalista?: string;
  urlEstiloEscuro?: string;
}) {
  const { latInicial, lngInicial } = params;
  const escuroInicial = params.escuroInicial === true;
  const creditoAcimaNavbar =
    params.posicaoCreditoMapa === "acima-navbar" ||
    params.posicaoCreditoMapa === "acima-navbar-direita";
  const creditoLadoDireito = params.posicaoCreditoMapa === "acima-navbar-direita";
  const urlEstiloClaro =
    params.urlEstiloClaro ??
    "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json";
  const urlEstiloClaroMinimalista =
    params.urlEstiloClaroMinimalista ??
    "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json";
  const urlEstiloEscuro =
    params.urlEstiloEscuro ??
    "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";
  return `
var map,userMarker;
var linesSourceId='lines-source',linesSolidLayerId='lines-solid',linesDashLayerId='lines-dash';
var trafficSourceId='traffic-source',trafficLayerId='traffic-layer';
var poiLineSourceId='poi-line-source',poiLineLayerId='poi-line-layer';
var stopMarkersByKey={},stopCache=[],stopCacheKey='',poiMarker=null,poiDistanceMarker=null;
// Tema escuro usa o estilo Dark Matter real do CARTO (setStyle), sem filtro
// CSS em tela cheia. O claro mantem o Voyager.
var urlEstiloClaro='${urlEstiloClaro}',urlEstiloClaroMinimalista='${urlEstiloClaroMinimalista}',urlEstiloEscuro='${urlEstiloEscuro}';
// Personalizacao do mapa: estilo minimalista so muda o claro (no escuro o
// CARTO so tem Dark Matter); rotulos e pontos de interesse valem nos dois.
var estiloMapa='padrao',rotulosMapa=true,pontosInteresseMapa=true;
var isDark=${escuroInicial ? "true" : "false"};
// Posicao do credito na parte inferior: acima da NavBar na tela principal,
// junto a borda inferior (separacao com o painel) em Linhas.
var creditoAcimaNavbar=${creditoAcimaNavbar ? "true" : "false"};
var creditoLadoDireito=${creditoLadoDireito ? "true" : "false"};
var controleCredito=null;
var baseStyleAtual=isDark?urlEstiloEscuro:urlEstiloClaro;
// Ultimos dados das camadas proprias: setStyle apaga sources/layers do app,
// entao guardamos para restaurar no style.load. Markers sao DOM e sobrevivem.
var lastLineFeatures=[],lastPoiLine=null,trafficVisivel=false,lastAccuracy=null;
var mapaAtivo=true,timeAgoInterval=null;
var vehicleMarkers={},vehicleHeadings={},vehiclePopups={},animFrames={},drState={},vehicleIndexByOrder={};
var gpsPolicy=${JSON.stringify(GPS_POLICY)};
var gpsFreshnessLevels=${JSON.stringify(GPS_FRESHNESS_LEVELS)};
var gpsFreshnessHelp=${JSON.stringify(GPS_FRESHNESS_HELP)};
function gpsFreshness(at,now,uncertain){
  var age=now-at;
  if(!Number.isFinite(at)||!Number.isFinite(age)||age<0)return {label:'Atualiza\u00e7\u00e3o indispon\u00edvel',color:'#737373',bars:0,icon:'wifi-off',uncertain:true};
  var level=gpsFreshnessLevels.find(function(l){return age<=l.until})||gpsFreshnessLevels[gpsFreshnessLevels.length-1];
  return {label:level.label,color:level.color,bars:level.bars,icon:level.icon,uncertain:!!uncertain};
}
function gpsSignalHtml(icon){
  var level=gpsFreshnessLevels.find(function(l){return l.icon===icon}),bars=level?level.bars:0;
  return '<svg viewBox="0 0 24 24" aria-hidden="true" data-bars="'+bars+'">'+[0,1,2,3,4].map(function(i){return '<rect x="'+(2+i*4)+'" y="'+(18-i*3)+'" width="2" height="'+(4+i*3)+'" rx="1" class="'+(i<bars?'gps-bars-on':'gps-bars-off')+'" fill="currentColor"/>'}).join('')+'</svg>';
}
function gpsFreshnessPanel(q,at,uncertain){return '<strong>Atualiza\u00e7\u00e3o da localiza\u00e7\u00e3o</strong><div class="gps-freshness-reading"><span class="gps-freshness-signal" style="color:'+q.color+'">'+gpsSignalHtml(q.icon)+'</span><span><b>GPS h\u00e1 '+Math.max(0,Math.floor((Date.now()-at)/1000))+' segundos</b><br>'+escapeHtml(q.label)+'</span></div><p>As barras mostram h\u00e1 quanto tempo a localiza\u00e7\u00e3o foi atualizada. Menos barras significam uma informa\u00e7\u00e3o mais antiga.</p><p class="gps-freshness-note">N\u00e3o indica sinal de internet nem garante a posi\u00e7\u00e3o exata.</p>'+(uncertain?'<p class="gps-freshness-note">Localiza\u00e7\u00e3o operacional incerta.</p>':'');}

function gpsMarkerOpacity(at){return Date.now()-at>180000?'0.55':'1';}
function roadMarkerOpacity(key,at){var dr=drState[key];return gpsMarkerOpacity(Math.max(Number(at)||0,dr&&dr.gpsTimestamp||0,dr&&dr.alternative?Date.parse(dr.alternative.physicalAt)||0:0));}
var physicalMarkers={},lastPhysicalPresence=[],unified838Active=false,unifiedCodes=[];
var physicalLocationLabels=${JSON.stringify(physicalLocationLabels)};
var operationalPhysicalWatermarks={};
function rememberOperationalPhysicalGps(modal,order,timestamp){
  if(!Number.isFinite(timestamp))return;
  var key=String(modal||'onibus').toLowerCase()+':'+String(order).trim().toUpperCase();
  operationalPhysicalWatermarks[key]=Math.max(timestamp,operationalPhysicalWatermarks[key]||0);
}
function pruneOperationalPhysicalWatermarks(){
  var keys=Object.keys(operationalPhysicalWatermarks);
  keys.forEach(function(k){if(Date.now()-operationalPhysicalWatermarks[k]>=600000)delete operationalPhysicalWatermarks[k]});
  if(keys.length>5000)keys.sort(function(a,b){return operationalPhysicalWatermarks[a]-operationalPhysicalWatermarks[b]}).slice(0,keys.length-5000).forEach(function(k){delete operationalPhysicalWatermarks[k]});
}
function physicalLineColor(v){
  var valid=v.lineId&&(v.lineState==='Informed'||v.lineState==='Inherited');
  var lines=lastMapData&&lastMapData.linhas||[];
  var line=valid&&lines.find(function(l){return l.linhaId===v.lineId&&l.modal===v.modal});
  return line&&line.cor||((lastMapData&&lastMapData.darkMode)?'#4FC3F7':'#2196F3');
}
var autoFollow=true,internalMove=false,gestoUsuario=false,gestoInicio=null;

var mapReady=false;
var drInterval=null;
var userLastUpdate=0;
var filterUserLocation=${USER_LOCATION_FILTER_JS};
var userAnimationFrame=null;
var userRender=null,userTarget=null,userTargetAt=0,userLastFrame=0,userHeading=null;
var railRuns={},railMarkers={},railHeadings={},railAnimation=null,railLastFrame=0,railLastUiTick=0,railSourceHasFeatures=false;
var activeRailPopup=null,activeRailPopupIdentity=null,activeRailPopupSignature=null;
var lastMapData=null;
var realtimePositionsByLine={},railGeometriesByPattern={},railPreparedByPattern={};
${TUTORIAL_MAP_BRIDGE}
var realtimeMetric={updates:0,snapshot:0,created:0,updated:0,removed:0};
${codigoRenderizadorIndicadores}
var renderIndicator=criarRenderizadorIndicadores(${JSON.stringify(familiasIndicadores).replace(/</g, '\\u003c')});
var showVehicleDirections=true;
window.updateVehicleDirections=function(show){
  showVehicleDirections=show!==false;
  document.body.classList.toggle('hide-vehicle-directions',!showVehicleDirections);
};
var indicatorStyles={onibus:'padrao',brt:'padrao',trem:'padrao'};
function applyVehiclePresentation(el,color,modal){
  modal=String(modal||'onibus').toLowerCase();
  if(modal!=='onibus'&&modal!=='brt'&&modal!=='trem')return;
  var style=indicatorStyles[modal],signature=style+':'+modal+':'+color;
  if(el.getAttribute('data-indicator-signature')===signature)return;
  el.setAttribute('data-indicator-modal',modal);
  el.setAttribute('data-indicator-color',color);
  var visual=renderIndicator(style,modal,color);
  var inner=el.querySelector('.bus-inner');
  if(!inner){inner=document.createElement('div');inner.className='bus-inner';el.appendChild(inner)}
  var image=inner.querySelector('.vehicle-art');
  if(!image){image=document.createElement('img');image.className='vehicle-art';image.alt='';image.draggable=false;inner.appendChild(image)}
  var direction=inner.querySelector('.vehicle-direction');
  if(!direction){direction=document.createElement('div');direction.className='vehicle-direction';direction.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 13" aria-hidden="true"><path d="M7 1 L13 12 L1 12 Z" fill="currentColor" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>';inner.appendChild(direction)}
  // Compensate artwork orientation before placing the triangle 7px ahead.
  var angle=visual.orientacao*Math.PI/180;
  var front=Math.abs(Math.sin(angle))*visual.largura/2+Math.max(Math.cos(angle)*visual.ancoraY,-Math.cos(angle)*(visual.altura-visual.ancoraY));
  direction.style.top=(20-front-14)+'px';
  direction.style.setProperty('--direction-color',color);
  image.src=visual.uri;
  image.style.width=visual.largura+'px';image.style.height=visual.altura+'px';
  image.style.left=(20-visual.largura/2)+'px';image.style.top=(20-visual.ancoraY)+'px';
  image.style.transformOrigin='50% '+(visual.ancoraY/visual.altura*100)+'%';
  image.style.transform='rotate('+(-visual.orientacao)+'deg)';
  el.setAttribute('data-indicator-signature',signature);
}
window.updateIndicatorStyles=function(styles){
  indicatorStyles=styles;
  Object.keys(vehicleMarkers).forEach(function(key){var el=vehicleMarkers[key].getElement();applyVehiclePresentation(el,el.getAttribute('data-indicator-color'),el.getAttribute('data-indicator-modal'))});
  Object.keys(physicalMarkers).forEach(function(key){var el=physicalMarkers[key].getElement();applyVehiclePresentation(el,el.getAttribute('data-indicator-color'),el.getAttribute('data-indicator-modal'))});
  Object.keys(railMarkers).forEach(function(key){var el=railMarkers[key].getElement();applyVehiclePresentation(el,el.getAttribute('data-indicator-color'),'trem')});
};

var railBranchColors={
  'santa cruz':'#64a70b','deodoro':'#ba0c2f','japeri':'#92c1e9',
  'saracuruna':'#de7c00','belford roxo':'#5c068c','paracambi':'#00a3e0',
  'guapimirim':'#f1b500','vila inhomirim':'#c4b000'
};
function railVisual(run){
  var name=(run.lineName||'').toLowerCase(),color='#59636e';
  Object.keys(railBranchColors).some(function(key){if(name.indexOf(key)>=0){color=railBranchColors[key];return true}return false});
  // A cor personalizada da linha tem precedencia sobre a identidade do ramal.
  if(lastMapData&&Array.isArray(lastMapData.linhas)){
    var configured=lastMapData.linhas.find(function(line){return line.modal==='trem'&&((line.linhaId&&line.linhaId===run.linhaId)||(line.nome&&line.nome===run.lineName))});
    if(configured&&configured.cor)color=configured.cor;
  }
  var status=run.operationalStatus||'Estimated';
  return{color:color,status:status,opacity:status==='Scheduled'?.72:status==='Estimated'?.88:1};
}
function applyRailMarkerVisual(el,run){
  var visual=railVisual(run);
  var signature=visual.status+'|'+visual.color+'|'+visual.opacity;
  if(el.getAttribute&&el.getAttribute('data-rail-visual')===signature)return;
  if(el.setAttribute)el.setAttribute('data-rail-visual',signature);
  el.classList.remove('rail-status-live','rail-status-estimated','rail-status-scheduled');
  el.classList.add('rail-status-'+visual.status.toLowerCase());
  el.style.opacity=visual.opacity;
  applyVehiclePresentation(el,visual.color,'trem');
}
function railMarkerElement(run,identity){
  // Mantem o elemento externo e os eventos durante trocas de apresentacao.
  var visual=railVisual(run),el=busIcon(visual.color,null,'trem');
  el.setAttribute('data-rail-id',identity);
  applyRailMarkerVisual(el,run);
  el.addEventListener('click',function(event){
    event.preventDefault();event.stopPropagation();
    var current=railRuns[identity];
    if(current){var d=railDistanceNow(current,Date.now()),c=railCoordinateAtDistance(current._geometry,d);if(c){openRailPopup(current,c);tutorialVehicleClicked('rail:'+identity)}}
  });
  return el;
}

function railHaversine(a,b){
  var r=6371008.8,toRad=Math.PI/180;
  var lat1=a[1]*toRad,lat2=b[1]*toRad,dLat=lat2-lat1,dLng=(b[0]-a[0])*toRad;
  var h=Math.sin(dLat/2)*Math.sin(dLat/2)+Math.cos(lat1)*Math.cos(lat2)*Math.sin(dLng/2)*Math.sin(dLng/2);
  return 2*r*Math.asin(Math.min(1,Math.sqrt(h)));
}

function prepareRailGeometry(coords){
  var cumulative=[0],segments=[],total=0;
  for(var i=1;i<coords.length;i++){var d=railHaversine(coords[i-1],coords[i]);segments.push(d);total+=d;cumulative.push(total)}
  return{coords:coords,segments:segments,cumulative:cumulative,total:total};
}

function railCoordinateAtDistance(g,distance){
  if(!g||!g.coords.length)return null;
  if(distance<=0)return g.coords[0];
  if(distance>=g.total)return g.coords[g.coords.length-1];
  var low=0,high=g.segments.length-1;
  while(low<high){var mid=Math.floor((low+high)/2);if(g.cumulative[mid+1]<distance)low=mid+1;else high=mid}
  var length=g.segments[low],ratio=length>0?(distance-g.cumulative[low])/length:0,a=g.coords[low],b=g.coords[low+1];
  return[a[0]+ratio*(b[0]-a[0]),a[1]+ratio*(b[1]-a[1])];
}

function railBearing(a,b){
  if(!a||!b)return null;
  var toRad=Math.PI/180,lat1=a[1]*toRad,lat2=b[1]*toRad,dLng=(b[0]-a[0])*toRad;
  var y=Math.sin(dLng)*Math.cos(lat2);
  var x=Math.cos(lat1)*Math.sin(lat2)-Math.sin(lat1)*Math.cos(lat2)*Math.cos(dLng);
  if(Math.abs(x)<1e-12&&Math.abs(y)<1e-12)return null;
  return(Math.atan2(y,x)/toRad+360)%360;
}

function railHeadingAtDistance(g,distance){
  if(!g||g.total<=0)return null;
  var delta=Math.min(20,Math.max(3,g.total*.001));
  var before=railCoordinateAtDistance(g,Math.max(0,distance-delta));
  var after=railCoordinateAtDistance(g,Math.min(g.total,distance+delta));
  return railBearing(before,after);
}

function applyRailHeading(marker,key,run,distance){
  var heading=railHeadingAtDistance(run&&run._geometry,distance);
  if(typeof heading==='number'&&isFinite(heading)){
    var previous=railHeadings[key];
    if(typeof previous==='number'&&Math.abs((heading-previous+540)%360-180)<0.5)return;
    railHeadings[key]=heading;
  }else heading=railHeadings[key];
  if(typeof heading==='number')setHeading(marker,heading);
}
function railRunMoving(run,now){
  if(!run)return false;
  if(typeof run._visualBlendUntil==='number'&&now<run._visualBlendUntil)return true;
  if(run.state!=='InSegment'||now>Date.parse(run.freshUntilUtc))return false;
  var reference=Date.parse(run.referenceTimeUtc),target=Date.parse(run.targetTimeUtc);
  return isFinite(reference)&&isFinite(target)&&now>=reference&&now<target
    &&Math.abs(run.targetDistanceMetres-run.distanceAtReferenceMetres)>0.5;
}
function nextRailWake(now){
  var next=Infinity;
  Object.keys(railRuns).forEach(function(key){
    var run=railRuns[key];
    [Date.parse(run.referenceTimeUtc),Date.parse(run.freshUntilUtc)].forEach(function(at){
      if(isFinite(at)&&at>now)next=Math.min(next,at);
    });
  });
  return next;
}

function railDistanceNow(run,now){
  var authoritative;
  if(run.state!=='InSegment')authoritative=run.distanceAtReferenceMetres;
  else if(now>Date.parse(run.freshUntilUtc))authoritative=typeof run._lastDistance==='number'?run._lastDistance:run.distanceAtReferenceMetres;
  else{
  var reference=Date.parse(run.referenceTimeUtc),target=Date.parse(run.targetTimeUtc);
    if(!isFinite(reference)||!isFinite(target)||target<=reference)authoritative=run.distanceAtReferenceMetres;
    else{
      var progress=Math.max(0,Math.min(1,(now-reference)/(target-reference)));
      var eased=progress*progress*(3-2*progress);
      authoritative=run.distanceAtReferenceMetres+eased*(run.targetDistanceMetres-run.distanceAtReferenceMetres);
    }
  }
  if(typeof run._visualStartDistance==='number'&&now<run._visualBlendUntil){
    var blend=Math.max(0,Math.min(1,(now-run._visualReceivedAt)/(run._visualBlendUntil-run._visualReceivedAt)));
    blend=blend*blend*(3-2*blend);
    authoritative=run._visualStartDistance+blend*(authoritative-run._visualStartDistance);
  }
  run._lastDistance=authoritative;
  return authoritative;
}

function railGeometryFingerprint(coords){
  var meio=coords[Math.floor(coords.length/2)]||[];
  return [coords.length,(coords[0]||[]).join(','),meio.join(','),
    (coords[coords.length-1]||[]).join(',')].join('|');
}
function preparedRailGeometry(padraoVersaoId,coords){
  var fingerprint=railGeometryFingerprint(coords);
  var cached=railPreparedByPattern[padraoVersaoId];
  if(cached&&cached.fingerprint===fingerprint)return cached.prepared;
  var prepared=prepareRailGeometry(coords);
  railPreparedByPattern[padraoVersaoId]={fingerprint:fingerprint,prepared:prepared};
  return prepared;
}
function setRailRuns(values,delta){
  var next=delta?Object.assign({},railRuns):{};
  var receivedAt=Date.now();
  if(delta&&delta.railGeometrias){
    Object.keys(delta.railGeometrias).forEach(function(padrao){
      railGeometriesByPattern[padrao]=delta.railGeometrias[padrao];
    });
  }
  if(delta&&Array.isArray(delta.railRemovidos)){
    delta.railRemovidos.forEach(function(identity){
      delete next[identity];delete next['rail:'+identity];
    });
  }
  (values||[]).forEach(function(run){
    var coords=(run.geometry&&run.geometry.coordinates)||railGeometriesByPattern[run.padraoVersaoId];
    var identity=run.idVisual||run.railVehicleId||run.railRunId;
    if(!identity||!Array.isArray(coords)||coords.length<2)return;
    if(run.geometry&&run.geometry.coordinates)railGeometriesByPattern[run.padraoVersaoId]=coords;
    var prepared=preparedRailGeometry(run.padraoVersaoId,coords),previous=railRuns[identity];
    if(prepared.total>0&&run.targetDistanceMetres>prepared.total*1.05){
      console.warn('[Rail] backend distance exceeds frontend geometry length',identity,run.targetDistanceMetres,prepared.total);
    }
    var nextRun=Object.assign({},run,{_geometry:prepared});
    delete nextRun.geometry;delete nextRun.raw;
    if(previous&&previous.padraoVersaoId===run.padraoVersaoId){
      var rendered=railDistanceNow(previous,receivedAt);
      nextRun._lastDistance=rendered;
      nextRun._visualStartDistance=rendered;
      nextRun._visualReceivedAt=receivedAt;
      nextRun._visualBlendUntil=receivedAt+1200;
    }
    next[identity]=nextRun;
  });
  railRuns=next;
  var padroesEmUso={};
  Object.keys(railRuns).forEach(function(key){padroesEmUso[railRuns[key].padraoVersaoId]=true});
  Object.keys(railGeometriesByPattern).forEach(function(padrao){
    if(!padroesEmUso[padrao]){delete railGeometriesByPattern[padrao];delete railPreparedByPattern[padrao]}
  });
  if(Object.keys(next).length)startRailAnimation();
  else{if(railAnimation)cancelAnimationFrame(railAnimation);railAnimation=null;updateRailVehicles(receivedAt);}
}

var railSourceSignature='',railWakeTimer=null;
function updateRailVehicles(now){
  var source=map&&map.getSource('rail-vehicles');if(!source||!source.setData)return false;
  var features=[],moving=false,sourceParts=[];
  Object.keys(railRuns).forEach(function(key){
    var run=railRuns[key],distance=railDistanceNow(run,now),coord=railCoordinateAtDistance(run._geometry,distance);
    if(!coord)return;
    if(railRunMoving(run,now))moving=true;
    var marker=railMarkers[key],coordChanged=true;
    if(!marker){marker=new maplibregl.Marker({element:railMarkerElement(run,key),anchor:'center'}).setLngLat(coord).addTo(map);railMarkers[key]=marker;if(tutorialNativeHighlight())tutorialSchedule()}
    else{
      var previous=marker._lastCoord;
      coordChanged=!previous||Math.hypot((coord[0]-previous[0])*111320*Math.cos(coord[1]*Math.PI/180),(coord[1]-previous[1])*111320)>0.5;
      if(coordChanged)marker.setLngLat(coord);
      applyRailMarkerVisual(marker.getElement(),run);
    }
    marker._lastCoord=coord;
    applyRailHeading(marker,key,run,distance);
    if(activeRailPopupIdentity===key&&(coordChanged||now-railLastUiTick>=1000))openRailPopup(run,coord);
    sourceParts.push(key+':'+coord[0].toFixed(6)+','+coord[1].toFixed(6)+':'+run.state+':'+(now>Date.parse(run.freshUntilUtc)));
    features.push({type:'Feature',id:key,geometry:{type:'Point',coordinates:coord},properties:{
      railRunId:key,trainCode:run.trainCode||'',destination:run.destination||'',state:run.state,
      trainType:run.trainType||'',platform:run.platform||'',statusFonte:run.statusFonte||'Indisponível',
      lastRealtimeEvidenceUtc:run.lastRealtimeEvidenceUtc||'',
      positionSource:run.positionSource||'',positionQuality:run.positionQuality||'',
      isEstimated:true,isClamped:Boolean(run.isClamped),stale:now>Date.parse(run.freshUntilUtc)
    }});
  });
  Object.keys(railMarkers).forEach(function(key){if(!railRuns[key]){railMarkers[key].remove();delete railMarkers[key];delete railHeadings[key];if(tutorialNativeHighlight())tutorialSchedule()}});
  if(now-railLastUiTick>=1000){
    document.querySelectorAll('[data-rail-evidence]').forEach(function(el){el.textContent='Atualizado '+railElapsed(el.getAttribute('data-rail-evidence'))});
    document.querySelectorAll('[data-rail-departure]').forEach(function(el){var at=Date.parse(el.getAttribute('data-rail-departure')),s=Math.max(0,Math.ceil((at-now)/1000));el.textContent=s===0?'Saindo agora':'Saída em '+Math.max(1,Math.ceil(s/60))+' min'});
    railLastUiTick=now;
  }
  var signature=sourceParts.join('|');
  if((features.length||railSourceHasFeatures)&&signature!==railSourceSignature){
    railSourceSignature=signature;
    source.setData({type:'FeatureCollection',features:features});
    railSourceHasFeatures=features.length>0;
  }
  return moving;
}

function openRailPopup(run,coord){
  if(!run||!coord)return;
  var identity=run.idVisual||run.railVehicleId||run.railRunId;
  var status=run.statusFonte||({Live:'Ao vivo',Estimated:'Estimado',Scheduled:'Programado'}[run.operationalStatus]||'Indisponível');
  var statusClass=status==='Ao vivo'?'live':status==='Estimado'?'estimated':'scheduled';
  var title=run.lineName||'Trem';
  var service=run.trainType?String(run.trainType).trim():'';
  var platform=run.platformLabel||run.platform;
  var heading=title+(service?' • '+service:'');
  var destination=run.destinationName&&!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(run.destinationName)?run.destinationName:null;
  var departure=run.secondsToDeparture;
  var primary='';
  if(run.isAtOriginTerminal){primary=departure===0?'Saindo agora':typeof departure==='number'?'Saída em '+Math.max(1,Math.ceil(departure/60))+' min':'No terminal'}
  else if(run.nextStationName){primary='Próxima: '+run.nextStationName+(typeof run.secondsToNextStation==='number'?' · '+Math.max(1,Math.ceil(run.secondsToNextStation/60))+' min':'')}
  var railSeconds=typeof run.secondsToNextStation==='number'?run.secondsToNextStation:
    (isFinite(Date.parse(run.targetTimeUtc))?Math.max(0,(Date.parse(run.targetTimeUtc)-Date.now())/1000):null);
  var railMinutes=railSeconds===null?'':Math.max(1,Math.ceil(railSeconds/60))+' min';
  var railDistance=(typeof run.targetDistanceMetres==='number'&&typeof run.distanceAtReferenceMetres==='number')
    ?Math.max(0,run.targetDistanceMetres-run.distanceAtReferenceMetres):null;
  var railDistanceLabel=railDistance===null?'-':railDistance>=1000?(railDistance/1000).toFixed(1).replace('.',',')+' km':Math.round(railDistance)+' m';
  var railDetailsId='rail_details_'+safeId(identity);
  var html='<div class="popup-card"><div class="popup-header"><div class="popup-indicator" style="--c:'+railVisual(run).color+'">'+modalIconSvg('trem')+'</div><div class="popup-main">'+
    '<div class="popup-title-row"><div class="popup-title">'+escapeHtml(heading)+'</div><span class="rail-status-badge '+statusClass+'">'+escapeHtml(status)+'</span>'+
    (platform?'<span class="popup-platform">'+escapeHtml(platform)+'</span>':'')+'</div>'+
    (destination?'<div class="popup-sub">Sentido: '+escapeHtml(destination)+'</div>':'')+
    (run.lastRealtimeEvidenceUtc&&status!=='Programado'?'<span class="popup-time" data-rail-evidence="'+escapeHtml(run.lastRealtimeEvidenceUtc)+'">Atualizado '+railElapsed(run.lastRealtimeEvidenceUtc)+'</span>':'')+
    (run.trainCode?'<span class="popup-train-code">'+escapeHtml(run.trainCode)+'</span>':'')+'</div></div>'+
    '<div class="popup-toggle" data-target="'+railDetailsId+'" onclick="toggleDetails(this)"><span class="toggle-label">Mais detalhes</span><span class="toggle-chevron"></span></div>'+
    '<div class="popup-details" id="'+railDetailsId+'"><div class="popup-stats">'+
    '<div class="popup-stat"><i data-lucide="clock-3"></i><div class="popup-stat-value">'+escapeHtml(run.isAtOriginTerminal&&typeof departure==='number'?Math.max(1,Math.ceil(departure/60))+' min':railMinutes)+'</div><div class="popup-stat-label">Tempo estimado</div></div>'+
    '<div class="popup-stat"><i data-lucide="map-pin"></i><div class="popup-stat-value">'+escapeHtml(railDistanceLabel)+'</div><div class="popup-stat-label">Distância</div></div>'+
    '<div class="popup-stat"><i data-lucide="flag"></i><div class="popup-stat-value">'+escapeHtml(run.nextStationName||destination||'-')+'</div><div class="popup-stat-label">Próxima estação</div></div></div>'+
    (status==='Programado'?'<div class="popup-time">Viagem prevista pela grade e ainda não confirmada em tempo real.</div>':'')+'</div></div>';
  var signature=[status,title,destination,primary,run.platformLabel||run.platform||'',run.lastRealtimeEvidenceUtc||'',run.trainCode||''].join('|');
  if(activeRailPopup&&activeRailPopupIdentity===identity){
    activeRailPopup.setLngLat(coord);
    if(activeRailPopupSignature!==signature){setPopupHTMLPreservingDetails(activeRailPopup,html);activeRailPopupSignature=signature}
    return;
  }
  if(activeRailPopup)activeRailPopup.remove();
  var popup=new maplibregl.Popup({offset:14,closeButton:false,closeOnClick:true});
  if(popup.on)popup.on('open',refreshIcons);
  activeRailPopup=popup;activeRailPopupIdentity=identity;activeRailPopupSignature=signature;
  if(railMarkers[identity])railMarkers[identity].getElement().classList.add('rail-selected');
  popup.on('close',function(){if(activeRailPopup===popup){
    if(activeRailPopupIdentity&&railMarkers[activeRailPopupIdentity])railMarkers[activeRailPopupIdentity].getElement().classList.remove('rail-selected');
    activeRailPopup=null;activeRailPopupIdentity=null;activeRailPopupSignature=null;
  }});
  popup.setLngLat(coord).setHTML(html).addTo(map);
}

function passengerStatusLabel(value){return value==='Na regi\u00e3o da origem'?'Localiza\u00e7\u00e3o aproximada':value}

function escapeHtml(value){return String(value).replace(/[&<>"']/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]})}
function railElapsed(value){var seconds=Math.max(0,Math.floor((Date.now()-Date.parse(value))/1000));if(seconds<5)return'agora';if(seconds<60)return'há '+seconds+'s';var minutes=Math.floor(seconds/60),rest=seconds%60;return'há '+minutes+'min'+(rest?' '+rest+'s':'')}

function startRailAnimation(){
  if(!mapaAtivo||railAnimation||!Object.keys(railRuns).length)return;
  if(railWakeTimer){clearTimeout(railWakeTimer);railWakeTimer=null}
  function frame(ts){
    railAnimation=null;
    if(!mapaAtivo||!Object.keys(railRuns).length)return;
    if(ts-railLastFrame<75){railAnimation=requestAnimationFrame(frame);return}
    railLastFrame=ts;
    var now=Date.now(),moving=updateRailVehicles(now);
    if(moving){railAnimation=requestAnimationFrame(frame);return}
    // Trem parado/programado nao redesenha: acorda no proximo marco ou
    // quando um delta novo chamar startRailAnimation.
    var wake=nextRailWake(now);
    if(isFinite(wake)){
      railWakeTimer=setTimeout(function(){railWakeTimer=null;startRailAnimation()},
        Math.max(250,Math.min(wake-now,60000)));
    }
  }
  railAnimation=requestAnimationFrame(frame);
}

// ── Dead reckoning ────────────────────────────────────────────────────────────
// Restore the pre-presence DR/snapshot reconciliation, with one writer at a time.
var roadMotionHorizonMs=${ROAD_PRESENCE_ENABLED ? ROAD_PROJECTION_HORIZON_MS : DEAD_RECKONING_MS};
var movementDiagnostics=false,lastMovementReport=0;
var motionTraceOrders=[],motionTracePrevious=new Map();
function traceHybridMotion(key,p,dr,write,reused,stage){
  if(!movementDiagnostics||!motionTraceOrders.length)return;
  var order=String(p.ordem||p.id||'').toUpperCase();if(motionTraceOrders.indexOf(order)<0)return;
  var now=Date.now(),effective=!!(dr.backendMotionEligible&&dr.lineCoords&&dr.velocidade>0&&now<dr.projectionUntil&&dr.posicaoNaRota<1&&(dr.projectedMetres||0)<dr.projectionMaxMetres);
  var reason=effective?'projection_eligible':!dr.backendMotionEligible?(p.motionReason||'host_projection_disabled'):!dr.lineCoords?'geometry_not_resolved':now>=dr.projectionUntil?'projection_horizon':dr.posicaoNaRota>=1?'route_end':(dr.projectedMetres||0)>=dr.projectionMaxMetres?'spatial_cap':'no_projection_speed';
  var value={type:'movement_trace',ordem:order,timestamp:dr.gpsTimestamp,source:p.unifiedSource,physicalRoutePattern:p.physicalRoutePattern,pattern:p.padraoVersaoId,routeConfidence:p.routeConfidence,directionConfidence:p.directionConfidence,backendMotionEligible:p.backendMotionEligible,effective:effective,speed:p.lastObservedSpeedKmh,speedAt:p.speedObservedAt,projectionSpeed:dr.velocidade,progress:dr.posicaoNaRota,remaining:p.motionRemainingMetres,reason:reason,write:write,reused:reused,stage:stage};
  var signature=JSON.stringify([dr.gpsTimestamp,p.physicalRoutePattern,p.padraoVersaoId,p.backendMotionEligible,p.speedObservedAt,reason,write,reused]),traceKey=key+'|'+stage;
  if(motionTracePrevious.get(traceKey)===signature)return;
  if(motionTracePrevious.size>=64&&!motionTracePrevious.has(traceKey))motionTracePrevious.delete(motionTracePrevious.keys().next().value);
  motionTracePrevious.set(traceKey,signature);
  if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify(value));
}
var roadMovement={accepted:0,repeated:0,backwardHeld:0,identityChanges:0,terminalStops:0,routeSyncs:0,linearSyncs:0,positionWrites:0};
function reportRoadMovement(now){
  if(!movementDiagnostics||now-lastMovementReport<30000)return;
  lastMovementReport=now;
  var route=0,linear=0,animating=0;
  Object.keys(drState).forEach(function(key){if(drState[key].lineCoords)route++;else linear++;if(animFrames[key])animating++;});
  if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify({type:'movement_metrics',
    metrics:Object.assign({route:route,linear:linear,animating:animating},roadMovement)}));
  Object.keys(roadMovement).forEach(function(key){roadMovement[key]=0;});
}
function roadIdentityChanged(previous,next){
  var a=(previous||'').split('|'),b=next.split('|');
  return a.some(function(value,index){return value&&b[index]&&value!==b[index]});
}
function updateRoadHeading(key,marker,fallback){
  var dr=drState[key];if(!dr)return;
  var routed=dr.lineCoords&&dr.posicaoNaRota!=null;
  var previous=vehicleHeadings[key],same=!roadIdentityChanged(dr.headingIdentity,dr.identity);
  var sample=dr.headingSample,current=dr.gpsCoordinate,at=dr.gpsTimestamp;
  if(current&&(!sample||at>sample.at))dr.headingSample={lat:current.lat,lng:current.lng,at:at};
  var heading=routed?headingNaRota(dr.lineCoords,dr.posicaoNaRota):null;
  if(!routed){
    var seconds=sample?(at-sample.at)/1000:0,moved=sample&&current?distanceMeters(sample,current):0;
    if(same&&seconds>=5&&seconds<=120&&moved>=10&&moved/seconds<=33){
      heading=(Math.atan2((current.lng-sample.lng)*Math.cos(current.lat*Math.PI/180),current.lat-sample.lat)*180/Math.PI+360)%360;
      dr.headingKind='physical';
    }else if(same&&typeof previous==='number'&&Date.now()-(dr.headingAt||0)<90000){dr.headingKind='preserved';return;}
    else{dr.headingKind='unavailable';dr.headingIdentity=dr.identity;delete vehicleHeadings[key];setHeading(marker,0);return;}
  }else dr.headingKind='route';
  if(typeof heading!=='number'||!isFinite(heading))return;
  var metres=routed?dr.posicaoNaRota*(dr.routeMetres||comprimentoRotaGraus(dr.lineCoords)*111000):null;
  if(typeof previous==='number'&&same){
    if(routed&&(!(dr.velocidade>2)||dr.visualAhead))return;
    var delta=(heading-previous+540)%360-180;
    if(Math.abs(delta)<=20&&(metres===null||dr.headingMetres==null||Math.abs(metres-dr.headingMetres)<15))return;
  }
  dr.headingIdentity=dr.identity;dr.headingMetres=metres;dr.headingAt=Date.now();
  vehicleHeadings[key]=heading;setHeading(marker,heading);
}
// Recover only a visual anchor on an already validated shape, never an itinerary association.
function roadVisualProgress(coords,coordinate,physicalPosition,routeMetres){
  if(!coords||coords.length<2||!(routeMetres>0))return null;
  var total=comprimentoRotaGraus(coords),walked=0,best=null,ambiguous=false;
  for(var i=1;i<coords.length;i++){
    var a=coords[i-1],b=coords[i],dx=b[1]-a[1],dy=b[0]-a[0],length=Math.hypot(dx,dy);if(!length)continue;
    var t=Math.max(0,Math.min(1,((coordinate.lng-a[1])*dx+(coordinate.lat-a[0])*dy)/(length*length)));
    var progress=(walked+t*length)/total;walked+=length;
    if(Math.abs(progress-physicalPosition)*routeMetres>150)continue;
    var gap=distanceMeters(coordinate,{lat:a[0]+t*dy,lng:a[1]+t*dx});
    if(best&&Math.abs(best.progress-progress)*routeMetres>30&&Math.abs(best.gap-gap)<3)ambiguous=true;
    if(!best||gap<best.gap)best={progress:progress,gap:gap};
  }
  return best&&best.gap<=10&&!ambiguous?best.progress:null;
}
function updateRoadMotion(key,marker,p,coords,timestamp,position,identity){
  var dr=drState[key],first=!dr;
  var previousPosition=dr&&(animFrames[key]&&dr.animationPosition!=null?dr.animationPosition:dr.posicaoNaRota),previousIdentity=dr&&dr.identity;
  var previousRoute=dr&&dr.routeKey,previousRouteMetres=dr&&dr.routeMetres,previousCoords=dr&&(dr.lineCoords||dr.continuityCoords);
  if(dr&&previousPosition!=null)dr.posicaoNaRota=previousPosition;
  if(dr&&timestamp>dr.gpsTimestamp){
    var regression=previousRoute===JSON.stringify(coords)&&!roadIdentityChanged(previousIdentity,identity)&&position!=null&&dr.gpsPosition!=null
      ?(dr.gpsPosition-position)*(previousRouteMetres||0):0;
    if(regression>30){
      if(!dr.regressionCount){dr.regressionAt=dr.gpsTimestamp;dr.regressionMetres=0;}
      dr.regressionCount=(dr.regressionCount||0)+1;dr.regressionMetres+=regression;
    }else{dr.regressionCount=0;dr.regressionMetres=0;}
    // Only distinct, sustained physical regressions invalidate directed-route continuity.
    dr.confirmedRouteRegression=dr.regressionCount>=2&&timestamp-dr.regressionAt>=15000&&dr.regressionMetres>150;
  }
  if(first)dr=drState[key]={marker:marker,posicaoNaRota:null,gpsTimestamp:null,identity:identity};
  // Context can advance independently; the physical anchor and its budgets cannot.
  if(!first&&timestamp!==null&&dr.gpsTimestamp!==null&&timestamp<dr.gpsTimestamp)return;
  var sameGps=!first&&timestamp!==null&&timestamp===dr.gpsTimestamp;
  if(sameGps&&p.backendUnified){
    var lat=parseNum(p.latitude),lng=parseNum(p.longitude);
    if(!dr.gpsCoordinate||lat!==dr.gpsCoordinate.lat||lng!==dr.gpsCoordinate.lng)return;
    if(!dr.backendUnified){
      // A legacy DR handoff has no trusted consumed-distance ledger. Wait for a new fix.
      stopAnim(key);dr.backendUnified=true;dr.backendMotionEligible=false;
      dr.backendValidUntil=p.backendValidUntil;dr.projectionUntil=timestamp+gpsPolicy.baseProjectionMs;
      dr.projectionMaxMetres=gpsPolicy.maxProjectionMetres;dr.projectedMetres=dr.projectionMaxMetres;return;
    }
    dr.backendValidUntil=Math.min(dr.backendValidUntil,p.backendValidUntil);dr.locationUncertain=!!p.locationUncertain;
    dr.projectionUntil=Math.min(dr.projectionUntil,p.projectionUntil||timestamp+gpsPolicy.baseProjectionMs,timestamp+180000);
    dr.projectionMaxMetres=Math.min(dr.projectionMaxMetres,p.projectionMaxMetres||gpsPolicy.maxProjectionMetres);
    dr.backendMotionEligible=!!p.backendMotionEligible&&dr.visualCorrectionAt!==timestamp&&Date.now()<dr.projectionUntil&&Date.now()<dr.backendValidUntil;
    dr.tracePosition=motionTraceOrders.length?p:null;
    var validContext=coords&&coords.length>=2&&position!==null&&position>=0&&position<=1
      &&coords.every(function(c){return c&&Number.isFinite(c[0])&&Number.isFinite(c[1])&&Math.abs(c[0])<=90&&Math.abs(c[1])<=180});
    if(!dr.backendMotionEligible||!validContext){dr.backendMotionEligible=false;if(animFrames[key]&&dr.animationPosition!=null)dr.posicaoNaRota=dr.animationPosition;if(roadIdentityChanged(dr.identity,identity)){dr.identity=identity;dr.lineCoords=null;dr.posicaoNaRota=null;}if(!dr.observedInterpolation)stopAnim(key);return;}
    var contextKey=JSON.stringify(coords);
    if(dr.routeKey!==contextKey||dr.identity!==identity||!dr.lineCoords){
      stopAnim(key);dr.observedInterpolation=false;dr.lineCoords=coords;dr.routeKey=contextKey;dr.identity=identity;dr.comprimentoGraus=null;
      dr.routeMetres=parseNum(p.comprimentoRotaMetros)||comprimentoRotaGraus(coords)*111000;
      dr.posicaoNaRota=Math.min(1,position+(dr.projectedMetres||0)/dr.routeMetres);
      if(previousRoute===contextKey&&!roadIdentityChanged(previousIdentity,identity)&&previousPosition!=null)dr.posicaoNaRota=Math.max(dr.posicaoNaRota,previousPosition);
      dr.gpsPosition=position;
    }
    if(dr.decelFactor==null)dr.decelFactor=1;
    if(!dr.velocidade)dr.velocidade=Math.max(0,parseNum(p.projectionSpeedKmh)||0);
    roadMovement.repeated++;return;
  }
  if(p.backendUnified){
    dr.tracePosition=motionTraceOrders.length?p:null;dr.alternative=null;dr.backendUnified=true;dr.locationUncertain=!!p.locationUncertain;dr.backendValidUntil=p.backendValidUntil;
    dr.projectionUntil=Math.min(p.projectionUntil||timestamp+gpsPolicy.baseProjectionMs,timestamp+180000);
    dr.projectionMaxMetres=p.projectionMaxMetres||gpsPolicy.maxProjectionMetres;
    dr.routeMetres=parseNum(p.comprimentoRotaMetros);
    if(!p.backendMotionEligible||!coords||coords.length<2||position==null){
      dr.backendMotionEligible=false;
      if(!first&&timestamp!==null&&dr.gpsTimestamp!==null&&timestamp<=dr.gpsTimestamp)return;
      var priorTime=dr.gpsTimestamp,priorCoordinate=dr.gpsCoordinate;
      if(!dr.visualAhead){dr.visualUncertain=!!p.locationUncertain;dr.recoveryAt=null;}
      stopAnim(key);dr.observedInterpolation=true;dr.backendMotionEligible=false;dr.gpsTimestamp=timestamp;dr.identity=identity;
      dr.lineCoords=null;dr.velocidade=0;dr.posicaoNaRota=null;dr.gpsPosition=null;dr.routeKey=null;dr.compensateAge=false;
      var dest={lat:parseNum(p.latitude),lng:parseNum(p.longitude)};
      dr.gpsCoordinate=dest;
      if((!coords||position==null)&&previousPosition!=null&&previousRoute&&!roadIdentityChanged(previousIdentity,identity)){
        dr.lineCoords=null;dr.continuityCoords=previousCoords;dr.routeKey=previousRoute;dr.routeMetres=previousRouteMetres;
        dr.posicaoNaRota=previousPosition;dr.visualAhead=false;dr.visualUncertain=true;dr.observedInterpolation=false;
        var physicalProgress=roadVisualProgress(previousCoords,dest,previousPosition,previousRouteMetres);
        dr.gpsPosition=physicalProgress;dr.projectedMetres=physicalProgress==null?dr.projectionMaxMetres:Math.max(0,(previousPosition-physicalProgress)*previousRouteMetres);return;
      }
      var debt=coords&&position!=null&&previousPosition!=null&&previousRoute===JSON.stringify(coords)&&!roadIdentityChanged(previousIdentity,identity)
        ?(previousPosition-position)*(previousRouteMetres||comprimentoRotaGraus(coords)*111000):0;
      if(Math.abs(debt)<.001)debt=0;
      if(debt>0){
        if(!dr.visualHoldAt){dr.visualHoldAt=Date.now();dr.reconcileLimitMs=Math.min(60000,30000+debt/Math.max(1,dr.velocidade/3.6)*1000);}
        dr.lineCoords=coords;dr.routeKey=previousRoute;dr.routeMetres=previousRouteMetres;
        dr.posicaoNaRota=previousPosition;dr.gpsPosition=position;dr.projectedMetres=debt;
        dr.visualAhead=true;dr.observedInterpolation=false;return;
      }
      dr.visualAhead=false;dr.visualHoldAt=null;
      var elapsed=timestamp-priorTime;
      if(debt<=0&&!first&&priorCoordinate&&elapsed>0&&elapsed<=120000&&Date.now()-timestamp<gpsPolicy.delayedMs&&distanceMeters(priorCoordinate,dest)<=Math.max(30,elapsed/1000*33))animateTo(key,marker,dest,1600);
      else marker.setLngLat([dest.lng,dest.lat]);
      if(window.ReactNativeWebView&&dr.lastUnifiedReport!==timestamp){
        dr.lastUnifiedReport=timestamp;
        var observed=marker.getLngLat();
        window.ReactNativeWebView.postMessage(JSON.stringify({type:'unified_location_applied',key:key,
          revision:p.backendRevision,timestamp:timestamp,source:p.unifiedSource,
          selected:[parseNum(p.longitude),parseNum(p.latitude)],actual:[observed.lng,observed.lat]}));
      }
      return;
    }

    dr.observedInterpolation=false;dr.backendMotionEligible=true;
  }else{dr.backendUnified=false;}
  if(dr.alternative && (timestamp===null || timestamp<Date.parse(dr.alternative.physicalAt))){
    stopAnim(key);return;
  }
  dr.alternative=null;
  if(!first&&timestamp!==null&&dr.gpsTimestamp!==null&&timestamp<=dr.gpsTimestamp){roadMovement.repeated++;return;}
  roadMovement.accepted++;
  var oldIdentity=dr.identity.split('|');dr.identity=identity.split('|').map(function(value,i){return value||oldIdentity[i]||''}).join('|');
  var dest={lat:parseNum(p.latitude!=null?p.latitude:p.lat),lng:parseNum(p.longitude!=null?p.longitude:p.lng)};
  var movingSample=!first&&((position!==null&&dr.gpsPosition!==null&&position>dr.gpsPosition+.00001)
    ||(dr.gpsCoordinate&&distanceMeters(dr.gpsCoordinate,dest)>10));
  var terminalStopped=!p.backendUnified&&(p.presencaEstado==='fim_percurso'||p.presencaEstado==='aguardando_saida')&&parseNum(p.velocidade)===0&&!movingSample;
  // Restore the speed source used before Road Presence, rather than requiring an instantaneous fix.
  var speed=parseNum(p.backendUnified?(p.projectionSpeedKmh!=null?p.projectionSpeedKmh:p.velocidade):(p.velocidadeMedia!=null?p.velocidadeMedia:p.velocidade));
  if(!p.backendUnified&&parseNum(p.velocidade)===0){
    var seconds=(timestamp-dr.gpsTimestamp)/1000;
    var moved=dr.gpsCoordinate?distanceMeters(dr.gpsCoordinate,dest):0;
    var continuous=!first&&previousRoute===JSON.stringify(coords)&&!roadIdentityChanged(previousIdentity,identity);
    speed=continuous&&seconds>=5&&seconds<=120&&moved>=10&&moved/seconds<=33?moved*3.6/seconds:0;
  }
  var stop=parseNum(p.distanciaProximaParadaMetros);
  dr.decelFactor=stop!==null&&stop<300?Math.max(.72,.95-(300-stop)/1200):1;
  dr.velocidade=terminalStopped?0:Math.max(0,speed||0);dr.zeroDecayMs=p.projectionSpeedKind==='possible_stop'?30000:p.projectionSpeedKind==='displacement'&&p.lastObservedSpeedKmh===0?45000:0;
  dr.gpsTimestamp=timestamp;dr.gpsPosition=position;dr.gpsCoordinate=dest;dr.projectedMetres=0;
  if(terminalStopped)roadMovement.terminalStops++;
  if(terminalStopped&&!first)stopAnim(key);
  var valid=coords&&coords.length>=2&&position!==null&&position>=0&&position<=1
    &&coords.every(function(c){return c&&Number.isFinite(c[0])&&Number.isFinite(c[1])&&Math.abs(c[0])<=90&&Math.abs(c[1])<=180});
  var routeKey=valid?JSON.stringify(coords):null,routeChanged=dr.routeKey!==routeKey;
  dr.routeKey=routeKey;dr.lineCoords=valid?coords:null;
  if(routeChanged)dr.comprimentoGraus=null;
  if(valid){
    var sameRoute=!routeChanged&&!roadIdentityChanged(previousIdentity,identity);
    var routeMetres=dr.routeMetres||comprimentoRotaGraus(coords)*111000;dr.routeMetres=routeMetres;
    if(p.backendUnified&&p.backendMotionEligible&&previousPosition==null&&!first&&!roadIdentityChanged(previousIdentity,identity)){
      var visual=roadVisualProgress(coords,marker.getLngLat(),position,routeMetres);
      if(visual!=null){previousPosition=visual;sameRoute=true;}
    }
    // Compare presentations at the same instant, after compensating the new physical anchor.
    dr.compensateAge=!!(p.backendUnified&&dr.backendMotionEligible&&p.contextConfidence&&dr.projectionMaxMetres>gpsPolicy.maxProjectionMetres);
    if(dr.compensateAge)dr.projectedMetres=roadProjectionMetres(dr.velocidade*dr.decelFactor,Date.now()-timestamp,dr.projectionUntil-timestamp,dr.projectionMaxMetres);
    var presented=Math.min(1,position+dr.projectedMetres/routeMetres);
    var debt=sameRoute&&previousPosition!==null?(previousPosition-presented)*routeMetres:0;
    if(Math.abs(debt)<.001)debt=0;
    if(debt>0){
      if(!dr.visualHoldAt){dr.visualHoldAt=Date.now();dr.reconcileLimitMs=Math.min(60000,30000+debt/Math.max(1,dr.velocidade/3.6)*1000);}
      stopAnim(key);dr.posicaoNaRota=previousPosition;dr.projectedMetres=Math.max(0,(previousPosition-position)*routeMetres);dr.visualAhead=true;
      dr.reconcileTarget=presented;dr.reconcileTargetAt=Date.now();
      roadMovement.backwardHeld++;return;
    }
    var correcting=debt>0||!sameRoute&&!first;
    dr.visualHoldAt=null;dr.visualAhead=false;dr.visualUncertain=false;dr.recoveryAt=null;dr.reconcileFactor=1;dr.posicaoNaRota=presented;
    if(correcting&&sameRoute&&dr.posicaoNaRota>=previousPosition&&(dr.posicaoNaRota-previousPosition)*routeMetres<=150)correcting=false;
    var forwardMetres=sameRoute&&previousPosition!=null?(dr.posicaoNaRota-previousPosition)*routeMetres:0;
    var forwardDuration=Math.max(800,forwardMetres/Math.max(1,dr.velocidade*dr.decelFactor/3.6*1.6)*1000);
    var c=interpolarNaRota(coords,dr.posicaoNaRota),target={lat:c[0],lng:c[1]};
    if(first||correcting||terminalStopped){stopAnim(key);marker.setLngLat([target.lng,target.lat]);}else{roadMovement.routeSyncs++;animateTo(key,marker,target,forwardDuration,sameRoute?previousPosition:null,dr.posicaoNaRota);}
  }else{
    if(previousPosition!=null&&previousRoute&&!roadIdentityChanged(previousIdentity,identity)){
      dr.posicaoNaRota=previousPosition;dr.routeKey=previousRoute;dr.continuityCoords=previousCoords;dr.visualUncertain=true;return;
    }
    dr.posicaoNaRota=null;
    if(!first){roadMovement.linearSyncs++;animateTo(key,marker,dest,1600);}
  }
}

function comprimentoRotaGraus(coords){
  if(!coords||coords.length<2)return 0;
  var total=0;
  for(var i=1;i<coords.length;i++){
    var dy=coords[i][0]-coords[i-1][0],dx=coords[i][1]-coords[i-1][1];
    total+=Math.sqrt(dy*dy+dx*dx);
  }
  return total;
}

// Converte velocidade km/h para graus/s aproximado (1 grau lat ≈ 111km)
function kmhParaGrausPorSeg(kmh){
  // km/h -> graus/s (1 grau ~= 111 km)
  return(kmh/3600)/111;
}

// Original incremental DR. RAF owns a marker during reconciliation; DR waits.
function roadProjectionMetres(speed,age,duration,cap){
  var seconds=Math.max(0,Math.min(age,duration))/1000,start=Math.min(65,duration/1000),span=Math.max(.001,duration/1000-start);
  var u=Math.min(1,Math.max(0,(seconds-start)/span));
  var travelled=Math.max(0,speed)/3.6*(Math.min(seconds,start)+span*(u-u*u*u+u*u*u*u/2));
  var taper=Math.min(50,cap),free=Math.max(0,cap-taper);
  return travelled<=free?travelled:free+taper*(1-Math.exp(-(travelled-free)/Math.max(1,taper)));
}
var drWakeTimer=null;
function drVehicleActive(key,dr,now){
  if(!dr)return false;
  if(dr.visualAhead)return true;
  if(dr.backendUnified&&dr.backendMotionEligible&&now<dr.projectionUntil
    &&now<dr.backendValidUntil)return true;
  if(dr.alternative||dr.visualCorrectionAt===dr.gpsTimestamp)return false;
  if(!dr.lineCoords||dr.posicaoNaRota==null||!dr.velocidade||dr.velocidade<1||animFrames[key])return false;
  var until=dr.gpsTimestamp===null?now:dr.gpsTimestamp+(dr.backendUnified
    ?Math.max(0,dr.projectionUntil-dr.gpsTimestamp)
    :Math.min(120000,Math.max(90000,roadMotionHorizonMs)));
  return now<until&&(dr.projectedMetres||0)<(dr.projectionMaxMetres||gpsPolicy.maxProjectionMetres);
}
function scheduleDrWake(now){
  if(drWakeTimer||!mapaAtivo)return;
  var next=Infinity;
  Object.keys(drState).forEach(function(key){
    var dr=drState[key];
    if(!dr.backendUnified)return;
    [dr.backendValidUntil,dr.gpsTimestamp+gpsPolicy.publicMs+1].forEach(function(at){
      if(isFinite(at)&&at>now)next=Math.min(next,at);
    });
  });
  if(!isFinite(next))return;
  drWakeTimer=setTimeout(function(){drWakeTimer=null;startDR()},
    Math.max(250,Math.min(next-now,60000)));
}
function startDR(){
  if(!mapaAtivo||drInterval)return;
  if(drWakeTimer){clearTimeout(drWakeTimer);drWakeTimer=null}
  var lastTick=Date.now();
  drInterval=setInterval(function(){
    var tickStarted=performance.now();
    var now=Date.now(),from=lastTick;lastTick=now;
    Object.keys(drState).forEach(function(key){
      var dr=drState[key];
      var opacity=gpsMarkerOpacity(dr.alternative?Date.parse(dr.alternative.physicalAt):dr.gpsTimestamp);
      if(dr._opacity!==opacity){dr._opacity=opacity;dr.marker.getElement().style.opacity=opacity}
      if(dr.visualAhead){
        var estimate=dr.gpsPosition,canReconcile=dr.backendUnified?dr.backendMotionEligible:dr.velocidade>2;
        var reconcileUntil=dr.projectionUntil||dr.gpsTimestamp+Math.min(120000,Math.max(90000,roadMotionHorizonMs));
        if(dr.compensateAge&&canReconcile)estimate=Math.min(1,estimate+roadProjectionMetres(dr.velocidade*dr.decelFactor,now-dr.gpsTimestamp,reconcileUntil-dr.gpsTimestamp,dr.projectionMaxMetres||gpsPolicy.maxProjectionMetres)/dr.routeMetres);
        else if(dr.reconcileTarget!=null&&canReconcile)estimate=dr.reconcileTarget+Math.max(0,roadProjectionMetres(dr.velocidade*dr.decelFactor,now-dr.gpsTimestamp,reconcileUntil-dr.gpsTimestamp,dr.projectionMaxMetres||gpsPolicy.maxProjectionMetres)-roadProjectionMetres(dr.velocidade*dr.decelFactor,dr.reconcileTargetAt-dr.gpsTimestamp,reconcileUntil-dr.gpsTimestamp,dr.projectionMaxMetres||gpsPolicy.maxProjectionMetres))/dr.routeMetres;
        var debt=Math.max(0,(dr.posicaoNaRota-estimate)*(dr.routeMetres||0));dr.reconcileDebt=debt;
        if(debt<=5&&canReconcile){dr.visualAhead=false;dr.visualHoldAt=null;dr.reconcileFactor=1;}
        else if(dr.confirmedRouteRegression){
          // Contradictory physical fixes permit an explicit recovery; age or ineligibility alone do not.
          dr.visualUncertain=true;
          if(!dr.recoveryAt)dr.recoveryAt=now;
          if(now-dr.recoveryAt<500)return;
          var physical=dr.lineCoords&&estimate!=null?interpolarNaRota(dr.lineCoords,estimate):[dr.gpsCoordinate.lat,dr.gpsCoordinate.lng];
          stopAnim(key);dr.marker.setLngLat([physical[1],physical[0]]);dr.posicaoNaRota=estimate;
          dr.projectedMetres=dr.routeMetres?Math.max(0,(estimate-dr.gpsPosition)*dr.routeMetres):0;
          dr.visualAhead=false;dr.visualHoldAt=null;dr.visualUncertain=true;dr.recoveryAt=null;dr.visualCorrectionAt=dr.gpsTimestamp;dr.backendMotionEligible=false;return;
        }else{
          if(debt>100||now-dr.visualHoldAt>=(dr.reconcileLimitMs||30000))dr.visualUncertain=true;
          var desired=Math.max(.55,1-debt/Math.max(30,dr.velocidade/3.6*4));
          dr.reconcileFactor=(dr.reconcileFactor==null?1:dr.reconcileFactor)+(desired-(dr.reconcileFactor==null?1:dr.reconcileFactor))*(1-Math.exp(-Math.max(0,now-from)/1500));
        }
      }
      if(dr.backendUnified){
        var backendAge=now-dr.gpsTimestamp;
        if(backendAge>gpsPolicy.publicMs||now>=dr.backendValidUntil){
          stopAnim(key);dr.marker.remove();if(vehiclePopups[key])vehiclePopups[key].remove();
          delete vehicleMarkers[key];delete vehiclePopups[key];delete vehicleHeadings[key];delete drState[key];if(tutorialNativeHighlight())tutorialSchedule();return;
        }
        if(!dr.backendMotionEligible||now>=dr.projectionUntil){if(!dr.observedInterpolation){if(animFrames[key]&&dr.animationPosition!=null)dr.posicaoNaRota=dr.animationPosition;stopAnim(key);}if(motionTraceOrders.length)traceHybridMotion(key,dr.tracePosition||{},dr,'frozen',true,'stop');return;}
      }
      if(dr.alternative){
        return;
      }
      if(dr.visualCorrectionAt===dr.gpsTimestamp)return;
      if(!dr.lineCoords||dr.posicaoNaRota==null||!dr.velocidade||dr.velocidade<1||animFrames[key])return;
      var until=dr.gpsTimestamp===null?from:dr.gpsTimestamp+(dr.backendUnified?Math.max(0,dr.projectionUntil-dr.gpsTimestamp):Math.min(120000,Math.max(90000,roadMotionHorizonMs)));
      if(now>=until)return;
      var dt=Math.max(0,Math.min(now,until)-from)/1000;
      if(!dt)return;
      if(!dr.comprimentoGraus)dr.comprimentoGraus=comprimentoRotaGraus(dr.lineCoords);
      if(!dr.comprimentoGraus)return;
      var remaining=Math.max(0,(dr.projectionMaxMetres||gpsPolicy.maxProjectionMetres)-(dr.projectedMetres||0));
      var duration=until-dr.gpsTimestamp,cap=dr.projectionMaxMetres||gpsPolicy.maxProjectionMetres;
      var requested=Math.max(0,roadProjectionMetres(dr.velocidade*dr.decelFactor,now-dr.gpsTimestamp,duration,Infinity)
        -roadProjectionMetres(dr.velocidade*dr.decelFactor,from-dr.gpsTimestamp,duration,Infinity));
      if(dr.visualAhead)requested*=dr.reconcileFactor;
      if(dr.zeroDecayMs)requested*=Math.max(0,1-(now-dr.gpsTimestamp)/dr.zeroDecayMs);
      // Spatial confidence spends the actual ledger, never an unrendered arrival delay.
      var taper=Math.min(50,cap),free=Math.max(0,remaining-taper);
      var metres=requested<=free?requested:free+Math.min(remaining,taper)*(1-Math.exp(-(requested-free)/Math.max(1,taper)));
      dr.projectedMetres=(dr.projectedMetres||0)+metres;
      var step=metres/(dr.routeMetres||dr.comprimentoGraus*111000);
      dr.posicaoNaRota=Math.min(1,dr.posicaoNaRota+step);
      if(motionTraceOrders.length&&dr.backendUnified&&((dr.projectedMetres||0)>=dr.projectionMaxMetres||dr.posicaoNaRota>=1))traceHybridMotion(key,dr.tracePosition||{},dr,'frozen',true,'stop');
      var coord=interpolarNaRota(dr.lineCoords,dr.posicaoNaRota);
      if(coord){dr.marker.setLngLat([coord[1],coord[0]]);roadMovement.positionWrites++;
        var h=headingNaRota(dr.lineCoords,dr.posicaoNaRota);
        if(typeof h==='number')updateRoadHeading(key,dr.marker,h);}
    });
    if(movementDiagnostics){window.__r28WebPerformance=window.__r28WebPerformance||{ticks:0,maxTickMs:0};window.__r28WebPerformance.ticks++;window.__r28WebPerformance.maxTickMs=Math.max(window.__r28WebPerformance.maxTickMs,performance.now()-tickStarted);}
    reportRoadMovement(now);
    var anyActive=Object.keys(drState).some(function(key){return drVehicleActive(key,drState[key],now)});
    if(!anyActive){
      clearInterval(drInterval);drInterval=null;scheduleDrWake(now);
    }
  },100);
}

var routeMetricsCache=new WeakMap();
function routeMetrics(coords){
  var cached=routeMetricsCache.get(coords);if(cached)return cached;
  var total=0,cumulative=[0];
  for(var i=1;i<coords.length;i++){
    total+=Math.hypot(coords[i][0]-coords[i-1][0],coords[i][1]-coords[i-1][1]);cumulative.push(total);
  }
  cached={total:total,cumulative:cumulative};routeMetricsCache.set(coords,cached);return cached;
}
function interpolarNaRota(coords,pos){
  if(!coords||coords.length===0)return null;
  if(pos<=0)return coords[0];if(pos>=1)return coords[coords.length-1];
  var metric=routeMetrics(coords),target=pos*metric.total,low=1,high=coords.length-1;
  while(low<high){var mid=(low+high)>>1;if(metric.cumulative[mid]<target)low=mid+1;else high=mid;}
  var length=metric.cumulative[low]-metric.cumulative[low-1];
  var t=length?(target-metric.cumulative[low-1])/length:0;
  return [coords[low-1][0]+(coords[low][0]-coords[low-1][0])*t,coords[low-1][1]+(coords[low][1]-coords[low-1][1])*t];
}

function headingNaRota(coords,pos){
  if(!coords||coords.length<2||pos===null||pos===undefined)return null;
  var delta=0.0015;
  var p1=interpolarNaRota(coords,Math.max(0,pos-delta));
  var p2=interpolarNaRota(coords,Math.min(1,pos+delta));
  if(!p1||!p2)return null;
  return calcHeading({lat:p1[0],lng:p1[1]},{lat:p2[0],lng:p2[1]});
}

// internalMove so vale durante a chamada sincrona: o movestart da animacao
// disparada aqui e ignorado, mas um gesto do usuario durante o voo (async)
// precisa ser processado e assumir a camera.
function runInternal(fn,context){internalMove=true;try{fn()}finally{internalMove=false}}

function parseNum(v){
  if(typeof v==='number')return isFinite(v)?v:null;
  if(typeof v==='string'){var n=Number(v.replace(',','.').trim());return isFinite(n)?n:null}
  return null;
}

function normHeading(v){
  var h=parseNum(v);if(h===null||h<0)return null;
  var n=h%360;return n<0?n+360:n;
}

function calcHeading(from,to){
  if(!from||!to)return null;
  if(Math.abs(from.lat-to.lat)<1e-5&&Math.abs(from.lng-to.lng)<1e-5)return null;
  var r=Math.PI/180,lat1=from.lat*r,lat2=to.lat*r,dLon=(to.lng-from.lng)*r;
  var y=Math.sin(dLon)*Math.cos(lat2);
  var x=Math.cos(lat1)*Math.sin(lat2)-Math.sin(lat1)*Math.cos(lat2)*Math.cos(dLon);
  return(Math.atan2(y,x)*180/Math.PI+360)%360;
}

function distanceMeters(a,b){
  var r=111320;
  var avgLat=(a.lat+b.lat)*0.5*Math.PI/180;
  var dx=(a.lng-b.lng)*Math.cos(avgLat);
  var dy=(a.lat-b.lat);
  return Math.sqrt(dx*dx+dy*dy)*r;
}

function safeId(v){
  return String(v).replace(/[^a-zA-Z0-9_-]/g,'_');
}

function stopAnim(key){if(animFrames[key]){cancelAnimationFrame(animFrames[key]);delete animFrames[key]}}

function animateTo(key,marker,dest,ms,routeFrom,routeTo){
  stopAnim(key);
  // Fora de foco nao anima: posiciona direto e o proximo update reconcilia.
  if(!mapaAtivo){marker.setLngLat([dest.lng,dest.lat]);return}
  if(drState[key]){drState[key].animationPosition=routeFrom!=null?routeFrom:null;drState[key].forwardDurationMs=ms;}
  var start=marker.getLngLat();
  var dx=start.lng-dest.lng,dy=start.lat-dest.lat;
  if(Math.sqrt(dx*dx+dy*dy)<0.000005){marker.setLngLat([dest.lng,dest.lat]);return}
  // Saltos incompatíveis com movimento contínuo devem corrigir posição, não
  // atravessar visualmente bairros inteiros entre duas amostras.
  if(routeFrom==null&&distanceMeters({lat:start.lat,lng:start.lng},dest)>1500){marker.setLngLat([dest.lng,dest.lat]);return}
  var t0=performance.now();
  function step(ts){
    var p=Math.max(0,Math.min((performance.now()-t0)/ms,1));
    var eased=routeFrom!=null&&routeTo!=null?p+.5*p*(1-p)*(2*p-1):p*p*(3-2*p);
    var lat=start.lat+(dest.lat-start.lat)*eased;
    var lng=start.lng+(dest.lng-start.lng)*eased;
    var dr=drState[key];
    if(dr&&routeFrom!=null&&routeTo!=null&&dr.lineCoords){
      dr.animationPosition=routeFrom+(routeTo-routeFrom)*eased;
      var coord=interpolarNaRota(dr.lineCoords,dr.animationPosition);lat=coord[0];lng=coord[1];
      var targetPosition=dr.posicaoNaRota;dr.posicaoNaRota=dr.animationPosition;
      updateRoadHeading(key,marker,headingNaRota(dr.lineCoords,dr.animationPosition));dr.posicaoNaRota=targetPosition;
    }
    marker.setLngLat([lng,lat]);
    if(dr)roadMovement.positionWrites++;
    if(p<1)animFrames[key]=requestAnimationFrame(step);else delete animFrames[key];
  }
  animFrames[key]=requestAnimationFrame(step);
}

// ── busIcon: gera o elemento DOM do marcador de veículo ──────────────────────
function busIcon(color,heading,modal){
  var el=document.createElement('div');
  var isTrain=(modal||'').toLowerCase()==='trem';
  var isBrt=(modal||'').toLowerCase()==='brt';
  el.className='bus-marker'+(isTrain?' train-marker':'')+(isBrt?' brt-marker':'');
  applyVehiclePresentation(el,color,modal);
  setHeading({getElement:function(){return el}},heading);
  return el;
}

function stopIcon(color,modal){
  var el=document.createElement('div');
  var isTrain=(modal||'').toLowerCase()==='trem';
  el.className='stop-marker'+(isTrain?' stop-train':'');
  el.innerHTML='<div class="stop-pin" style="--stop-color:'+color+'"><div class="stop-core"></div></div>';
  return el;
}

function stopKeyFromParada(p,lat,lng){
  if(p&&p.paradaId!=null)return String(p.paradaId);
  if(lat!=null&&lng!=null){
    return Math.round(lat*1e5)+'_'+Math.round(lng*1e5);
  }
  if(p&&p.nome)return safeId(p.nome);
  return null;
}

function hashString(s){
  var h=2166136261;
  for(var i=0;i<s.length;i++){
    h^=s.charCodeAt(i);
    h+= (h<<1) + (h<<4) + (h<<7) + (h<<8) + (h<<24);
  }
  return h>>>0;
}

function stopThinningFactor(zoom,modal){
  if((modal||'').toLowerCase()==='trem'){
    if(zoom>=15)return 1;
    if(zoom>=14)return 2;
    if(zoom>=13)return 3;
    return 9999;
  }
  if(zoom>=15)return 1;
  if(zoom>=14)return 2;
  if(zoom>=13)return 3;
  if(zoom>=12)return 4;
  return 6;
}

function stopOpacityForZoom(zoom,modal){
  if((modal||'').toLowerCase()==='trem'){
    if(zoom>=15)return 0.95;
    if(zoom>=14)return 0.72;
    if(zoom>=13)return 0.5;
    return 0.0;
  }
  if(zoom>=15)return 0.75;
  if(zoom>=14)return 0.6;
  if(zoom>=13)return 0.45;
  if(zoom>=12)return 0.2;
  return 0.0;
}

function stopScaleForZoom(zoom,modal){
  if((modal||'').toLowerCase()==='trem'){
    if(zoom>=15)return 1.28;
    if(zoom>=14)return 1.1;
    if(zoom>=13)return 0.9;
    return 0.65;
  }
  if(zoom>=15)return 1;
  if(zoom>=14)return 0.9;
  if(zoom>=13)return 0.82;
  if(zoom>=12)return 0.75;
  return 0.65;
}

function applyStopStyle(el,zoom,modal){
  if(!el)return;
  el.style.setProperty('--stop-opacity',String(stopOpacityForZoom(zoom,modal)));
  el.style.setProperty('--stop-scale',String(stopScaleForZoom(zoom,modal)));
}

function poiIcon(iconName,color){
  var icon=iconName||'map-pin';
  var el=document.createElement('div');
  el.className='poi-marker';
  el.style.setProperty('--c',color);
  el.innerHTML='<i data-lucide="'+icon+'"></i>';
  return el;
}

function userIcon(){
  var el=document.createElement('div');
  el.className='user-container';
  el.innerHTML='<div class="user-arrow"></div><div class="user-dot"></div>';
  return el;
}

function setHeading(marker,heading){
  if(typeof heading!=='number'||!isFinite(heading))return;
  var el=marker.getElement();if(!el)return;
  el.setAttribute('data-direction-known','true');
  var inner=el.querySelector('.bus-inner');
  var bearing=(map&&map.getBearing)?map.getBearing():0;
  var adjusted=heading-bearing;
  if(inner){
    var previous=parseFloat(inner.getAttribute('data-heading-adjusted'));
    if(isFinite(previous)){
      while(adjusted-previous>180)adjusted-=360;
      while(adjusted-previous< -180)adjusted+=360;
    }
    inner.setAttribute('data-heading-adjusted',String(adjusted));
    inner.style.setProperty('--h',adjusted+'deg');
  }
}

function refreshVehicleHeadings(){
  Object.keys(vehicleMarkers).forEach(function(k){
    var h=vehicleHeadings[k];
    if(typeof h==='number')setHeading(vehicleMarkers[k],h);
  });
  Object.keys(railMarkers).forEach(function(k){
    var h=railHeadings[k];
    if(typeof h==='number')setHeading(railMarkers[k],h);
  });
}

function fmtTs(v){
  var ms=parseNum(v);if(!ms)return null;
  if(ms<1e12)ms*=1000;
  var d=new Date(ms);return isNaN(d.getTime())?null:d.toLocaleString('pt-BR');
}

function formatElapsed(ts){
  var diff=Math.max(0,Math.floor((Date.now()-ts)/1000));
  var m=Math.floor(diff/60);
  var s=diff%60;
  if(m>0)return m+' min '+s+' s';
  return s+' s';
}

function updateTimeAgo(){
  var els=document.querySelectorAll('.ts-ago');
  for(var i=0;i<els.length;i++){
    var el=els[i];
    var ts=Number(el.getAttribute('data-ts'));
    if(!ts)continue;
    var elapsed=formatElapsed(ts);if(el.textContent!==elapsed)el.textContent=elapsed;
    var root=el.closest&&el.closest('.popup-card');
    if(root){
      var age=Date.now()-ts,warning=root.querySelector('.gps-warning');
      if(warning){var warningText=age>=gpsPolicy.attenuatedMs?'\u00daltima posi\u00e7\u00e3o conhecida':age>=gpsPolicy.delayedMs?'GPS atrasado':'';if(warning.textContent!==warningText)warning.textContent=warningText}
      var freshness=root.querySelector('.gps-freshness');
      if(freshness){
        var d=drState[freshness.getAttribute('data-key')],uncertain=freshness.getAttribute('data-uncertain')==='true'||d&&d.visualUncertain;
        var unknown=freshness.getAttribute('data-route-unknown')==='true';
        var q=gpsFreshness(ts,Date.now(),uncertain||unknown),estimated=d&&(d.projectedMetres>1||d.visualAhead);
        var description='Frescor temporal do GPS: '+q.label+(uncertain?' \u00b7 Localiza\u00e7\u00e3o incerta':'')+(unknown?' \u00b7 Trajeto n\u00e3o confirmado':'')+(estimated?' \u00b7 Posi\u00e7\u00e3o estimada':'')+'. '+gpsFreshnessHelp;
        if(freshness.style&&freshness.style.color!==q.color)freshness.style.color=q.color;
        if(freshness.setAttribute){freshness.setAttribute('aria-label',description);freshness.setAttribute('title',description);}
        var help=freshness.querySelector('.gps-freshness-help');if(help&&freshness.open)help.innerHTML=gpsFreshnessPanel(q,ts,uncertain||unknown);
        if(freshness.getAttribute('data-icon')!==q.icon){freshness.querySelector('summary').innerHTML=gpsSignalHtml(q.icon);if(freshness.setAttribute)freshness.setAttribute('data-icon',q.icon);refreshIcons();}
      }
      var speed=root.querySelector('[data-speed-label]');
      if(speed&&age>=gpsPolicy.currentSpeedMs){var speedText='\u00daltima velocidade'+(speed.getAttribute&&speed.getAttribute('data-speed-estimated')==='true'?' estimada':'');if(speed.textContent!==speedText)speed.textContent=speedText}
    }
  }
  Object.keys(physicalMarkers).forEach(function(key){
    var marker=physicalMarkers[key];if(!Number.isFinite(marker._physicalAt))return;
    if(Date.now()-marker._physicalAt>gpsPolicy.publicMs){if(marker._physicalPopup)marker._physicalPopup.remove();marker.remove();delete physicalMarkers[key];if(tutorialNativeHighlight())tutorialSchedule();}
    else{var physicalOpacity=gpsMarkerOpacity(marker._physicalAt);if(marker._opacity!==physicalOpacity){marker._opacity=physicalOpacity;marker.getElement().style.opacity=physicalOpacity}}
  });
}

function refreshIcons(){
  if(window.lucide&&window.lucide.createIcons){
    window.lucide.createIcons();
  }
}

function toggleDetails(btn,event){
  if(event)event.stopPropagation();
  if(!btn)return;
  var id=btn.getAttribute('data-target');
  if(!id)return;
  var el=document.getElementById(id);
  if(!el)return;
  var open=el.classList.contains('open');
  var label=btn.querySelector('.toggle-label');
  if(open){
    el.classList.remove('open');
    btn.classList.remove('open');
    if(label)label.textContent='Mais detalhes';
  }else{
    el.classList.add('open');
    btn.classList.add('open');
    if(label)label.textContent='Menos detalhes';
  }
}

function resetPopupDetails(popup){
  var root=(popup.getElement&&popup.getElement())||popup.roadElement;
  if(!root)return;
  var freshness=root.querySelector('.gps-freshness');if(freshness)freshness.open=false;
  var details=root.querySelector('.popup-details'),btn=root.querySelector('.popup-toggle');
  if(details)details.classList.remove('open');
  if(btn){btn.classList.remove('open');var label=btn.querySelector('.toggle-label');if(label)label.textContent='Mais detalhes';}
  popup.roadElement=null;
}

function setPopupHTMLPreservingDetails(popup,html){
  // Age has its own clock. Do not rebuild the card under an Android touch.
  if(popup.isOpen&&!popup.isOpen())resetPopupDetails(popup);
  var signature=html.replace(/(<span class="ts-ago"[^>]*>)[^<]*/g,'$1');
  if(popup.roadSignature===signature)return;
  var root=popup.getElement&&popup.getElement();
  if(root&&root.querySelector('.popup-card')){
    popup.roadElement=root;
    var next=document.createElement('div');next.innerHTML=html;
    var card=root.querySelector('.popup-card'),nextCard=next.querySelector('.popup-card');
    if(card&&nextCard)card.setAttribute('data-empty-details',nextCard.getAttribute('data-empty-details')||'false');
    // Keep details/summary mounted so its open state and keyboard focus survive refreshes.
    var freshness=root.querySelector('.gps-freshness'),nextFreshness=next.querySelector('.gps-freshness');
    if(freshness&&nextFreshness){
      ['data-key','data-uncertain','data-route-unknown','aria-label','title','style'].forEach(function(name){freshness.setAttribute(name,nextFreshness.getAttribute(name)||'');});
    }
    var sections=freshness&&nextFreshness?['.popup-indicator','.popup-title','.popup-vehicle','.popup-sub','.popup-meta','.popup-stats']:['.popup-header','.popup-meta','.popup-stats'];
    sections.forEach(function(selector){
      var current=root.querySelector(selector),replacement=next.querySelector(selector);
      if(current&&replacement&&current.innerHTML!==replacement.innerHTML)current.innerHTML=replacement.innerHTML;
      if(current&&replacement&&selector==='.popup-vehicle')current.setAttribute('style',replacement.getAttribute('style')||'');
    });
  }else {
    // Fallback/rail DOM replacement must preserve this open popup's expansion.
    var expanded=popup.isOpen&&popup.isOpen()&&root&&root.querySelector('.popup-details.open');
    if(expanded)html=html.replace('class="popup-details"','class="popup-details open"')
      .replace('class="popup-toggle"','class="popup-toggle open"')
      .replace('<span class="toggle-label">Mais detalhes</span>','<span class="toggle-label">Menos detalhes</span>');
    popup.setHTML(html);
  }
  popup.roadSignature=signature;
}

function modalIconSvg(modal){
  var m=(modal||'onibus').toLowerCase();
  if(m==='trem'||m==='metro'){
    return '<i data-lucide="train" class="modal-icon"></i>';
  }
  return '<i data-lucide="bus" class="modal-icon"></i>';
}

function buildPopup(linha,p,vid,heading){
  var speed=parseNum(p.backendUnified?(p.velocidade!=null?p.velocidade:p.lastObservedSpeedKmh):(p.velocidadeMedia!=null?p.velocidadeMedia:p.velocidade));
  var estimatedSpeed=p.backendUnified&&p.estimatedSpeedKmh!=null;if(estimatedSpeed)speed=parseNum(p.estimatedSpeedKmh);
  var tsRaw=parseNum(p.timestamp);
  if(tsRaw&&tsRaw<1e12)tsRaw*=1000;
  var tsMs=tsRaw||null;
  var sentido=null;
  if(p.sentidoNome)sentido=p.sentidoNome;
  if(!sentido&&p.padraoVersaoId&&linha&&linha.itinerarioSentidoMap&&linha.itinerarioSentidoMap[p.padraoVersaoId]){
    sentido=linha.itinerarioSentidoMap[p.padraoVersaoId];
  }
  if(!sentido&&p.padraoVersaoId&&linha&&linha.itinerarioSegmentoMap){
    var segIdx=linha.itinerarioSegmentoMap[p.padraoVersaoId];
    if(segIdx===0)sentido='Sentido 1';
    else if(segIdx===1)sentido='Sentido 2';
  }
  if(sentido&&linha&&linha.nome&&sentido===linha.nome)sentido=null;
  if(!p.backendUnified&&!sentido&&linha&&linha.modoSentido){
    if(linha.modoSentido==='ida')sentido='Sentido 1';
    else if(linha.modoSentido==='volta')sentido='Sentido 2';
    else if(linha.modoSentido==='ambos')sentido='Todos os sentidos';
  }
  if(sentido&&(p.directionConfidence==='origin'||p.contextConfidence&&p.contextConfidence!=='confirmed'))sentido+=' (estimado)';
  var sentidoLabel=sentido||'-';
  var color=linha.cor||null;
  var corFinal=color||'#2196F3';
  var headingDeg=typeof heading==='number'?heading:0;
  var popupId='popup_'+safeId(linha.nome+'_'+vid);
  var detailsId=popupId+'_details';
  var tempoHtml=tsMs?('<span class="ts-ago" data-ts="'+tsMs+'">'+formatElapsed(tsMs)+'</span>'):'-';
  var ordemRaw=p.ordem!=null?p.ordem:(p.id!=null?p.id:(p.codigo!=null?p.codigo:null));
  var ordemLabel=ordemRaw!=null?String(ordemRaw):'-';
  var speedHtml=speed!==null?Math.round(speed)+' km/h':'-';
  var prox=p.proximaParadaNome?p.proximaParadaNome:'-';
  if(p.proximaParadaNome&&p.contextConfidence&&p.contextConfidence!=='confirmed')prox+=' (prov\u00e1vel)';
  var dist=p.distanciaProximaParadaMetros!=null?Math.round(p.distanciaProximaParadaMetros)+' m':'-';
  var iconSvg=modalIconSvg(linha.modal);
  var roadStats='';
  if(p.backendUnified&&movementDiagnostics&&window.__r28Debug===true){
    roadStats+='<div class="popup-stat"><div class="popup-stat-label">Fonte GPS: '+escapeHtml(p.unifiedSource||'-')+'</div></div>';
    var contextLabel=p.contextConfidence==='confirmed'?'Viagem confirmada':p.contextConfidence==='retained'?'Contexto GTFS recente; viagem sem confirma\u00e7\u00e3o atual':p.contextConfidence==='inferred'?'Sentido estimado por deslocamento':null;
    if(contextLabel)roadStats+='<div class="popup-stat"><div class="popup-stat-label">'+contextLabel+'</div></div>';
  }
  if(speed!==null)roadStats+='<div class="popup-stat" data-live-speed="true"><i data-lucide="gauge"></i><div class="popup-stat-value">'+speedHtml+'</div><div class="popup-stat-label" data-speed-label="true" data-speed-estimated="'+(estimatedSpeed?'true':'false')+'">'+(p.backendUnified&&(p.velocidade==null||Date.now()-(p.speedObservedAt||tsMs)>=gpsPolicy.currentSpeedMs)?'\u00daltima velocidade':'Velocidade')+(estimatedSpeed?' estimada':'')+'</div></div>';
  if(p.distanciaProximaParadaMetros!=null)roadStats+='<div class="popup-stat"><i data-lucide="map-pin"></i><div class="popup-stat-value">'+dist+'</div><div class="popup-stat-label">Distância</div></div>';
  if(p.proximaParadaNome)roadStats+='<div class="popup-stat" data-field="next-stop"><i data-lucide="bus-front"></i><div class="popup-stat-value">'+escapeHtml(prox)+'</div><div class="popup-stat-label">Próxima parada</div></div>';
  if(p.physicalOnly&&movementDiagnostics&&window.__r28Debug===true)roadStats+='<div class="popup-stat"><div class="popup-stat-label">Viagem não confirmada</div></div>';
  var motionKey=linha.modal+':'+linha.nome+':'+vid,dr=drState[motionKey];
  var freshness=gpsFreshness(tsMs==null?NaN:tsMs,Date.now(),!!p.locationUncertain||!!p.physicalOnly||!!(dr&&dr.visualUncertain));
  var spatialUncertain=!!p.locationUncertain||!!(dr&&dr.visualUncertain);
  var freshnessText='Frescor temporal do GPS: '+freshness.label+(p.physicalOnly?' \u00b7 Trajeto n\u00e3o confirmado':'')+(spatialUncertain?' \u00b7 Localiza\u00e7\u00e3o incerta':'')+(dr&&(dr.projectedMetres>1||dr.visualAhead)?' \u00b7 Posi\u00e7\u00e3o estimada':'')+'. '+gpsFreshnessHelp;
  var freshnessHtml='<details class="gps-freshness" data-key="'+escapeHtml(motionKey)+'" data-uncertain="'+!!p.locationUncertain+'" data-route-unknown="'+!!p.physicalOnly+'" data-icon="'+freshness.icon+'" aria-label="'+escapeHtml(freshnessText)+'" title="'+escapeHtml(freshnessText)+'" style="color:'+freshness.color+'"><summary aria-label="Explicar frescor GPS">'+gpsSignalHtml(freshness.icon)+'</summary><div class="gps-freshness-help">'+gpsFreshnessPanel(freshness,p.timestamp,spatialUncertain)+'</div></details>';
  var html='<div class="popup-card" data-road="true" data-empty-details="'+(!roadStats)+'" id="'+popupId+'">';
  html+='<div class="popup-header">';
  html+='<div class="popup-indicator" style="--c:'+corFinal+'">'+iconSvg+'</div>';
  html+='<div class="popup-main">';
  html+='<div class="popup-title-row"><div class="popup-title">'+escapeHtml(linha.nome)+'</div><span class="popup-vehicle" style="--c:'+corFinal+'">'+escapeHtml(ordemLabel)+'</span>'+freshnessHtml+'</div>';
  html+='<div class="popup-sub">'+escapeHtml(sentido ? 'Sentido: '+sentido : 'Sentido desconhecido')+'</div>';
  html+='</div>';
  html+='</div>';
  html+='<div class="popup-meta"><span class="popup-status" data-stale="'+(p.locationUncertain||p.physicalOnly?'true':'false')+'" style="'+(p.locationUncertain||p.physicalOnly?'color:#b7791f':'')+'">'+escapeHtml(passengerStatusLabel(p.presencaRotulo||'Ao vivo'))+'</span><span class="popup-time">GPS há '+tempoHtml+'</span><span class="gps-warning">'+escapeHtml(p.gpsWarning||'')+'</span></div>';
  html+='<div class="popup-toggle" data-target="'+detailsId+'" onclick="toggleDetails(this,event)">'+
        '<span class="toggle-label">Mais detalhes</span><span class="toggle-chevron"></span></div>';
  html+='<div class="popup-details" id="'+detailsId+'">';
  html+='<div class="popup-stats">'+roadStats+'</div>';
  html+='</div>';
  html+='</div>';
  return html;
}

function buildStopPopup(parada,modal){
  var nome=(parada&&parada.nome)?parada.nome:'Parada';
  var ordem='Ponto de embarque';
  var html='<div class="stop-popup"><div class="stop-popup-icon"><i data-lucide="'+((modal||'').toLowerCase()==='trem'?'train-front':'bus-front')+'"></i></div><div class="stop-popup-copy">';
  html+='<div class="stop-title">'+escapeHtml(nome)+'</div>';
  if(ordem)html+='<div class="stop-sub">'+escapeHtml(ordem)+'</div>';
  html+='</div><div class="stop-chevron">›</div></div>';
  return html;
}

function emptyGeo(){
  return{type:'FeatureCollection',features:[]};
}

function ensureLayers(){
  if(!map)return;
  if(!map.getSource(trafficSourceId)){
    map.addSource(trafficSourceId,{type:'raster',tiles:['https://mt0.google.com/vt?lyrs=traffic&x={x}&y={y}&z={z}'],tileSize:256});
    map.addLayer({id:trafficLayerId,type:'raster',source:trafficSourceId,paint:{'raster-opacity':0.9},layout:{'visibility':'none'}});
  }
  if(!map.getSource(linesSourceId)){
    map.addSource(linesSourceId,{type:'geojson',data:emptyGeo()});
    map.addLayer({id:linesSolidLayerId,type:'line',source:linesSourceId,filter:['==',['get','dash'],0],paint:{'line-color':['get','color'],'line-width':['get','width'],'line-opacity':0.65}});
    map.addLayer({id:linesDashLayerId,type:'line',source:linesSourceId,filter:['==',['get','dash'],1],paint:{'line-color':['get','color'],'line-width':['get','width'],'line-opacity':0.9,'line-blur':0.2,'line-dasharray':[2.2,1.4]}});
  }
  if(!map.getSource(poiLineSourceId)){
    map.addSource(poiLineSourceId,{type:'geojson',data:emptyGeo()});
    map.addLayer({id:poiLineLayerId,type:'line',source:poiLineSourceId,paint:{'line-color':['get','color'],'line-width':2,'line-opacity':0.9,'line-dasharray':[6,6]}});
  }
}

// Destaque da regiao metropolitana do Rio sem travar a navegacao: uma
// mascara cinza cobre tudo fora do contorno aproximado da regiao e o
// contorno marca a area atendida. Dentro, a leitura fica intacta; fora,
// o mapa continua navegavel, so perde o foco. A mascara entra abaixo
// das linhas do app e acima do estilo base (rotulos de fora apagam
// junto). Opacidade cai com o zoom para explorar fora seguir legivel.
var contornoRio=[[-44.08,-22.92],[-44.02,-22.72],[-43.88,-22.58],[-43.62,-22.5],[-43.38,-22.42],[-43.12,-22.5],[-42.92,-22.42],[-42.68,-22.52],[-42.52,-22.72],[-42.68,-22.95],[-42.95,-23.02],[-43.12,-22.96],[-43.22,-23.02],[-43.48,-23.04],[-43.68,-23.06],[-43.8,-22.98],[-43.95,-22.94],[-44.08,-22.92]];
function pinturaDestaqueRio(){
  return isDark
    ? {mascara:'#0f172a',opacidade:['interpolate',['linear'],['zoom'],8,0.55,12,0.45,16,0.32],contorno:'#FFC107',contornoOpacidade:0.45}
    : {mascara:'#64748b',opacidade:['interpolate',['linear'],['zoom'],8,0.42,12,0.34,16,0.22],contorno:'#b45309',contornoOpacidade:0.5};
}
function aplicarPinturaDestaqueRio(){
  if(!map||!map.getLayer||!map.setPaintProperty)return;
  var pintura=pinturaDestaqueRio();
  if(map.getLayer('rio-mascara')){
    map.setPaintProperty('rio-mascara','fill-color',pintura.mascara);
    map.setPaintProperty('rio-mascara','fill-opacity',pintura.opacidade);
  }
  if(map.getLayer('rio-contorno')){
    map.setPaintProperty('rio-contorno','line-color',pintura.contorno);
    map.setPaintProperty('rio-contorno','line-opacity',pintura.contornoOpacidade);
  }
}
function ensureDestaqueRio(){
  if(!map||!map.getSource||!map.addSource||!map.addLayer)return;
  if(!map.getSource('rio-destaque')){
    map.addSource('rio-destaque',{type:'geojson',data:{type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[
      [[-180,-85],[180,-85],[180,85],[-180,85],[-180,-85]],
      contornoRio
    ]}}});
  }
  var pintura=pinturaDestaqueRio();
  var antesDasLinhas=map.getLayer&&map.getLayer(linesSolidLayerId)?linesSolidLayerId:undefined;
  if(!map.getLayer('rio-mascara')){
    map.addLayer({id:'rio-mascara',type:'fill',source:'rio-destaque',paint:{'fill-color':pintura.mascara,'fill-opacity':pintura.opacidade}},antesDasLinhas);
  }
  if(!map.getLayer('rio-contorno')){
    map.addLayer({id:'rio-contorno',type:'line',source:'rio-destaque',paint:{
      'line-color':pintura.contorno,
      'line-opacity':pintura.contornoOpacidade,
      'line-width':['interpolate',['linear'],['zoom'],8,1,14,2]
    }},antesDasLinhas);
  }
}

function ensureCamadasExtras(){
  ensureLayers();
  if(!map)return;
  ensureDestaqueRio();
  if(!map.getSource('rail-vehicles'))map.addSource('rail-vehicles',{type:'geojson',data:emptyGeo()});
  if(!map.getLayer('rail-vehicles-layer'))map.addLayer({id:'rail-vehicles-layer',type:'circle',source:'rail-vehicles',paint:{
    'circle-radius':16,'circle-opacity':0
  }});
  if(!map.getSource('user-accuracy'))map.addSource('user-accuracy',{type:'geojson',data:emptyGeo()});
  if(!map.getLayer('user-accuracy-layer'))map.addLayer({id:'user-accuracy-layer',type:'fill',source:'user-accuracy',paint:{'fill-color':'#2196F3','fill-opacity':0.12}});
}

// Depois do setStyle (troca claro/escuro), recria sources/layers do app e
// reaplica os ultimos dados. Nao mexe em markers nem no indicador do usuario.
function restaurarCamadas(){
  if(!map||!mapReady)return;
  ensureCamadasExtras();
  setLinesData(lastLineFeatures);
  if(lastPoiLine)setPoiLine(lastPoiLine.coords,lastPoiLine.color);
  setTraffic(trafficVisivel);
  setLineOpacity(isDark);
  if(lastAccuracy)desenharPrecisaoUsuario(lastAccuracy.lat,lastAccuracy.lng,lastAccuracy.accuracy);
  if(Object.keys(railRuns).length){updateRailVehicles(Date.now());startRailAnimation()}
  aplicarPersonalizacaoMapa();
}

function setLinesData(features){
  lastLineFeatures=features||[];
  var src=map&&map.getSource(linesSourceId);
  if(src&&src.setData){
    src.setData({type:'FeatureCollection',features:lastLineFeatures});
  }
}

function setPoiLine(coords,color){
  lastPoiLine=coords&&coords.length>=2?{coords:coords,color:color}:null;
  var src=map&&map.getSource(poiLineSourceId);
  if(!src||!src.setData)return;
  if(!lastPoiLine){
    src.setData(emptyGeo());
    return;
  }
  src.setData({
    type:'FeatureCollection',
    features:[{type:'Feature',geometry:{type:'LineString',coordinates:coords},properties:{color:color}}]
  });
}

function stopSignature(linhas,darkMode){
  var parts=[darkMode?'d1':'d0'];
  if(!Array.isArray(linhas))return parts.join('|');
  for(var i=0;i<linhas.length;i++){
    var l=linhas[i];
    if(!l||!l.mostrarParadas||!Array.isArray(l.paradas))continue;
    parts.push((l.nome||'')+':'+l.paradas.length+':'+(l.cor||''));
  }
  return parts.join('|');
}

function rebuildStopCache(linhas,darkMode){
  var list=[];
  var seen={};
  if(!Array.isArray(linhas)){
    stopCache=list;
    return;
  }
  for(var i=0;i<linhas.length;i++){
    var l=linhas[i];
    if(!l||!l.mostrarParadas||!Array.isArray(l.paradas))continue;
    var color=l.cor||(darkMode?'#4FC3F7':'#2196F3');
    for(var j=0;j<l.paradas.length;j++){
      var p=l.paradas[j];
      var lat=parseNum(p.latitude),lng=parseNum(p.longitude);
      if(lat===null||lng===null)continue;
      var key=stopKeyFromParada(p,lat,lng);
      if(!key||seen[key])continue;
      seen[key]=true;
      list.push({key:key,parada:p,lat:lat,lng:lng,color:color,modal:l.modal||'onibus'});
    }
  }
  stopCache=list;
}

function updateStopMarkers(){
  if(!map)return;
  if(!stopCache||stopCache.length===0){
    if(Object.keys(stopMarkersByKey).length>0)clearStops();
    return;
  }
  var bounds=map.getBounds();
  var zoom=map.getZoom();
  var thinFactors={};
  var visible={};

  function inBounds(lat,lng){
    if(!bounds||!bounds.contains)return true;
    return bounds.contains([lng,lat]);
  }

  function ensureStopMarker(stop){
    var key='s:'+stop.key;
    var existing=stopMarkersByKey[key];
    if(existing&&existing.marker){
      existing.marker.setLngLat([stop.lng,stop.lat]);
      if(existing.el)applyStopStyle(existing.el,zoom,stop.modal);
      visible[key]=true;
      return;
    }
    var el=stopIcon(stop.color,stop.modal);
    applyStopStyle(el,zoom,stop.modal);
    var marker=new maplibregl.Marker({element:el,anchor:'center'}).setLngLat([stop.lng,stop.lat]);
    var popup=new maplibregl.Popup({offset:16,closeButton:false}).setHTML(buildStopPopup(stop.parada,stop.modal));
    if(popup.on)popup.on('open',refreshIcons);
    marker.setPopup(popup);
    el.addEventListener('click',function(){
      if(window.ReactNativeWebView&&window.ReactNativeWebView.postMessage){
        window.ReactNativeWebView.postMessage(JSON.stringify({type:'stop_click',parada:stop.parada}));
      }
    });
    marker.addTo(map);
    stopMarkersByKey[key]={marker:marker,el:el,isCluster:false};
    if(tutorialNativeHighlight()&&tutorialRequest.kind==='stop')tutorialSchedule();
    visible[key]=true;
  }

  for(var j=0;j<stopCache.length;j++){
    var s2=stopCache[j];
    if(!inBounds(s2.lat,s2.lng))continue;
    var tf=thinFactors[s2.modal];
    if(tf==null){tf=stopThinningFactor(zoom,s2.modal);thinFactors[s2.modal]=tf;}
    if(tf>1){
      var h=hashString(String(s2.key));
      if(h%tf!==0&&!(tutorialRequest&&tutorialRequest.kind==='stop'&&tutorialVehicleId==='stop:'+s2.key))continue;
    }
    ensureStopMarker(s2);
  }

  Object.keys(stopMarkersByKey).forEach(function(k){
    if(!visible[k]){
      stopMarkersByKey[k].marker.remove();
      delete stopMarkersByKey[k];
      if(tutorialNativeHighlight()&&tutorialRequest.kind==='stop')tutorialSchedule();
    }
  });
}

function clearStops(){
  Object.keys(stopMarkersByKey).forEach(function(k){
    stopMarkersByKey[k].marker.remove();
    delete stopMarkersByKey[k];
      if(tutorialNativeHighlight()&&tutorialRequest.kind==='stop')tutorialSchedule();
  });
}

function clearVehicles(){
  Object.keys(vehicleMarkers).forEach(function(k){
    stopAnim(k);
    vehicleMarkers[k].remove();
    if(vehiclePopups[k])vehiclePopups[k].remove();
    delete vehicleMarkers[k];delete vehicleHeadings[k];delete drState[k];delete vehiclePopups[k];
  });
}

function clearPoi(){
  if(poiMarker){poiMarker.remove();poiMarker=null;}
  if(poiDistanceMarker){poiDistanceMarker.remove();poiDistanceMarker=null;}
  setPoiLine(null,null);
}

function showPoi(payload){
  if(!payload||!payload.poi||!map)return;
  clearPoi();
  var poi=payload.poi;
  var parada=payload.parada||null;
  var color=payload.cor||'#f59e0b';
  var icon=payload.icone||'map-pin';
  var el=poiIcon(icon,color);
  poiMarker=new maplibregl.Marker({element:el,anchor:'center'}).setLngLat([poi.lng,poi.lat]).addTo(map);

  if(parada&&parada.lat!=null&&parada.lng!=null){
    setPoiLine([[parada.lng,parada.lat],[poi.lng,poi.lat]],color);
    if(payload.distancia!=null){
      var midLng=(parada.lng+poi.lng)/2;
      var midLat=(parada.lat+poi.lat)/2;
      var distEl=document.createElement('div');
      distEl.className='poi-distance';
      distEl.textContent=payload.distancia+' m';
      poiDistanceMarker=new maplibregl.Marker({element:distEl,anchor:'center'}).setLngLat([midLng,midLat]).addTo(map);
    }
  }

  refreshIcons();
}

function aplicarEstiloBase(){
  if(!map||!mapReady||!map.setStyle)return;
  var url=isDark?urlEstiloEscuro:(estiloMapa==='minimalista'?urlEstiloClaroMinimalista:urlEstiloClaro);
  if(url===baseStyleAtual)return;
  baseStyleAtual=url;
  map.setStyle(url,{diff:false});
}

// Camadas do estilo base: rotulos tem grupo proprio no CARTO e pontos de
// interesse sao as camadas poi_*. Camadas do app nao sao tocadas.
function aplicarPersonalizacaoMapa(){
  if(!map||!mapReady||!map.getStyle||!map.setLayoutProperty)return;
  var estilo=map.getStyle();
  if(!estilo||!Array.isArray(estilo.layers))return;
  estilo.layers.forEach(function(camada){
    if(camada.type!=='symbol')return;
    var grupo=camada.metadata&&camada.metadata['carto:group'];
    var ehPoi=camada['source-layer']==='pois'||camada.id.indexOf('poi_')===0;
    if(grupo!=='labels'&&!ehPoi)return;
    var visivel=rotulosMapa&&(!ehPoi||pontosInteresseMapa);
    try{map.setLayoutProperty(camada.id,'visibility',visivel?'visible':'none')}catch(e){}
  });
}
function setPersonalizacaoMapa(data){
  if(!data)return;
  estiloMapa=data.estiloMapa==='minimalista'?'minimalista':'padrao';
  rotulosMapa=data.rotulosMapa!==false;
  pontosInteresseMapa=data.pontosInteresseMapa!==false;
}

// Bussola so aparece com o mapa girado; tocar nela volta o norte para cima.
function atualizarBussola(){
  if(!map||!map.getBearing||!document.querySelector)return;
  var botao=document.querySelector('.maplibregl-ctrl-compass');
  if(!botao)return;
  var grupo=botao.closest?botao.closest('.maplibregl-ctrl-group'):botao;
  var girado=Math.abs(map.getBearing())>0.5;
  grupo.style.opacity=girado?'1':'0';
  grupo.style.pointerEvents=girado?'auto':'none';
}

function setDark(dark){
  var el=document.getElementById('map');if(!el)return;
  isDark=!!dark;
  if(isDark){el.classList.add('dark-mode');el.classList.remove('light-mode');document.body.style.background='#1a1a1a';document.body.classList.add('mapa-escuro')}
  else{el.classList.remove('dark-mode');el.classList.add('light-mode');document.body.style.background='#f0f0f0';document.body.classList.remove('mapa-escuro')}
  aplicarEstiloBase();
  aplicarPinturaDestaqueRio();
}

function setTraffic(show){
  trafficVisivel=!!show;
  if(!map||!map.getLayer(trafficLayerId))return;
  map.setLayoutProperty(trafficLayerId,'visibility',trafficVisivel?'visible':'none');
}

function setLineOpacity(dark){
  if(map&&map.getLayer(linesSolidLayerId)){
    map.setPaintProperty(linesSolidLayerId,'line-opacity',dark?0.85:0.65);
  }
  if(map&&map.getLayer(linesDashLayerId)){
    map.setPaintProperty(linesDashLayerId,'line-opacity',dark?0.85:0.65);
  }
}

var lastAccuracySignature='';
function desenharPrecisaoUsuario(lat,lng,accuracy){
  var signature=[lat.toFixed(6),lng.toFixed(6),Math.round(accuracy||0)].join('|');
  if(signature===lastAccuracySignature&&map&&map.getSource&&map.getSource('user-accuracy'))return;
  lastAccuracySignature=signature;
  lastAccuracy={lat:lat,lng:lng,accuracy:accuracy};
  if(!map||!map.getSource||!map.getSource('user-accuracy'))return;
  var features=[];
  if(accuracy>12){
    var raio=Math.min(accuracy,250),pontos=[];
    for(var i=0;i<=48;i++){
      var ang=i/48*2*Math.PI;
      pontos.push([lng+raio*Math.sin(ang)/(111320*Math.cos(lat*Math.PI/180)),lat+raio*Math.cos(ang)/111320]);
    }
    features=[{type:'Feature',geometry:{type:'Polygon',coordinates:[pontos]},properties:{}}];
  }
  map.getSource('user-accuracy').setData({type:'FeatureCollection',features:features});
}
var lastUserHeadingSignature='';
function aplicarRumoUsuario(){
  var arrow=document.querySelector('.user-arrow');
  if(!arrow)return;
  var bearing=(map&&map.getBearing)?map.getBearing():0;
  var signature=userHeading===null?'none':Math.round(userHeading-bearing);
  if(signature===lastUserHeadingSignature)return;
  lastUserHeadingSignature=signature;
  if(userHeading===null){arrow.style.display='none';return;}
  arrow.style.display='block';
  arrow.style.setProperty('--h',(userHeading-bearing)+'deg');
}
// Animacao continua: um unico loop persegue o alvo extrapolado pela
// velocidade do filtro com aproximacao exponencial, sem reiniciar a cada
// fix nem parar entre fixes. Extrapolacao capada para nao passar da curva.
function userFrame(ts){
  userAnimationFrame=null;
  if(!userTarget||!userRender||!userMarker||!map)return;
  var dtFrame=userLastFrame?Math.min(0.1,(ts-userLastFrame)/1000):0.016;
  userLastFrame=ts;
  var idade=Math.min((ts-userTargetAt)/1000,1.2);
  var vx=userTarget.vx||0,vy=userTarget.vy||0;
  var velocidade=Math.hypot(vx,vy);
  // Extrapolar so com velocidade real: velocidade ruidosa de GPS parado
  // empurrava o alvo para um lado e o proximo fix puxava de volta (treme).
  var avanco=velocidade>=1?Math.min(velocidade*idade,30):0;
  var escala=velocidade>0?avanco/velocidade:0;
  var goalLat=userTarget.lat+vy*escala/111320;
  var goalLng=userTarget.lng+vx*escala/(111320*Math.cos(userTarget.lat*Math.PI/180));
  var distGoal=Math.hypot((goalLat-userRender.lat)*111320,(goalLng-userRender.lng)*111320*Math.cos(userRender.lat*Math.PI/180));
  // Parado: congela o ponto em vez de perseguir jitter de poucos metros.
  // Se o alvo acumular distancia real, o proximo fix retoma o deslize.
  if(velocidade<0.5&&distGoal<2){userLastFrame=0;return;}
  var k=1-Math.exp(-dtFrame/(velocidade>=0.5?0.35:0.8));
  var latAnterior=userRender.lat,lngAnterior=userRender.lng;
  userRender.lat+=(goalLat-userRender.lat)*k;
  userRender.lng+=(goalLng-userRender.lng)*k;
  var moveu=Math.hypot((userRender.lat-latAnterior)*111320,(userRender.lng-lngAnterior)*111320);
  if(moveu>0.05)userMarker.setLngLat([userRender.lng,userRender.lat]);
  // Camera so reposiciona acima de meio pixel: jumpTo a cada frame dispara
  // move/moveend 60x por segundo, satura a WebView e briga com o gesto.
  if(autoFollow&&!cameraOcupada()&&map.getCenter){
    var centro=map.getCenter();
    var zoom=map.getZoom?map.getZoom():15;
    var metrosPorPixel=156543.03*Math.cos(userRender.lat*Math.PI/180)/Math.pow(2,zoom);
    if(distanceMeters(centro,userRender)>Math.min(1,Math.max(0.2,metrosPorPixel*0.5))){
      runInternal(function(){map.jumpTo({center:[userRender.lng,userRender.lat]})},'user-follow');
    }
  }
  var dist=Math.hypot((goalLat-userRender.lat)*111320,(goalLng-userRender.lng)*111320);
  if(dist>0.5||(velocidade>=1&&idade<1.2))userAnimationFrame=requestAnimationFrame(userFrame);
  else userLastFrame=0;
}
function updateUser(data){
  if(!data||!data.userLocation||!userMarker||!map)return;
  var pos=filterUserLocation(data);
  if(!pos)return;
  userLastUpdate=Date.now();
  var firstPosition=userMarker.getElement().style.visibility==='hidden';
  userTarget=pos;
  userTargetAt=performance.now();
  if(firstPosition||pos.snap||!userRender){
    userRender={lat:pos.lat,lng:pos.lng};
    userMarker.setLngLat([pos.lng,pos.lat]);
    if(autoFollow&&!firstPosition&&!cameraOcupada())runInternal(function(){map.jumpTo({center:[pos.lng,pos.lat]})},'user-follow');
  }
  userMarker.getElement().style.visibility='visible';
  desenharPrecisaoUsuario(pos.lat,pos.lng,pos.accuracy);
  if((typeof mapaAtivo==='undefined'||mapaAtivo)&&userAnimationFrame===null){userLastFrame=0;userAnimationFrame=requestAnimationFrame(userFrame);}
  userHeading=normHeading(pos.heading);
  aplicarRumoUsuario();
}

function focusOnVehicle(payload){
  if(!map||!payload)return;
  var target=null;
  var railIdentity=payload.idVisual||
    (payload.railVehicleId?'rail:'+payload.railVehicleId:null)||
    (payload.railRunId?'rail:'+payload.railRunId:null);
  if(railIdentity&&railRuns[railIdentity]){
    var railRun=railRuns[railIdentity];
    var railCoord=railCoordinateAtDistance(railRun._geometry,railDistanceNow(railRun,Date.now()));
    if(railCoord){target={lat:railCoord[1],lng:railCoord[0]};openRailPopup(railRun,railCoord)}
  }
  var ordem=payload.ordem||payload.id||null;
  if(ordem&&vehicleIndexByOrder[ordem]&&vehicleMarkers[vehicleIndexByOrder[ordem]]){
    var key=vehicleIndexByOrder[ordem];
    var marker=vehicleMarkers[key];
    var lngLat=marker.getLngLat();
    target={lat:lngLat.lat,lng:lngLat.lng};
    var popup=vehiclePopups[key]||(marker.getPopup&&marker.getPopup());
    if(popup){
      if(popup.isOpen&&popup.isOpen()){
        // ja aberto
      }else if(popup.addTo){
        popup.addTo(map);
        refreshIcons();
      }
    }
  }
  if(!target){
    var lat=parseNum(payload.latitude),lng=parseNum(payload.longitude);
    if(lat!==null&&lng!==null)target={lat:lat,lng:lng};
  }
  if(!target)return;
  autoFollow=false;vooUsuario=false;vooUsuarioSeq++;
  var z=parseNum(payload.zoom);
  var zoom=z!==null?z:17;
  runInternal(function(){map.easeTo({center:[target.lng,target.lat],zoom:zoom,duration:700})},'vehicle-focus');
}

function boundsFromCoords(coords){
  var minLat=90,minLng=180,maxLat=-90,maxLng=-180;
  for(var i=0;i<coords.length;i++){
    var lat=parseNum(coords[i].latitude),lng=parseNum(coords[i].longitude);
    if(lat===null||lng===null)continue;
    if(lat<minLat)minLat=lat;
    if(lng<minLng)minLng=lng;
    if(lat>maxLat)maxLat=lat;
    if(lng>maxLng)maxLng=lng;
  }
  if(minLat===90||minLng===180||maxLat===-90||maxLng===-180)return null;
  return[[minLng,minLat],[maxLng,maxLat]];
}

function mostrarErroMapa(){
  var el=document.getElementById('mapa-erro');
  if(el)el.hidden=false;
}
function esconderErroMapa(){
  var el=document.getElementById('mapa-erro');
  if(el)el.hidden=true;
}

// (Re)posiciona o credito OSM/CARTO na parte inferior do mapa. Na tela
// principal ele fica logo acima da NavBar, do lado oposto aos botoes
// (modo canhoto inverte o lado); em Linhas, junto a separacao com o
// painel de infos. Trocar a lateralidade move o credito sem recarregar.
function posicionarCreditoMapa(){
  if(document.body&&document.body.classList){
    document.body.classList.toggle('credito-acima-navbar',creditoAcimaNavbar);
  }
  if(!map||!map.addControl||!maplibregl.AttributionControl)return;
  if(controleCredito&&map.removeControl)map.removeControl(controleCredito);
  controleCredito=new maplibregl.AttributionControl({compact:false});
  map.addControl(controleCredito,creditoLadoDireito?'bottom-right':'bottom-left');
}
window.setPosicaoCreditoMapa=function(posicao){
  creditoAcimaNavbar=typeof posicao==='string'&&posicao.indexOf('acima-navbar')===0;
  creditoLadoDireito=posicao==='acima-navbar-direita';
  posicionarCreditoMapa();
};

window.onload=function(){
  // CDN fora do ar: erro visivel com retry em vez de tela em branco.
  if(window.__mapaCdnFalhou||typeof maplibregl==='undefined'||!maplibregl.Map){
    mostrarErroMapa();
    return;
  }
  // Estilo/tiles travados tambem viram erro com retry, sem travar o app.
  var vigia=setTimeout(function(){if(!mapReady)mostrarErroMapa()},15000);
  map=new maplibregl.Map({
    container:'map',
    style:baseStyleAtual,
    center:[${lngInicial},${latInicial}],
    zoom:15,
    // Sem limite rigido de navegacao: o Rio ganha destaque pela mascara
    // cinza fora do contorno, e o resto do mapa segue exploravel.
    minZoom:8,
    maxZoom:19,
    maxPitch:0,
    attributionControl:false
  });
  map.on('style.load',restaurarCamadas);

  map.on('load',function(){
    clearTimeout(vigia);
    esconderErroMapa();
    mapReady=true;
    ensureCamadasExtras();
    // Sem customAttribution: a fonte dos estilos CARTO (claro e escuro) ja
    // credita OpenStreetMap e CARTO; repetir aqui duplicava o texto.
    // Os termos do CARTO exigem o credito visivel no proprio mapa, legivel
    // e sem ficar atras de toque nem de outro elemento: compact:false
    // mantem a linha curta aberta na parte inferior, discreta mas legivel
    // (acima da NavBar na principal, junto a separacao em Linhas; o
    // deslocamento fica no CSS). Creditos completos em Configuracoes > Mapa.
    posicionarCreditoMapa();
    if(map.addControl&&maplibregl.NavigationControl){
      map.addControl(new maplibregl.NavigationControl({showZoom:false,showCompass:true,visualizePitch:false}),'top-right');
    }
    atualizarBussola();
    map.on('click','rail-vehicles-layer',function(e){
      var feature=e.features&&e.features[0];if(!feature)return;
      var key=feature.properties&&feature.properties.railRunId;
      var run=key&&railRuns[key];
      if(run){openRailPopup(run,feature.geometry.coordinates);tutorialVehicleClicked('rail:'+key)}
    });
    map.on('mouseenter','rail-vehicles-layer',function(){map.getCanvas().style.cursor='pointer'});
    map.on('mouseleave','rail-vehicles-layer',function(){map.getCanvas().style.cursor=''});
    userMarker=new maplibregl.Marker({element:userIcon(),anchor:'center'}).setLngLat([${lngInicial},${latInicial}]).addTo(map);
    userMarker.getElement().style.visibility='hidden';
    setDark(isDark);

    // Gesto do usuario sempre vence: o follow suspende no primeiro toque
    // (antes do dragstart) para a camera nao recentrar a cada frame e
    // cancelar o arrasto. Arrastar de verdade desliga o follow; toque
    // simples e pinch mantem. Dois dedos liberam para zoom/rotacao.
    function pontoEvento(e){
      if(e&&e.points&&e.points[0])return e.points[0];
      var o=e&&e.originalEvent;
      if(o&&o.touches&&o.touches[0])return{x:o.touches[0].clientX,y:o.touches[0].clientY};
      if(o&&typeof o.clientX==='number')return{x:o.clientX,y:o.clientY};
      return null;
    }
    function numeroToques(e){
      var o=e&&e.originalEvent;
      if(o&&o.touches)return o.touches.length;
      if(e&&e.points)return e.points.length;
      return 1;
    }
    function inicioGesto(e){
      if(numeroToques(e)>1){gestoUsuario=false;gestoInicio=null;return;}
      gestoUsuario=true;gestoInicio=pontoEvento(e);
      if(vooUsuario){vooUsuario=false;vooUsuarioSeq++;autoFollow=false;if(map.stop)map.stop()}
    }
    function moverGesto(e){
      if(!gestoUsuario||!gestoInicio)return;
      var p=pontoEvento(e);if(!p)return;
      if(Math.hypot(p.x-gestoInicio.x,p.y-gestoInicio.y)>8&&autoFollow){
        registrarZoomFollow();autoFollow=false;
      }
    }
    function fimGesto(){gestoUsuario=false;gestoInicio=null;}
    map.on('touchstart',inicioGesto);
    map.on('touchmove',moverGesto);
    map.on('touchend',fimGesto);
    map.on('touchcancel',fimGesto);
    map.on('mousedown',inicioGesto);
    map.on('mousemove',moverGesto);
    map.on('mouseup',fimGesto);
    map.on('dragstart',function(){registrarZoomFollow();autoFollow=false;vooUsuario=false;vooUsuarioSeq++});
    map.on('movestart',function(e){
      if(internalMove)return;
      if(e&&e.originalEvent){
        if(vooUsuario){vooUsuario=false;vooUsuarioSeq++;autoFollow=false;if(map.stop)map.stop()}
        else if(e.originalEvent.type==='keydown')autoFollow=false;
        return;
      }
      if(autoFollow&&!animacaoExterna){
        animacaoExterna=true;
        var seqExterna=++animacaoExternaSeq;
        setTimeout(function(){if(seqExterna===animacaoExternaSeq)animacaoExterna=false},1500);
      }
    });
    // moveend do follow interno nao recalcula paradas a cada frame: agenda
    // com throttle. Movimento do usuario ou pouso de voo atualiza na hora.
    map.on('moveend',function(){
      var interno=internalMove;internalMove=false;
      if(interno){agendarParadasFollow();return;}
      vooUsuario=false;animacaoExterna=false;updateStopMarkers();
    });
    map.on('zoomend',function(){
      var interno=internalMove;internalMove=false;registrarZoomFollow();
      if(interno)agendarParadasFollow();else updateStopMarkers();
    });
    map.on('rotate',function(){refreshVehicleHeadings();aplicarRumoUsuario();atualizarBussola()});

    if(mapaAtivo){
      startDR();
      startRailAnimation();
      timeAgoInterval=setInterval(updateTimeAgo,1000);
    }

    if(window.pendingData)window.updateMap(window.pendingData);
    window.mostrarConexaoPoi=showPoi;
    window.limparConexaoPoi=clearPoi;
    if(window.ReactNativeWebView&&window.ReactNativeWebView.postMessage){
      window.ReactNativeWebView.postMessage('map_ready');
    }
  });
};

window.setMapAtivo=function(ativo){
  var proximo=!!ativo;
  if(proximo===mapaAtivo)return;
  mapaAtivo=proximo;
  if(!mapaAtivo){
    if(drInterval){clearInterval(drInterval);drInterval=null}
    if(drWakeTimer){clearTimeout(drWakeTimer);drWakeTimer=null}
    if(railWakeTimer){clearTimeout(railWakeTimer);railWakeTimer=null}
    if(timeAgoInterval){clearInterval(timeAgoInterval);timeAgoInterval=null}
    if(railAnimation){cancelAnimationFrame(railAnimation);railAnimation=null}
    if(userAnimationFrame!==null){cancelAnimationFrame(userAnimationFrame);userAnimationFrame=null}
    Object.keys(animFrames).forEach(stopAnim);
    return;
  }
  if(!mapReady)return;
  startDR();
  startRailAnimation();
  if(!timeAgoInterval)timeAgoInterval=setInterval(updateTimeAgo,1000);
  updateTimeAgo();
  updateStopMarkers();
  // Retoma o indicador do usuario sem extrapolar a velocidade antiga: o host
  // reenvia o fix atual ao voltar o foco e o filtro decide snap ou suavizar.
  if(userTarget&&userRender&&userAnimationFrame===null){
    userLastFrame=0;
    userAnimationFrame=requestAnimationFrame(userFrame);
  }
};

// Zoom restaurado ao voltar para o usuario: ultimo zoom de follow dentro
// da faixa util (15 a 17). Zoom out abaixo dela nao sobrescreve, entao o
// botao volta para a mesma altura de antes de afastar.
var zoomFollow=15,vooUsuario=false,vooUsuarioSeq=0,animacaoExterna=false,animacaoExternaSeq=0;
var ultimoUpdateParadas=0,timerParadas=null;
function cameraOcupada(){return vooUsuario||animacaoExterna||gestoUsuario}
function agendarParadasFollow(){
  var agora=Date.now();
  if(agora-ultimoUpdateParadas>=600){
    ultimoUpdateParadas=agora;updateStopMarkers();return;
  }
  if(timerParadas)return;
  timerParadas=setTimeout(function(){
    timerParadas=null;ultimoUpdateParadas=Date.now();updateStopMarkers();
  },600-(agora-ultimoUpdateParadas));
}
function registrarZoomFollow(){
  if(!autoFollow||cameraOcupada()||!map||!map.getZoom)return;
  var z=map.getZoom();
  if(typeof z==='number'&&isFinite(z)&&z>=15)zoomFollow=Math.min(z,17);
}
window.centerOnUser=function(){
  if(!map||!userMarker||vooUsuario)return;
  // Sem fix ainda o marker esta na ancora inicial: nao voa para ela.
  if(userMarker.getElement&&userMarker.getElement().style.visibility==='hidden')return;
  var pos=userMarker.getLngLat();
  if(!pos||!isFinite(pos.lat)||!isFinite(pos.lng))return;
  autoFollow=true;
  var zoomAlvo=Math.max(15,Math.min(17,zoomFollow||15));
  var centro=map.getCenter?map.getCenter():null;
  var zoomAtual=map.getZoom?map.getZoom():zoomAlvo;
  var bearingAtual=map.getBearing?map.getBearing():0;
  var distancia=centro?distanceMeters({lat:centro.lat,lng:centro.lng},pos):Infinity;
  // Ja perto, na altura certa e com norte para cima: so retoma o follow,
  // sem salto nem voo curto. Girado, o botao tambem restaura a rotacao.
  if(distancia<30&&Math.abs(zoomAtual-zoomAlvo)<0.25&&Math.abs(bearingAtual)<0.5)return;
  var duracao=Math.round(Math.min(1400,Math.max(650,650+220*Math.log10(1+distancia/100))));
  vooUsuario=true;
  var seq=++vooUsuarioSeq;
  // Se o moveend nao vier, o follow retoma mesmo assim apos o voo.
  setTimeout(function(){if(seq===vooUsuarioSeq)vooUsuario=false},duracao+500);
  runInternal(function(){
    if(map.flyTo)map.flyTo({center:[pos.lng,pos.lat],zoom:zoomAlvo,bearing:0,pitch:0,duration:duracao,essential:true});
    else map.easeTo({center:[pos.lng,pos.lat],zoom:zoomAlvo,bearing:0,pitch:0,duration:duracao});
  },'center-user');
};

window.fitToCoordinates=function(coords){
  if(!coords||!coords.length||!map)return;
  autoFollow=false;vooUsuario=false;vooUsuarioSeq++;
  var bounds=boundsFromCoords(coords);
  if(!bounds)return;
  runInternal(function(){map.fitBounds(bounds,{padding:50,duration:800})},'fit-coordinates');
};

// Troca de tema/personalização sem reprocessar linhas e veículos.
window.updateTemaMapa=function(data){
  if(!data)return;
  setPersonalizacaoMapa(data);
  if(lastMapData){
    lastMapData.darkMode=Boolean(data.darkMode);
    lastMapData.estiloMapa=data.estiloMapa;
    lastMapData.rotulosMapa=data.rotulosMapa;
    lastMapData.pontosInteresseMapa=data.pontosInteresseMapa;
  }
  if(!map||!mapReady){isDark=Boolean(data.darkMode);return}
  setDark(Boolean(data.darkMode));
  aplicarPersonalizacaoMapa();
  setLineOpacity(Boolean(data.darkMode));
};

window.updateMap=function(data){
  unified838Active=data.unified838===true;unifiedCodes=Array.isArray(data.unifiedCodes)?data.unifiedCodes:(unified838Active?['838']:[]);
  if(!map||!mapReady){window.pendingData=data;return}
  var structuralUpdate=!data.realtimeOnly;
  var deltaUpdate=Boolean(data.delta);
  var changedVehicleKeys={};
  (data.changedVehicleKeys||[]).forEach(function(key){changedVehicleKeys[key]=true});
  movementDiagnostics=Boolean(data.movementDiagnostics);motionTraceOrders=(data.movementTraceOrders||[]).slice(0,8);
  if(!lastMovementReport)lastMovementReport=Date.now();
  if(structuralUpdate){
    // Nao reter posicoes dentro do snapshot estrutural: elas vivem no
    // cache realtime e seriam duplicadas a cada linha.
    lastMapData=Object.assign({},data,{linhas:(data.linhas||[]).map(function(linha){
      var copia=Object.assign({},linha);delete copia.posicoes;return copia;
    })});
    var previousRealtimePositions=realtimePositionsByLine;
    realtimePositionsByLine={};
    (data.linhas||[]).forEach(function(linha){
      var lineKey=linha.structureKey||((linha.modal||'')+':'+linha.nome);
      var cache={};
      var posicoesEstruturais=linha.posicoes&&linha.posicoes.length?linha.posicoes
        :Object.keys(previousRealtimePositions[lineKey]||{}).map(function(k){
          return previousRealtimePositions[lineKey][k];
        });
      linha.posicoes=posicoesEstruturais;
      posicoesEstruturais.forEach(function(p,idx){
        var rawId=p.id||p.codigo||p.ordem;
        var vid=rawId?String(rawId).trim():linha.nome+'-'+idx;
        cache[(linha.modal||'m')+':'+linha.nome+':'+vid]=p;
      });
      realtimePositionsByLine[lineKey]=cache;
    });
  }

  setPersonalizacaoMapa(data);
  setDark(Boolean(data.darkMode));
  aplicarPersonalizacaoMapa();
  setTraffic(Boolean(data.showTraffic));
  setLineOpacity(Boolean(data.darkMode));

  if(data.userLocation)updateUser(data);
  if(structuralUpdate||!deltaUpdate||(data.railVehicles&&data.railVehicles.length)
    ||(data.railRemovidos&&data.railRemovidos.length)
    ||(data.railGeometrias&&Object.keys(data.railGeometrias).length)){
    setRailRuns(data.railVehicles||[],deltaUpdate?data:null);
  }

  var lineFeatures=[];
  if(!deltaUpdate)vehicleIndexByOrder={};
  else (data.removedVehicleKeys||[]).forEach(function(key){
    var vid=key.split(':').pop();
    if(vehicleIndexByOrder[vid]===key)delete vehicleIndexByOrder[vid];
  });

  if(!Array.isArray(data.linhas)||data.linhas.length===0){
    if(structuralUpdate)setLinesData(lineFeatures);
    clearVehicles();
    stopCache=[];
    stopCacheKey='';
    clearStops();
    return;
  }

  var stopSig=structuralUpdate?stopSignature(data.linhas,Boolean(data.darkMode)):stopCacheKey;
  if(structuralUpdate&&stopSig!==stopCacheKey){
    stopCacheKey=stopSig;
    rebuildStopCache(data.linhas,Boolean(data.darkMode));
    clearStops();
    updateStopMarkers();
  }

  var visibleKeys={};
  if(deltaUpdate){
    Object.keys(vehicleMarkers).forEach(function(key){visibleKeys[key]=true});
    (data.removedVehicleKeys||[]).forEach(function(key){delete visibleKeys[key]});
  }
  var createdNow=0,updatedNow=0,removedNow=0,snapshotNow=0,popupAbertoAlterado=false;

  data.linhas.forEach(function(linha){
    if(deltaUpdate){
      var prefixo=(linha.modal||'m')+':'+linha.nome+':';
      var linhaAlterada=Object.keys(changedVehicleKeys).some(function(key){return key.indexOf(prefixo)===0})
        ||(data.removedVehicleKeys||[]).some(function(key){return key.indexOf(prefixo)===0});
      if(!linhaAlterada)return;
    }
    var color=linha.cor||(data.darkMode?'#4FC3F7':'#2196F3');
    var modo=linha.modoSentido||'ambos';

    var segmentos=[];
    if(Array.isArray(linha.segmentos)&&linha.segmentos.length>0){
      if(modo==='ambos')segmentos=linha.segmentos;
      else if(modo==='ida'&&linha.segmentos[0])segmentos=[linha.segmentos[0]];
      else if(modo==='volta'){
        if(linha.segmentos[1])segmentos=[linha.segmentos[1]];
        else if(linha.segmentos[0])segmentos=[linha.segmentos[0]];
      }
    }else if(Array.isArray(linha.coordenadas)&&linha.coordenadas.length>0){
      segmentos=[linha.coordenadas];
    }

    segmentos.forEach(function(seg,idx){
      if(!Array.isArray(seg)||seg.length<2)return;
      var coords=seg.map(function(c){return[c[1],c[0]]});
      if(structuralUpdate)lineFeatures.push({
        type:'Feature',
        geometry:{type:'LineString',coordinates:coords},
        properties:{lineId:linha.linhaId,color:color,dash:(linha.modal||'').toLowerCase()==='trem'?1:(idx===1?1:0),width:(linha.modal||'').toLowerCase()==='trem'?4.8:(idx===1?3:4)}
      });
    });

    if(!Array.isArray(linha.posicoes))return;

    linha.posicoes.forEach(function(p,idx){
      if(p.backendUnified&&Date.now()-Number(p.timestamp)>gpsPolicy.publicMs)return;
      var lat=parseNum(p.latitude!=null?p.latitude:p.lat);
      var lng=parseNum(p.longitude!=null?p.longitude:p.lng);
      if(lat===null||lng===null)return;

      var rawId=p.id||p.codigo||p.ordem;
      var vid=rawId?String(rawId).trim():linha.nome+'-'+idx;
      var vKey=(linha.modal||'m')+':'+linha.nome+':'+vid;
      if(deltaUpdate&&!changedVehicleKeys[vKey])return;
      visibleKeys[vKey]=true;
      snapshotNow++;
      vehicleIndexByOrder[vid]=vKey;

      var dest={lat:lat,lng:lng};
      var heading=normHeading(p.direcao);

      var posicaoNaRota=parseNum(p.posicaoNaRota);

      // Escolhe a geometria pela identidade estrutural oficial da versão.
      var lineCoordsDR=segmentos.length===1?segmentos[0]:null;
      var gpsTimestamp=parseNum(p.timestamp);
      if(gpsTimestamp!==null&&gpsTimestamp<1e12)gpsTimestamp*=1000;
      if(gpsTimestamp===null&&p.atualizadoEm)gpsTimestamp=Date.parse(p.atualizadoEm);
      if(!Number.isFinite(gpsTimestamp))gpsTimestamp=null;
      rememberOperationalPhysicalGps(linha.modal,vid,gpsTimestamp);
      var identity=[p.linhaId,p.sentidoId,p.padraoOperacionalId,p.padraoVersaoId].join('|');
      if(p.padraoVersaoId||p.physicalRoutePattern){
        var segIdx=linha.itinerarioSegmentoMap&&linha.itinerarioSegmentoMap[p.padraoVersaoId||p.physicalRoutePattern];
        // Version indices refer to the payload, before display direction filtering.
        var routeSegments=Array.isArray(linha.segmentos)?linha.segmentos:segmentos;
        lineCoordsDR=typeof segIdx==='number'?routeSegments[segIdx]||null:null;
      }

      var tutorialData=rawId?{lineId:p.linhaId||linha.linhaId,lineName:linha.nome,modal:linha.modal,timestamp:gpsTimestamp,
        hasDirection:!!p.sentidoNome,hasNextStop:!!p.proximaParadaNome,hasDistance:p.distanciaProximaParadaMetros!=null,
        statusText:p.gpsWarning||p.presencaRotulo||(p.gpsAtrasado?'GPS atrasado':'Consulte a idade do GPS no painel')}:null;
      var marker=vehicleMarkers[vKey];
      if(marker)marker._tutorial=tutorialData;
      var popup=vehiclePopups[vKey];var reusedMotionMarker=!!marker;
      if(marker&&drState[vKey]&&(!drState[vKey].alternative||gpsTimestamp>=Date.parse(drState[vKey].alternative.physicalAt))&&gpsTimestamp>drState[vKey].gpsTimestamp&&!p.backendUnified&&roadIdentityChanged(drState[vKey].identity,identity)){
        roadMovement.identityChanges++;
        stopAnim(vKey);marker.remove();if(popup)popup.remove();
        marker=null;popup=null;delete drState[vKey];delete vehicleHeadings[vKey];
      }

      if(!marker){
        var posInicial=dest;
        var el=busIcon(color,heading,linha.modal);
        if(p.presencaEstado){el.style.opacity=roadMarkerOpacity(vKey,gpsTimestamp);el.title=passengerStatusLabel(p.presencaRotulo||'');}
        marker=new maplibregl.Marker({element:el,anchor:'center'}).setLngLat([posInicial.lng,posInicial.lat]);
        popup=new maplibregl.Popup({offset:18,closeButton:false});
        setPopupHTMLPreservingDetails(popup,buildPopup(linha,p,vid,heading));
        if(popup.on){
          popup.on('open',function(){
            Object.keys(vehiclePopups).forEach(function(key){
              var other=vehiclePopups[key];if(other!==popup&&other.isOpen&&other.isOpen())other.remove();
            });
            Object.keys(physicalMarkers).forEach(function(key){var other=physicalMarkers[key]._physicalPopup;if(other)other.remove()});
            popup.roadElement=popup.getElement&&popup.getElement();refreshIcons();
          });
          popup.on('close',function(){resetPopupDetails(popup)});
        }
        marker.setPopup(popup);
        marker._tutorial=tutorialData;
        el.addEventListener('click',function(){tutorialVehicleClicked('road:'+vKey)});
        marker.addTo(map);
        vehicleMarkers[vKey]=marker;
        createdNow++;
        vehiclePopups[vKey]=popup;

        updateRoadMotion(vKey,marker,p,lineCoordsDR,gpsTimestamp,posicaoNaRota,identity);
      updateRoadHeading(vKey,marker,heading);
      traceHybridMotion(vKey,p,drState[vKey],!reusedMotionMarker?'initial_coordinate':animFrames[vKey]?(p.backendMotionEligible?'route_reconciliation':'observed_interpolation'):'direct_coordinate',reusedMotionMarker,'marker');
        return;
      }
      updatedNow++;


      var markerEl=marker.getElement();
      if(markerEl){
        markerEl.style.opacity=roadMarkerOpacity(vKey,gpsTimestamp);markerEl.title=passengerStatusLabel(p.presencaRotulo||'');
        applyVehiclePresentation(markerEl,color,linha.modal);
      }

      updateRoadMotion(vKey,marker,p,lineCoordsDR,gpsTimestamp,posicaoNaRota,identity);
      updateRoadHeading(vKey,marker,heading);
      traceHybridMotion(vKey,p,drState[vKey],!reusedMotionMarker?'initial_coordinate':animFrames[vKey]?(p.backendMotionEligible?'route_reconciliation':'observed_interpolation'):'direct_coordinate',reusedMotionMarker,'marker');

      if(popup){
        setPopupHTMLPreservingDetails(popup,buildPopup(linha,p,vid,heading));
        if(popup.isOpen&&popup.isOpen())popupAbertoAlterado=true;
      }
    });
  });

  if(structuralUpdate)setLinesData(lineFeatures);

  // Remove veículos que não vieram neste update
  Object.keys(vehicleMarkers).forEach(function(k){
    if(!visibleKeys[k]){
      stopAnim(k);
      vehicleMarkers[k].remove();
      if(vehiclePopups[k])vehiclePopups[k].remove();
      delete vehicleMarkers[k];delete vehicleHeadings[k];delete drState[k];delete vehiclePopups[k];
      removedNow++;
    }
  });

  if(createdNow>0||popupAbertoAlterado||!deltaUpdate)refreshIcons();
  if(mapaAtivo)startDR();
  if(window.updatePhysicalPresence&&(!deltaUpdate||createdNow>0||updatedNow>0||removedNow>0)){
    window.updatePhysicalPresence(lastPhysicalPresence);
  }
  if(tutorialNativeHighlight())tutorialSchedule();
  if(!structuralUpdate){
    realtimeMetric.updates++;realtimeMetric.snapshot=snapshotNow;
    realtimeMetric.created+=createdNow;realtimeMetric.updated+=updatedNow;realtimeMetric.removed+=removedNow;
    if(realtimeMetric.updates%25===0&&window.ReactNativeWebView){
      window.ReactNativeWebView.postMessage(JSON.stringify({type:'realtime_metrics',metrics:realtimeMetric}));
      realtimeMetric={updates:0,snapshot:0,created:0,updated:0,removed:0};
    }
  }
};

window.updateRealtime=function(data){
  var updateStarted=performance.now();
  if(!lastMapData){return}
  if(data.delta){
    var changedVehicleKeys=[],removedVehicleKeys=[];
    (data.linhas||[]).forEach(function(linhaDelta){
      var lineKey=linhaDelta.structureKey||((linhaDelta.modal||'')+':'+linhaDelta.nome);
      var cache=realtimePositionsByLine[lineKey]||{};
      (linhaDelta.posicoes||[]).forEach(function(p,idx){
        var rawId=p.id||p.codigo||p.ordem;
        var vid=rawId?String(rawId).trim():linhaDelta.nome+'-'+idx;
        var vKey=(linhaDelta.modal||'m')+':'+linhaDelta.nome+':'+vid;
        cache[vKey]=p;changedVehicleKeys.push(vKey);
      });
      (linhaDelta.removidos||[]).forEach(function(vKey){
        delete cache[vKey];removedVehicleKeys.push(vKey);
      });
      realtimePositionsByLine[lineKey]=cache;
    });
    var linhasDelta=(lastMapData.linhas||[]).map(function(linha){
      var key=linha.structureKey||((linha.modal||'')+':'+linha.nome);
      var cache=realtimePositionsByLine[key]||{};
      return Object.assign({},linha,{posicoes:Object.keys(cache).map(function(k){return cache[k]})});
    });
    window.updateMap(Object.assign({},lastMapData,{linhas:linhasDelta,
      railVehicles:data.railVehicles||[],railRemovidos:data.railRemovidos||[],
      railGeometrias:data.railGeometrias||{},realtimeOnly:true,delta:true,
      changedVehicleKeys:changedVehicleKeys,removedVehicleKeys:removedVehicleKeys,
      unifiedCodes:data.unifiedCodes||lastMapData.unifiedCodes||[]}));
  }else{
    var updates={};
    (data.linhas||[]).forEach(function(linha){updates[linha.structureKey||((linha.modal||'')+':'+linha.nome)]=linha.posicoes||[]});
    realtimePositionsByLine={};
    (data.linhas||[]).forEach(function(linha){
      var cache={};
      (linha.posicoes||[]).forEach(function(p,idx){
        var rawId=p.id||p.codigo||p.ordem;
        var vid=rawId?String(rawId).trim():linha.nome+'-'+idx;
        cache[(linha.modal||'m')+':'+linha.nome+':'+vid]=p;
      });
      realtimePositionsByLine[linha.structureKey||((linha.modal||'')+':'+linha.nome)]=cache;
    });
    var linhas=(lastMapData.linhas||[]).map(function(linha){
      var key=linha.structureKey||((linha.modal||'')+':'+linha.nome);
      return Object.assign({},linha,{posicoes:updates[key]||[]});
    });
    window.updateMap(Object.assign({},lastMapData,{linhas:linhas,
      railVehicles:data.railVehicles||[],realtimeOnly:true,unified838:data.unified838===true,unifiedCodes:data.unifiedCodes||[]}));
  }
  if(movementDiagnostics){window.__r28WebPerformance=window.__r28WebPerformance||{ticks:0,maxTickMs:0};window.__r28WebPerformance.updates=(window.__r28WebPerformance.updates||0)+1;window.__r28WebPerformance.maxUpdateMs=Math.max(window.__r28WebPerformance.maxUpdateMs||0,performance.now()-updateStarted);}
};

function buildPhysicalPopup(v){
  var valid=v.serviceCode&&(v.lineState==='Informed'||v.lineState==='Inherited');
  var age=Date.now()-Date.parse(v.physicalAt);
  var location=physicalLocationLabels[v.location]||physicalLocationLabels.UncertainLocation;
  return buildPopup({nome:valid?'Linha '+v.serviceCode:'Linha não confirmada',cor:physicalLineColor(v),modal:v.modal},
    {id:v.originalVehicleId,timestamp:Date.parse(v.physicalAt),physicalOnly:true,presencaEstado:'fisica',
      backendUnified:true,lastObservedSpeedKmh:v.speedKmh,velocidade:age<gpsPolicy.currentSpeedMs?v.speedKmh:undefined,
      gpsAtrasado:age>=gpsPolicy.delayedMs,gpsWarning:age>=gpsPolicy.attenuatedMs?'\u00daltima posi\u00e7\u00e3o conhecida':age>=gpsPolicy.delayedMs?'GPS atrasado':null,
      presencaRotulo:age>gpsPolicy.publicMs?'Sem sinal':age>=gpsPolicy.attenuatedMs?'\u00daltima posi\u00e7\u00e3o conhecida':age>=gpsPolicy.delayedMs?'GPS atrasado':'GPS dispon\u00edvel',
      physicalLocation:location+' · Fonte GPS: ITS_CURRENT',lineOrigin:v.lineState==='Inherited'?'Linha herdada':valid?'Linha informada':'Linha não confirmada'},v.originalVehicleId,null);
}

window.updatePhysicalPresence=function(vehicles){
  lastPhysicalPresence=Array.isArray(vehicles)?vehicles:[];
  if(!map)return;
  pruneOperationalPhysicalWatermarks();
  var visible={};
  lastPhysicalPresence.forEach(function(v){
    if(typeof unified838Active!=='undefined'&&unifiedCodes.indexOf(v&&v.serviceCode)>=0&&v&&v.modal==='onibus')return;
    if(!v||!v.key||!Number.isFinite(v.latitude)||!Number.isFinite(v.longitude))return;
    var age=(Date.now()-Date.parse(v.physicalAt))/1000;
    if(!Number.isFinite(age)||age<0||age*1000>gpsPolicy.publicMs)return;
    var order=String(v.originalVehicleId||'').trim().toUpperCase();
    var operationalOrder=v.modal==='brt'&&order.indexOf('BRT-')!==0?'BRT-'+order:order;
    var opKey=vehicleIndexByOrder[operationalOrder],opMarker=opKey&&vehicleMarkers[opKey];
    if(opMarker){
      var dr=drState[opKey];
      if(dr && v.lineId && (v.lineState==='Informed'||v.lineState==='Inherited')
        && (lastMapData.linhas||[]).some(function(l){return l.linhaId===v.lineId && l.modal===v.modal && opKey.indexOf(v.modal+':'+l.nome+':')===0})
        && Date.parse(v.physicalAt)>dr.gpsTimestamp
        && (!dr.alternative||Date.parse(v.physicalAt)>=Date.parse(dr.alternative.physicalAt))){
        if(animFrames[opKey]&&dr.animationPosition!=null)dr.posicaoNaRota=dr.animationPosition;
        dr.alternative=v;stopAnim(opKey);
        var alternativeProgress=dr.posicaoNaRota!=null?roadVisualProgress(dr.lineCoords,{lat:v.latitude,lng:v.longitude},dr.posicaoNaRota,dr.routeMetres):null;
        if(dr.lineCoords&&dr.posicaoNaRota!=null&&(alternativeProgress==null||alternativeProgress<dr.posicaoNaRota)){dr.visualUncertain=true;}
        else{
          opMarker.setLngLat([v.longitude,v.latitude]);
          dr.posicaoNaRota=alternativeProgress;
          if(alternativeProgress==null){dr.lineCoords=null;dr.routeKey=null;dr.visualUncertain=true;}
        }
        opMarker.getElement().style.opacity=roadMarkerOpacity(opKey,Date.parse(v.physicalAt));
        opMarker._tutorial={lineId:v.lineId,modal:v.modal,timestamp:Date.parse(v.physicalAt),ambiguousPhysical:true,statusText:'Última posição conhecida'};
        var opPopup=vehiclePopups[opKey];
        if(opPopup)setPopupHTMLPreservingDetails(opPopup,buildPhysicalPopup(v));
      }
      return;
    }
    var watermark=operationalPhysicalWatermarks[v.modal+':'+operationalOrder];
    if(watermark&&Date.parse(v.physicalAt)<=watermark)return;
    visible[v.key]=true;
    var marker=physicalMarkers[v.key];
    if(!marker){
      var el=busIcon(physicalLineColor(v),null,v.modal);
      el.setAttribute('data-presence-kind','physical-vehicle');
      marker=new maplibregl.Marker({element:el,anchor:'center'})
        .setLngLat([v.longitude,v.latitude]).addTo(map);
      el.addEventListener('click',function(event){
        event.preventDefault();
        event.stopPropagation();
        var current=(lastPhysicalPresence||[]).find(function(item){return item.key===v.key});
        if(!current)return;
        if(marker._physicalPopup)marker._physicalPopup.remove();
        Object.keys(physicalMarkers).forEach(function(key){
          var other=physicalMarkers[key]._physicalPopup;if(other)other.remove();
        });
        Object.keys(vehiclePopups).forEach(function(key){vehiclePopups[key].remove()});
        marker._physicalPopup=new maplibregl.Popup({offset:18,closeButton:false}).setLngLat([current.longitude,current.latitude])
          .setHTML(buildPhysicalPopup(current)).addTo(map);
        refreshIcons();
        tutorialVehicleClicked('physical:'+v.key);
      });
      physicalMarkers[v.key]=marker;
    }
    if(tutorialNativeHighlight())tutorialSchedule();
    marker._tutorial={lineId:v.lineId,modal:v.modal,timestamp:Date.parse(v.physicalAt),statusText:physicalLocationLabels[v.location]||'Última posição conhecida'};
    marker._physicalAt=Date.parse(v.physicalAt);
    marker.setLngLat([v.longitude,v.latitude]);
    if(marker._physicalPopup&&marker._physicalPopup.isOpen())marker._physicalPopup.setLngLat([v.longitude,v.latitude]).setHTML(buildPhysicalPopup(v));
    applyVehiclePresentation(marker.getElement(),physicalLineColor(v),v.modal);
    marker.getElement().style.opacity=gpsMarkerOpacity(Date.parse(v.physicalAt));
    var line=v.serviceCode&&(v.lineState==='Informed'||v.lineState==='Inherited') ? 'Linha '+v.serviceCode+' ('+(v.lineState==='Inherited'?'herdada':'informada')+')' : 'Linha não confirmada';
    marker.getElement().title='Veículo '+order+' · '+line+' · GPS há '+Math.floor(age/60)+' min'+(age>=300?' · GPS atrasado':'')+' · '+(physicalLocationLabels[v.location]||physicalLocationLabels.UncertainLocation)+' · partida não confirmada';
  });
  Object.keys(physicalMarkers).forEach(function(key){
    if(!visible[key]){
      if(physicalMarkers[key]._physicalPopup)physicalMarkers[key]._physicalPopup.remove();
      physicalMarkers[key].remove();delete physicalMarkers[key];
      if(tutorialNativeHighlight())tutorialSchedule();
    }
  });
};

window.updateUser=updateUser;
window.focusOnVehicle=focusOnVehicle;
`;
}
