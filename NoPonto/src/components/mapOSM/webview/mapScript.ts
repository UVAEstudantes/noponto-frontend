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
var linesSourceId='lines-source',linesSolidLayerId='lines-solid',linesDashLayerId='lines-dash',linesSuaveLayerId='lines-suave';
var trafficSourceId='traffic-source',trafficLayerId='traffic-layer';
var poiLineSourceId='poi-line-source',poiLineLayerId='poi-line-layer';
var stopMarkersByKey={},stopCache=[],stopCacheKey='',poiMarker=null,poiDistanceMarker=null,poiMarkers={},poiCache=[];
var activeStopPopup=null,activeStopParadaId=null;
function postStopCardMessage(value){
  if(window.ReactNativeWebView&&window.ReactNativeWebView.postMessage){
    window.ReactNativeWebView.postMessage(JSON.stringify(value));
  }
}
function fecharCardParada(){
  var popup=activeStopPopup,paradaId=activeStopParadaId;
  activeStopPopup=null;activeStopParadaId=null;
  if(popup&&popup.remove)popup.remove();
  else if(paradaId)postStopCardMessage({type:'stop_card_close',paradaId:paradaId});
}
window.fecharCardParada=fecharCardParada;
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
var indicatorStyles={onibus:'padrao',brt:'padrao',trem:'padrao',metro:'padrao',vlt:'padrao',barca:'padrao'};
function applyVehiclePresentation(el,color,modal){
  modal=String(modal||'onibus').toLowerCase();
  if(modal!=='onibus'&&modal!=='brt'&&modal!=='trem'&&modal!=='metro'&&modal!=='vlt'&&modal!=='barca')return;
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
    event.preventDefault();event.stopPropagation();fecharCardParada();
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

var railSourceSignature='',railSourceStructuralSignature='',railSourceLastSet=0,railSourceTimer=null,railWakeTimer=null;
function updateRailVehicles(now){
  var source=map&&map.getSource('rail-vehicles');if(!source||!source.setData)return false;
  var features=[],moving=false,sourceParts=[],structuralParts=[];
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
    structuralParts.push(key+':'+run.state+':'+(now>Date.parse(run.freshUntilUtc)));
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
  var signature=sourceParts.join('|'),structuralSignature=structuralParts.join('|');
  if((features.length||railSourceHasFeatures)&&signature!==railSourceSignature){
    var structuralChanged=structuralSignature!==railSourceStructuralSignature;
    if(structuralChanged||now-railSourceLastSet>=500){
      if(railSourceTimer){clearTimeout(railSourceTimer);railSourceTimer=null}
      railSourceSignature=signature;railSourceStructuralSignature=structuralSignature;railSourceLastSet=now;
      source.setData({type:'FeatureCollection',features:features});
      railSourceHasFeatures=features.length>0;
    }else if(!railSourceTimer){
      railSourceTimer=setTimeout(function(){railSourceTimer=null;if(mapaAtivo)updateRailVehicles(Date.now())},500-(now-railSourceLastSet));
    }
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
  var destination=run.destinationName&&!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(run.destinationName)?destinoPrincipal(run.destinationName):null;
  var departure=run.secondsToDeparture;
  var primary='';
  if(run.isAtOriginTerminal){primary=departure===0?'Saindo agora':typeof departure==='number'?'Saída em '+Math.max(1,Math.ceil(departure/60))+' min':'No terminal'}
  else if(run.nextStationName){primary='Próxima: '+destinoPrincipal(run.nextStationName)+(typeof run.secondsToNextStation==='number'?' · '+Math.max(1,Math.ceil(run.secondsToNextStation/60))+' min':'')}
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
    '<div class="popup-stat" data-field="next-station"><i data-lucide="flag"></i><div class="popup-stat-value">'+escapeHtml(destinoPrincipal(run.nextStationName)||destination||'-')+'</div><div class="popup-stat-label">Próxima estação</div></div></div>'+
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
// Destino operacional vem como "Terminal :: plataforma"; o passageiro ve
// so a parte principal, como nas demais telas.
function destinoPrincipal(value){return value?String(value).split('::')[0].trim():value}
function railElapsed(value){var seconds=Math.max(0,Math.floor((Date.now()-Date.parse(value))/1000));if(seconds<5)return'agora';if(seconds<60)return'há '+seconds+'s';var minutes=Math.floor(seconds/60),rest=seconds%60;return'há '+minutes+'min'+(rest?' '+rest+'s':'')}

function startRailAnimation(){
  if(!mapaAtivo||railAnimation||!Object.keys(railRuns).length)return;
  if(railWakeTimer){clearTimeout(railWakeTimer);railWakeTimer=null}
  function frame(ts){
    railAnimation=null;
    if(!mapaAtivo||!Object.keys(railRuns).length)return;
    if(ts-railLastFrame<75){railWakeTimer=setTimeout(function(){railWakeTimer=null;startRailAnimation()},75-(ts-railLastFrame));return}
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
  if(dr.visualAhead&&(dr.confirmedRouteRegression||(dr.reconcileDebt||0)>5))return true;
  if(dr.backendUnified){
    return !dr.alternative&&dr.backendMotionEligible&&now<dr.projectionUntil
      &&now<dr.backendValidUntil&&!!dr.lineCoords&&dr.posicaoNaRota!=null&&dr.posicaoNaRota<1
      &&dr.velocidade>=1&&!animFrames[key]
      &&(dr.projectedMetres||0)<(dr.projectionMaxMetres||gpsPolicy.maxProjectionMetres);
  }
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
      if(dr._opacity!==opacity){dr._opacity=opacity;if(!marcadorForaDaArea(dr.marker))dr.marker.getElement().style.opacity=opacity}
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
          stopAnim(key);if(!marcadorForaDaArea(dr.marker))dr.marker.setLngLat([physical[1],physical[0]]);dr.posicaoNaRota=estimate;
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
      // Fora da area observada o estado avanca igual, mas sem escrever no
      // DOM: ao voltar, o moveend reposiciona pela posicao ja avancada.
      if(!marcadorForaDaArea(dr.marker)){
        var coord=interpolarNaRota(dr.lineCoords,dr.posicaoNaRota);
        if(coord){dr.marker.setLngLat([coord[1],coord[0]]);roadMovement.positionWrites++;
          var h=headingNaRota(dr.lineCoords,dr.posicaoNaRota);
          if(typeof h==='number')updateRoadHeading(key,dr.marker,h);}
      }
    });
    if(movementDiagnostics){window.__r28WebPerformance=window.__r28WebPerformance||{ticks:0,maxTickMs:0};window.__r28WebPerformance.ticks++;window.__r28WebPerformance.maxTickMs=Math.max(window.__r28WebPerformance.maxTickMs,performance.now()-tickStarted);}
    reportRoadMovement(now);
    var anyActive=Object.keys(drState).some(function(key){return drVehicleActive(key,drState[key],now)});
    if(!anyActive){
      clearInterval(drInterval);drInterval=null;scheduleDrWake(now);
    }
  },200);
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

function stopAnim(key){
  var anim=animFrames[key];if(!anim)return;
  if(typeof anim==='number')cancelAnimationFrame(anim);
  else{if(anim.raf)cancelAnimationFrame(anim.raf);if(anim.timer)clearTimeout(anim.timer)}
  delete animFrames[key];
}

function animateTo(key,marker,dest,ms,routeFrom,routeTo){
  stopAnim(key);
  // Fora de foco nao anima: posiciona direto e o proximo update reconcilia.
  if(!mapaAtivo||marcadorForaDaArea(marker)){marker.setLngLat([dest.lng,dest.lat]);return}
  if(drState[key]){drState[key].animationPosition=routeFrom!=null?routeFrom:null;drState[key].forwardDurationMs=ms;}
  var start=marker.getLngLat();
  var dx=start.lng-dest.lng,dy=start.lat-dest.lat;
  if(Math.sqrt(dx*dx+dy*dy)<0.000005){marker.setLngLat([dest.lng,dest.lat]);return}
  // Saltos incompatíveis com movimento contínuo devem corrigir posição, não
  // atravessar visualmente bairros inteiros entre duas amostras.
  if(routeFrom==null&&distanceMeters({lat:start.lat,lng:start.lng},dest)>1500){marker.setLngLat([dest.lng,dest.lat]);return}
  var t0=performance.now(),lastStep=0;
  function step(ts){
    var now=typeof ts==='number'?ts:performance.now();
    var p=Math.max(0,Math.min((performance.now()-t0)/ms,1));
    // Mesmo ritmo do trem: movimento real continua, sem RAF cheio por veiculo.
    if(p<1&&lastStep&&now-lastStep<75){
      animFrames[key]={timer:setTimeout(function(){animFrames[key]={raf:requestAnimationFrame(step)}},75-(now-lastStep))};
      return;
    }
    lastStep=now;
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
    if(p<1)animFrames[key]={raf:requestAnimationFrame(step)};
    else{
      delete animFrames[key];
      // O loop de projecao para enquanto todos os veiculos animam, pois
      // nenhum esta ativo para ele; sem religar aqui, o marcador fica na
      // posicao do GPS ate o proximo delta com mudanca, que pode nao vir
      // enquanto a fonte repete o mesmo fix.
      startDR();
    }
  }
  animFrames[key]={raf:requestAnimationFrame(step)};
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

function stopIcon(color,modal,destaque){
  var el=document.createElement('div');
  var isTrain=(modal||'').toLowerCase()==='trem';
  el.className='stop-marker'+(isTrain?' stop-train':'')+(destaque?' stop-'+destaque:'');
  el.dataset.destaque=destaque||'';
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

// Area observada com folga: marcador fora dela nao precisa de DOM visivel
// nem de escrita de posicao a cada tick. A folga evita piscar na borda ao
// arrastar devagar; quem volta para a area e reposicionado no moveend.
function boundsComFolga(folga){
  if(!map||!map.getBounds)return null;
  var b=map.getBounds();if(!b||!b.getWest)return b;
  var dx=(b.getEast()-b.getWest())*folga,dy=(b.getNorth()-b.getSouth())*folga;
  return {west:b.getWest()-dx,east:b.getEast()+dx,south:b.getSouth()-dy,north:b.getNorth()+dy,
    contains:function(c){return c[0]>=this.west&&c[0]<=this.east&&c[1]>=this.south&&c[1]<=this.north}};
}
function marcadorForaDaArea(marker){
  return !!(marker&&marker.getElement&&marker.getElement().dataset.foraDaArea==='1');
}
function atualizarVisibilidadeVeiculos(){
  if(!map)return;
  var area=boundsComFolga(0.25);if(!area)return;
  [vehicleMarkers,railMarkers,physicalMarkers].forEach(function(grupo){
    Object.keys(grupo).forEach(function(key){
      var marker=grupo[key];if(!marker||!marker.getLngLat||!marker.getElement)return;
      var pos=marker.getLngLat();if(!pos)return;
      var popup=vehiclePopups[key]||marker._physicalPopup;
      var popupAberto=popup&&popup.isOpen&&popup.isOpen();
      var fora=!popupAberto&&!area.contains([pos.lng,pos.lat]);
      var el=marker.getElement();
      var valor=fora?'1':'0';
      if(el.dataset.foraDaArea!==valor){
        el.dataset.foraDaArea=valor;
        el.style.display=fora?'none':'';
        // Voltou para a area: a posicao avancou sem escrita no DOM, entao
        // sincroniza uma vez em vez de mostrar o ponto antigo.
        var dr=drState[key];
        if(!fora&&dr&&dr.lineCoords&&dr.posicaoNaRota!=null){
          var coord=interpolarNaRota(dr.lineCoords,dr.posicaoNaRota);
          if(coord)marker.setLngLat([coord[1],coord[0]]);
        }
      }
    });
  });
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

function stopHitSizeForZoom(zoom){
  if(zoom>=15)return 48;
  if(zoom>=14)return 36;
  if(zoom>=13)return 26;
  return 18;
}

function applyStopStyle(el,zoom,modal,destaque){
  if(!el)return;
  var opacidade=stopOpacityForZoom(zoom,modal);
  var escala=stopScaleForZoom(zoom,modal);
  // Parada da rota planejada nao some no zoom afastado: e o caminho
  // que a pessoa esta seguindo. Destaques ficam maiores ainda.
  if(destaque==='antes'){opacidade=Math.max(opacidade,0.85);escala=Math.min(Math.max(escala,0.8),0.9);}
  else if(destaque==='rota'){opacidade=Math.max(opacidade,0.9);escala=Math.max(escala,1.05);}
  else if(destaque){opacidade=1;escala=Math.max(escala,1.15);}
  el.style.setProperty('--stop-opacity',String(opacidade));
  el.style.setProperty('--stop-scale',String(escala));
  el.style.setProperty('--stop-hit',Math.max(stopHitSizeForZoom(zoom),destaque?36:0)+'px');
}

function poiIcon(iconName,color,fundo,selecionado){
  var icon=iconName||'map-pin';
  var el=document.createElement('div');
  el.className='poi-marker'+(selecionado?' poi-marker-selecionado':'');
  el.style.setProperty('--c',color);
  if(fundo)el.style.setProperty('--poi-fundo',fundo);
  el.innerHTML='<span class="poi-marker-inner"><i data-lucide="'+icon+'"></i></span>';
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
  // Mesmo desenho do seletor de modal do app (MaterialCommunityIcons:
  // bus, bus-side, train, subway, tram, ferry), para o card da parada
  // no mapa falar a mesma lingua visual do filtro.
  var m=String(modal||'onibus').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  if(m==='barcas'||m==='ferry')m='barca';
  if(m==='onibus'||m==='bus')m='onibus';
  var paths={
    onibus:'M384 213H128V320H384ZM352 85Q339 85 329.5 94.5Q320 104 320.0 117.5Q320 131 329.5 140.0Q339 149 352.0 149.0Q365 149 374.5 140.0Q384 131 384.0 117.5Q384 104 374.5 94.5Q365 85 352 85ZM160 85Q147 85 137.5 94.5Q128 104 128.0 117.5Q128 131 137.5 140.0Q147 149 160.0 149.0Q173 149 182.5 140.0Q192 131 192.0 117.5Q192 104 182.5 94.5Q173 85 160 85ZM85 107Q85 79 107 59V21Q107 12 113.0 6.0Q119 0 128 0H149Q158 0 164.5 6.0Q171 12 171 21V43H341V21Q341 12 347.5 6.0Q354 0 363 0H384Q393 0 399.0 6.0Q405 12 405 21V59Q427 79 427 107V320Q427 371 377 391Q339 405 256.0 405.0Q173 405 135 391Q85 371 85 320Z',
    brt:'M64 320Q46 320 33.5 307.5Q21 295 21 277V128H64Q64 101 82.5 82.5Q101 64 128.0 64.0Q155 64 173.5 82.5Q192 101 192 128H320Q320 101 338.5 82.5Q357 64 384.0 64.0Q411 64 429.5 82.5Q448 101 448 128H491V277Q491 295 478.5 307.5Q466 320 448 320ZM53 288H139V235H53ZM171 288H256V235H171ZM288 288H373V235H288ZM405 288H459V171L405 213ZM128 160Q141 160 150.5 150.5Q160 141 160.0 128.0Q160 115 150.5 105.5Q141 96 128.0 96.0Q115 96 105.5 105.5Q96 115 96.0 128.0Q96 141 105.5 150.5Q115 160 128 160ZM384 160Q397 160 406.5 150.5Q416 141 416.0 128.0Q416 115 406.5 105.5Q397 96 384.0 96.0Q371 96 361.5 105.5Q352 115 352.0 128.0Q352 141 361.5 150.5Q371 160 384 160Z',
    trem:'M256 405Q178 405 139 391Q85 371 85 320V117Q85 86 107.0 64.5Q129 43 160 43L128 11V0H176L218 43H299L341 0H384V11L352 43Q383 43 405.0 64.5Q427 86 427 117V320Q427 371 377 391Q339 405 256 405ZM160 85Q147 85 137.5 94.5Q128 104 128.0 117.5Q128 131 137.5 140.0Q147 149 160.0 149.0Q173 149 182.5 140.0Q192 131 192.0 117.5Q192 104 182.5 94.5Q173 85 160 85ZM235 235H128V320H235ZM277 235V320H384V235ZM352 85Q339 85 329.5 94.5Q320 104 320.0 117.5Q320 131 329.5 140.0Q339 149 352.0 149.0Q365 149 374.5 140.0Q384 131 384.0 117.5Q384 104 374.5 94.5Q365 85 352 85Z',
    metro:'M181 128Q190 128 196.5 122.0Q203 116 203.0 107.0Q203 98 196.5 91.5Q190 85 181.0 85.0Q172 85 166.0 91.5Q160 98 160.0 107.0Q160 116 166.0 122.0Q172 128 181 128ZM149 256H363V149H149ZM331 128Q340 128 346.0 122.0Q352 116 352.0 107.0Q352 98 346.0 91.5Q340 85 331.0 85.0Q322 85 315.5 91.5Q309 98 309.0 107.0Q309 116 315.5 122.0Q322 128 331 128ZM384 109V256Q384 294 347 309Q318 320 256 320Q197 320 168 309Q128 294 128 256V109Q128 86 144.5 69.5Q161 53 184 53L160 29V21H196L228 53H288L320 21H352V29L328 53Q351 53 367.5 69.5Q384 86 384 109ZM380 388Q422 372 445.5 338.0Q469 304 469 259V-21H43V259Q43 304 66.5 338.0Q90 372 132 388Q158 399 194 402Q219 405 256.0 405.0Q293 405 318 402Q354 399 380 388Z',
    vlt:'M405 87V267Q405 308 368 326Q339 340 277 341L293 373H363V405H149V373H251L235 341Q176 339 146 325Q107 307 107 267V87Q107 64 123.0 46.0Q139 28 162 23L128 -11V-21H176L218 21H299L341 -21H384V-11L352 21H350Q376 21 390.5 39.5Q405 58 405 87ZM256 53Q243 53 233.5 62.5Q224 72 224.0 85.5Q224 99 233.5 108.0Q243 117 256.0 117.0Q269 117 278.5 108.0Q288 99 288.0 85.5Q288 72 278.5 62.5Q269 53 256 53ZM363 149H149V256H363Z',
    barca:'M128 320H384V236L256 277L128 236ZM84 43H85Q110 43 133 55Q153 66 171 85Q188 66 209 55Q232 43 256.0 43.0Q280 43 303 55Q324 66 341 85Q359 66 379 55Q402 43 427 43H428L468 185Q471 193 467.0 201.5Q463 210 454 212L427 221V320Q427 338 414.5 350.5Q402 363 384 363H320V427H192V363H128Q110 363 97.5 350.5Q85 338 85 320V221L58 212Q49 210 45.0 201.5Q41 193 44 185ZM427 0Q382 0 341 28Q302 1 256.0 1.0Q210 1 171 28Q130 0 85 0H43V-43H85Q129 -43 171 -21Q211 -42 256.0 -42.0Q301 -42 341 -21Q383 -43 427 -43H469V0Z'
  };
  var d=paths[m]||paths.onibus;
  return '<svg class="modal-icon" viewBox="0 0 512 512" fill="currentColor" aria-hidden="true"><path transform="translate(0 448) scale(1 -1)" d="'+d+'"/></svg>';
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
  if(sentido)sentido=destinoPrincipal(sentido);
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
  var ordemLabel=linha.modal==='barca'?'Estimado':(ordemRaw!=null?String(ordemRaw):'-');
  var speedHtml=speed!==null?Math.round(speed)+' km/h':'-';
  var prox=p.proximaParadaNome?destinoPrincipal(p.proximaParadaNome):'-';
  if(p.proximaParadaNome&&p.contextConfidence&&p.contextConfidence!=='confirmed')prox+=' (prov\u00e1vel)';
  var dist=p.distanciaProximaParadaMetros!=null?Math.round(p.distanciaProximaParadaMetros)+' m':'-';
  var iconSvg=modalIconSvg(linha.modal);
  var roadStats='';
  var roadStatCount=0;
  if(p.backendUnified&&movementDiagnostics&&window.__r28Debug===true){
    roadStatCount++;roadStats+='<div class="popup-stat"><div class="popup-stat-label">Fonte GPS: '+escapeHtml(p.unifiedSource||'-')+'</div></div>';
    var contextLabel=p.contextConfidence==='confirmed'?'Viagem confirmada':p.contextConfidence==='retained'?'Contexto GTFS recente; viagem sem confirma\u00e7\u00e3o atual':p.contextConfidence==='inferred'?'Sentido estimado por deslocamento':null;
    if(contextLabel){roadStatCount++;roadStats+='<div class="popup-stat"><div class="popup-stat-label">'+contextLabel+'</div></div>';}
  }
  if(speed!==null){roadStatCount++;roadStats+='<div class="popup-stat" data-live-speed="true"><i data-lucide="gauge"></i><div class="popup-stat-value">'+speedHtml+'</div><div class="popup-stat-label" data-speed-label="true" data-speed-estimated="'+(estimatedSpeed?'true':'false')+'">'+(p.backendUnified&&(p.velocidade==null||Date.now()-(p.speedObservedAt||tsMs)>=gpsPolicy.currentSpeedMs)?'\u00daltima velocidade':'Velocidade')+(estimatedSpeed?' estimada':'')+'</div></div>';}
  if(p.distanciaProximaParadaMetros!=null){roadStatCount++;roadStats+='<div class="popup-stat"><i data-lucide="map-pin"></i><div class="popup-stat-value">'+dist+'</div><div class="popup-stat-label">Distância</div></div>';}
  if(p.proximaParadaNome)roadStats+='<div class="popup-stat" data-field="next-stop">'+(linha.modal==='barca'?modalIconSvg('barca'):'<i data-lucide="bus-front"></i>')+' <div class="popup-stat-value">'+escapeHtml(prox)+'</div><div class="popup-stat-label">'+(linha.modal==='barca'?'Próxima estação':'Próxima parada')+'</div></div>';
  if(p.physicalOnly&&movementDiagnostics&&window.__r28Debug===true)roadStats+='<div class="popup-stat"><div class="popup-stat-label">Viagem não confirmada</div></div>';
  var motionKey=linha.modal+':'+linha.nome+':'+vid,dr=drState[motionKey];
  var freshness=gpsFreshness(tsMs==null?NaN:tsMs,Date.now(),!!p.locationUncertain||!!p.physicalOnly||!!(dr&&dr.visualUncertain));
  var spatialUncertain=!!p.locationUncertain||!!(dr&&dr.visualUncertain);
  var freshnessText='Frescor temporal do GPS: '+freshness.label+(p.physicalOnly?' \u00b7 Trajeto n\u00e3o confirmado':'')+(spatialUncertain?' \u00b7 Localiza\u00e7\u00e3o incerta':'')+(dr&&(dr.projectedMetres>1||dr.visualAhead)?' \u00b7 Posi\u00e7\u00e3o estimada':'')+'. '+gpsFreshnessHelp;
  var freshnessHtml='<details class="gps-freshness" data-key="'+escapeHtml(motionKey)+'" data-uncertain="'+!!p.locationUncertain+'" data-route-unknown="'+!!p.physicalOnly+'" data-icon="'+freshness.icon+'" aria-label="'+escapeHtml(freshnessText)+'" title="'+escapeHtml(freshnessText)+'" style="color:'+freshness.color+'"><summary aria-label="Explicar frescor GPS">'+gpsSignalHtml(freshness.icon)+'</summary><div class="gps-freshness-help">'+gpsFreshnessPanel(freshness,p.timestamp,spatialUncertain)+'</div></details>';
  var html='<div class="popup-card'+(linha.modal==='barca'?' popup-card-barca':'')+'" data-road="true" data-empty-details="'+(!roadStats)+'" id="'+popupId+'">';
  html+='<div class="popup-header">';
  html+='<div class="popup-indicator" style="--c:'+corFinal+'">'+iconSvg+'</div>';
  html+='<div class="popup-main">';
  var turisticaBarca=linha.modal==='barca'&&(linha.turistica||/tur.stica/i.test(String(linha.nome||'')+' '+String(linha.descricao||'')));
  var tituloPopup=linha.modal==='barca'?String(linha.nome||'').replace(/\s*\(tur.stica\)\s*/gi,' ').trim():linha.nome;
  html+='<div class="popup-title-row"><div class="popup-title">'+escapeHtml(tituloPopup)+'</div><span class="popup-vehicle" style="--c:'+corFinal+'">'+escapeHtml(ordemLabel)+'</span>'+(linha.modal==='barca'?'':freshnessHtml)+'</div>';
  html+='<div class="popup-sub">'+escapeHtml(sentido ? 'Sentido: '+sentido : 'Sentido desconhecido')+'</div>';
  html+='</div>';
  html+='</div>';
  if(linha.modal==='barca'){
    // Sem GPS publico: posicao interpolada entre saida programada e chegada media.
    html+='<div class="popup-meta popup-meta-barca"><span class="popup-status">Estimativa pela grade</span>'+(turisticaBarca?'<span class="popup-status">Turística</span>':'')+'<span class="popup-time">Sem tempo real</span></div>';
  }else{
    html+='<div class="popup-meta"><span class="popup-status" data-stale="'+(p.locationUncertain||p.physicalOnly?'true':'false')+'" style="'+(p.locationUncertain||p.physicalOnly?'color:#b7791f':'')+'">'+escapeHtml(passengerStatusLabel(p.presencaRotulo||'Ao vivo'))+'</span><span class="popup-time">GPS há '+tempoHtml+'</span><span class="gps-warning">'+escapeHtml(p.gpsWarning||'')+'</span></div>';
  }
  // Barca igual aos outros modais: detalhes atras do mostrar/esconder,
  // nao abertos de cara ocupando o card.
  html+='<div class="popup-toggle" data-target="'+detailsId+'" onclick="toggleDetails(this,event)">'+
        '<span class="toggle-label">Mais detalhes</span><span class="toggle-chevron"></span></div>';
  html+='<div class="popup-details'+(linha.modal==='barca'?' popup-details-barca':'')+'" id="'+detailsId+'">';
  html+='<div class="popup-stats" data-stat-count="'+roadStatCount+'">'+roadStats+'</div>';
  html+='</div>';
  html+='</div>';
  return html;
}

function buildStopPopup(parada,modal){
  var nome=(parada&&parada.nome)?parada.nome:'Parada';
  var ordem=parada&&parada.destaqueRota==='antes'?'Parada antes do embarque':'Ponto de embarque';
  var coresModal={onibus:'#A65D00',brt:'#036A99',trem:'#7E22CE',metro:'#0F766E',vlt:'#BE185D',barca:'#075985'};
  var m=String(modal||'onibus').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  if(m==='barcas'||m==='ferry')m='barca';
  var cor=coresModal[m]||coresModal.onibus;
  var html='<div class="stop-popup"><div class="stop-popup-icon" style="color:'+cor+';background:color-mix(in srgb,'+cor+' 14%,var(--popup-surface))">'+modalIconSvg(modal)+'</div><div class="stop-popup-copy">';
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
    // Trecho antes do embarque (dash 2): cinza tracejado fino,
    // embaixo do tracado principal, mas perceptivel: e ele que
    // mostra de onde o veiculo vem e quao longe ainda esta.
    map.addLayer({id:linesSuaveLayerId,type:'line',source:linesSourceId,filter:['==',['get','dash'],2],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':['get','color'],'line-width':['get','width'],'line-opacity':0.55,'line-dasharray':[2,1.6]}});
    map.addLayer({id:linesSolidLayerId,type:'line',source:linesSourceId,filter:['==',['get','dash'],0],paint:{'line-color':['get','color'],'line-width':['get','width'],'line-opacity':0.65}});
    map.addLayer({id:linesDashLayerId,type:'line',source:linesSourceId,filter:['==',['get','dash'],1],paint:{'line-color':['get','color'],'line-width':['get','width'],'line-opacity':0.9,'line-blur':0.2,'line-dasharray':[2.2,1.4]}});
  }else if(!map.getLayer(linesSuaveLayerId)){
    map.addLayer({id:linesSuaveLayerId,type:'line',source:linesSourceId,filter:['==',['get','dash'],2],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':['get','color'],'line-width':['get','width'],'line-opacity':0.55,'line-dasharray':[2,1.6]}},linesSolidLayerId);
  }
  if(!map.getSource(poiLineSourceId)){
    map.addSource(poiLineSourceId,{type:'geojson',data:emptyGeo()});
    map.addLayer({id:poiLineLayerId,type:'line',source:poiLineSourceId,paint:{'line-color':['get','color'],'line-width':2,'line-opacity':0.9,'line-dasharray':[6,6]}});
  }
}

function ensureCamadasExtras(){
  ensureLayers();
  if(!map)return;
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
  // Estilo novo recria camadas: o proximo update precisa reaplicar o tema.
  temaMapaSignature='';
  if(!map||!mapReady)return;
  ensureCamadasExtras();
  setLinesData(lastLineFeatures);
  if(lastPoiLine)setPoiLine(lastPoiLine.coords,lastPoiLine.color);
  setTraffic(trafficVisivel);
  setLineOpacity(isDark);
  lastAccuracySignature='';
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
    parts.push((l.nome||'')+':'+l.paradas.length+':'+(l.cor||'')+':'+l.paradas.map(function(p){return (p.paradaId||'')+(p.destaqueRota?'/'+p.destaqueRota:'')}).join(','));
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
      if(!key)continue;
      var prioridade={antes:1,rota:2,desembarque:3,embarque:4,troca:5,final:6};
      // Parada antes do embarque e cinza, nao a cor da linha.
      var corParada=p.destaqueRota==='antes'?'#6B7280':color;
      var existente=seen[key];
      if(existente){
        // Mesma parada em duas pernas (troca): fica o maior destaque.
        if((prioridade[p.destaqueRota]||0)>(prioridade[existente.destaque]||0)){
          existente.destaque=p.destaqueRota;existente.parada=p;existente.color=corParada;existente.modal=l.modal||existente.modal;
        }
        continue;
      }
      var item={key:key,parada:p,lat:lat,lng:lng,color:corParada,modal:l.modal||'onibus',destaque:p.destaqueRota||null};
      seen[key]=item;
      list.push(item);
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
      if(existing.el&&(existing.el.dataset.destaque||'')!==(stop.destaque||'')){
        var novo=stopIcon(stop.color,stop.modal,stop.destaque);
        existing.el.className=novo.className;existing.el.dataset.destaque=stop.destaque||'';
        existing.el.innerHTML=novo.innerHTML;
      }
      if(existing.el)applyStopStyle(existing.el,zoom,stop.modal,stop.destaque);
      visible[key]=true;
      return;
    }
    var el=stopIcon(stop.color,stop.modal,stop.destaque);
    applyStopStyle(el,zoom,stop.modal,stop.destaque);
    var marker=new maplibregl.Marker({element:el,anchor:'center'}).setLngLat([stop.lng,stop.lat]);
    var popup=new maplibregl.Popup({offset:16,closeButton:false,closeOnClick:true}).setHTML(buildStopPopup(stop.parada,stop.modal));
    popup._paradaId=stop.parada&&stop.parada.paradaId;
    if(popup.on){
      popup.on('open',function(){
        activeStopPopup=popup;activeStopParadaId=popup._paradaId;refreshIcons();
        var root=popup.getElement&&popup.getElement();
        var card=root&&root.querySelector('.stop-popup');
        if(card&&!card.dataset.stopCardBound){
          card.dataset.stopCardBound='true';
          card.setAttribute('role','button');
          card.setAttribute('aria-label','Ver próximos veículos nesta parada');
          card.addEventListener('click',function(event){
            event.preventDefault();event.stopPropagation();
            postStopCardMessage({type:'stop_card_click',parada:stop.parada});
          });
        }
      });
      popup.on('close',function(){
        if(activeStopPopup===popup){activeStopPopup=null;activeStopParadaId=null;}
        if(!popup._suppressCloseNotice&&popup._paradaId){
          postStopCardMessage({type:'stop_card_close',paradaId:popup._paradaId});
        }
      });
    }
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

  var candidatas=[];
  for(var j=0;j<stopCache.length;j++){
    var s2=stopCache[j];
    if(!inBounds(s2.lat,s2.lng))continue;
    var ehTutorial=tutorialRequest&&tutorialRequest.kind==='stop'&&tutorialVehicleId==='stop:'+s2.key;
    var ehAtiva=activeStopParadaId!=null&&s2.parada&&String(s2.parada.paradaId)===String(activeStopParadaId);
    // Zoom out onde a parada ficaria invisivel (opacidade zero): nem cria
    // o marcador. Antes eram dezenas de DOM transparentes disputando frame.
    if(stopOpacityForZoom(zoom,s2.modal)===0&&!ehTutorial&&!ehAtiva&&!s2.destaque)continue;
    var tf=thinFactors[s2.modal];
    if(tf==null){tf=stopThinningFactor(zoom,s2.modal);thinFactors[s2.modal]=tf;}
    if(tf>1&&!s2.destaque){
      var h=hashString(String(s2.key));
      if(h%tf!==0&&!ehTutorial&&!ehAtiva)continue;
    }
    candidatas.push(s2);
  }
  // Teto de marcadores de parada na tela: linha longa em zoom medio nao
  // precisa de centenas de pontos colados. Corte deterministico por hash,
  // estavel entre movimentos, preservando tutorial e parada ativa.
  var TETO_PARADAS=140;
  if(candidatas.length>TETO_PARADAS){
    var peso=function(s){return s.destaque==='antes'?2:s.destaque&&s.destaque!=='rota'?0:s.destaque?1:2};
    candidatas.sort(function(a,b){return peso(a)-peso(b)||hashString(String(a.key))-hashString(String(b.key))});
    candidatas=candidatas.slice(0,TETO_PARADAS);
  }
  candidatas.forEach(ensureStopMarker);

  Object.keys(stopMarkersByKey).forEach(function(k){
    if(!visible[k]){
      var popupRemovido=stopMarkersByKey[k].marker.getPopup&&stopMarkersByKey[k].marker.getPopup();
      if(popupRemovido)popupRemovido._suppressCloseNotice=true;
      stopMarkersByKey[k].marker.remove();
      delete stopMarkersByKey[k];
      if(tutorialNativeHighlight()&&tutorialRequest.kind==='stop')tutorialSchedule();
    }
  });
}

function clearStops(){
  Object.keys(stopMarkersByKey).forEach(function(k){
    var popupRemovido=stopMarkersByKey[k].marker.getPopup&&stopMarkersByKey[k].marker.getPopup();
    if(popupRemovido)popupRemovido._suppressCloseNotice=true;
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
  var el=poiIcon(icon,color,payload.fundo,true);
  poiMarker=new maplibregl.Marker({element:el,anchor:'bottom'}).setLngLat([poi.lng,poi.lat]).addTo(map);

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

function clearPois(){
  Object.keys(poiMarkers).forEach(function(chave){poiMarkers[chave].remove()});
  poiMarkers={};poiCache=[];
}

// POIs no mapa por area observada e zoom: fora da tela nao vira marcador e,
// em zoom out, POIs proximos viram um agrupamento com a quantidade (tocar
// aproxima). O agrupamento usa grade geografica fixa por nivel de zoom,
// calculada sobre todos os POIs e nao sobre a area visivel: arrastar ou girar
// sem mudar de nivel nao muda quantidade nem posicao de agrupamento nenhum,
// so mostra/esconde os que entram e saem da tela. Sem isso, linha longa
// desenhava centenas de pins DOM colados e invisiveis, travando o mapa.
function renderPoisMapa(){
  if(!map)return;
  var zoom=map.getZoom?map.getZoom():15;
  var area=boundsComFolga(0.15);
  var nivel=Math.floor(zoom);
  // Celula pequena de proposito: agrupar so o que esta colado na tela.
  // Pin individual ja no zoom 14; abaixo, celula de 36 a 64px.
  var celulaPx=nivel>=14?0:nivel>=13?36:nivel>=12?44:nivel>=11?52:64;
  var escala=256*Math.pow(2,nivel);
  var grupos={};
  poiCache.forEach(function(item){
    if(!item||item.lat==null||item.lng==null)return;
    var chave='solo:'+item.poiId;
    var celula=null;
    if(celulaPx>0){
      // Coordenada de mundo Web Mercator no nivel inteiro de zoom: a celula
      // e a mesma independente de onde a tela esta ou da rotacao do mapa.
      var x=(item.lng+180)/360*escala;
      var seno=Math.max(-0.9999,Math.min(0.9999,Math.sin(item.lat*Math.PI/180)));
      var y=(0.5-Math.log((1+seno)/(1-seno))/(4*Math.PI))*escala;
      var cx=Math.floor(x/celulaPx),cy=Math.floor(y/celulaPx);
      chave='cel:'+nivel+':'+cx+':'+cy;
      celula={cx:cx,cy:cy};
    }
    if(!grupos[chave])grupos[chave]={itens:[],celula:celula};
    grupos[chave].itens.push(item);
  });
  var desejados={};
  Object.keys(grupos).forEach(function(chave){
    var grupo=grupos[chave],itens=grupo.itens;
    var lat=0,lng=0;
    itens.forEach(function(i){lat+=i.lat;lng+=i.lng});
    lat/=itens.length;lng/=itens.length;
    if(area){
      if(grupo.celula){
        // Mostra o agrupamento quando a celula dele encosta na area
        // observada, mesmo com o centro ainda fora da tela.
        var oeste=grupo.celula.cx*celulaPx/escala*360-180;
        var leste=(grupo.celula.cx+1)*celulaPx/escala*360-180;
        var norte=Math.atan(Math.sinh(Math.PI*(1-2*grupo.celula.cy*celulaPx/escala)))*180/Math.PI;
        var sul=Math.atan(Math.sinh(Math.PI*(1-2*(grupo.celula.cy+1)*celulaPx/escala)))*180/Math.PI;
        if(leste<area.west||oeste>area.east||norte<area.south||sul>area.north)return;
      }else if(!area.contains([lng,lat]))return;
    }
    desejados[chave]=true;
    // Marcador que ja existe fica como esta: arrastar nao recria nada.
    if(poiMarkers[chave])return;
    if(itens.length===1){
      var item=itens[0];
      var el=poiIcon(item.icone||'map-pin',item.cor||'#b45309',item.fundo,false);
      el.setAttribute('role','button');
      el.setAttribute('aria-label',item.nome||'Ponto de interesse');
      el.addEventListener('click',function(event){
        event.preventDefault();event.stopPropagation();
        if(window.ReactNativeWebView&&window.ReactNativeWebView.postMessage){
          window.ReactNativeWebView.postMessage(JSON.stringify({type:'poi_click',poiId:item.poiId}));
        }
      });
      poiMarkers[chave]=new maplibregl.Marker({element:el,anchor:'bottom'}).setLngLat([item.lng,item.lat]).addTo(map);
      return;
    }
    var cluster=document.createElement('div');
    cluster.className='poi-cluster';
    cluster.innerHTML='<span class="poi-cluster-inner">'+itens.length+'</span>';
    cluster.setAttribute('role','button');
    cluster.setAttribute('aria-label',itens.length+' pontos de interesse. Toque para aproximar');
    cluster.addEventListener('click',function(event){
      event.preventDefault();event.stopPropagation();
      var atual=map.getZoom?map.getZoom():zoom;
      if(map.easeTo)map.easeTo({center:[lng,lat],zoom:Math.min(14,atual+2),duration:450});
    });
    poiMarkers[chave]=new maplibregl.Marker({element:cluster,anchor:'center'}).setLngLat([lng,lat]).addTo(map);
  });
  Object.keys(poiMarkers).forEach(function(chave){
    if(!desejados[chave]){poiMarkers[chave].remove();delete poiMarkers[chave];}
  });
  refreshIcons();
}

function showPois(payload){
  if(!map)return;
  poiCache=payload&&Array.isArray(payload.itens)?payload.itens:[];
  // Lista nova invalida os marcadores: chave igual pode ser outro POI.
  Object.keys(poiMarkers).forEach(function(chave){poiMarkers[chave].remove()});
  poiMarkers={};
  renderPoisMapa();
}

function aplicarEstiloBase(){
  if(!map||!mapReady||!map.setStyle)return false;
  var url=isDark?urlEstiloEscuro:(estiloMapa==='minimalista'?urlEstiloClaroMinimalista:urlEstiloClaro);
  if(url===baseStyleAtual)return false;
  baseStyleAtual=url;
  map.setStyle(url,{diff:false});
  return true;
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
var temaMapaSignature='';
function aplicarTemaMapa(data){
  setPersonalizacaoMapa(data);
  var dark=Boolean(data.darkMode);
  var traffic=data.showTraffic===undefined?trafficVisivel:Boolean(data.showTraffic);
  var signature=[dark,estiloMapa,rotulosMapa,pontosInteresseMapa,traffic].join('|');
  if(signature===temaMapaSignature)return;
  temaMapaSignature=signature;
  setDark(dark);
  aplicarPersonalizacaoMapa();
  setTraffic(traffic);
  setLineOpacity(dark);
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
}

function setTraffic(show){
  trafficVisivel=!!show;
  if(!map||!map.getLayer(trafficLayerId))return;
  map.setLayoutProperty(trafficLayerId,'visibility',trafficVisivel?'visible':'none');
}

function setLineOpacity(dark){
  if(map&&map.getLayer(linesSuaveLayerId)){
    map.setPaintProperty(linesSuaveLayerId,'line-opacity',dark?0.65:0.55);
  }
  if(map&&map.getLayer(linesSolidLayerId)){
    map.setPaintProperty(linesSolidLayerId,'line-opacity',dark?0.85:0.65);
  }
  if(map&&map.getLayer(linesDashLayerId)){
    map.setPaintProperty(linesDashLayerId,'line-opacity',dark?0.85:0.65);
  }
}

var lastAccuracySignature='';
var rumoBussola=null,rumoBussolaEm=0,rumoGps=null,rumoGpsEm=0,velocidadeGps=null;
var userHeadingRender=null,ultimoRumoAplicado=null;
function deltaAngulo(de,para){return ((para-de+540)%360)-180}
// Fusao de rumo: andando de verdade o GPS manda (celular no bolso ou no
// onibus nao aponta para onde vai); parado/devagar quem manda e a bussola,
// que e o que a pessoa espera ao virar o corpo no ponto.
function fundirRumoUsuario(){
  var agora=Date.now();
  var gpsFresco=rumoGps!==null&&agora-rumoGpsEm<4000;
  var bussolaFresca=rumoBussola!==null&&agora-rumoBussolaEm<5000;
  var andando=velocidadeGps!==null&&velocidadeGps>=2;
  var novo=null;
  if(andando&&gpsFresco)novo=rumoGps;
  else if(bussolaFresca)novo=rumoBussola;
  else if(gpsFresco)novo=rumoGps;
  if(novo!==null)userHeading=novo;
  return userHeading;
}
window.updateUserHeading=function(heading){
  var h=normHeading(heading);
  if(h===null)return;
  // Filtro circular na entrada: ruido pequeno do magnetometro e
  // amortecido forte, virada de verdade passa rapido. Sem isso o alvo
  // da camera andava em degraus a cada leitura da bussola.
  if(rumoBussola!==null&&Date.now()-rumoBussolaEm<2000){
    var dEntrada=deltaAngulo(rumoBussola,h);
    var ganho=Math.abs(dEntrada)>25?0.55:Math.abs(dEntrada)>8?0.35:0.18;
    h=(rumoBussola+dEntrada*ganho+360)%360;
  }
  rumoBussola=h;rumoBussolaEm=Date.now();
  fundirRumoUsuario();
  aplicarRumoUsuario();
  agendarFrameUsuario();
};
function desenharPrecisaoUsuario(lat,lng,accuracy){
  lastAccuracy={lat:lat,lng:lng,accuracy:accuracy};
  if(!map||!map.getSource||!map.getSource('user-accuracy'))return;
  var signature=[Math.round(lat/0.00005),Math.round(lng/0.00005),Math.round((accuracy||0)/5)].join('|');
  if(signature===lastAccuracySignature)return;
  lastAccuracySignature=signature;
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
function aplicarRumoUsuario(){
  var arrow=document.querySelector('.user-arrow');
  if(!arrow)return;
  if(userHeading===null){arrow.style.display='none';ultimoRumoAplicado=null;return;}
  var bearing=(map&&map.getBearing)?map.getBearing():0;
  var rumo=userHeadingRender===null?userHeading:userHeadingRender;
  var ajustado=rumo-bearing;
  // Unwrap igual ao dos veiculos: sem isso a seta gira 358 graus ao cruzar
  // o norte (359 -> 1) em vez de andar 2 graus.
  if(ultimoRumoAplicado!==null)ajustado=ultimoRumoAplicado+deltaAngulo(ultimoRumoAplicado,ajustado);
  if(ultimoRumoAplicado!==null&&Math.abs(ajustado-ultimoRumoAplicado)<0.1)return;
  ultimoRumoAplicado=ajustado;
  arrow.style.display='block';
  arrow.style.setProperty('--h',ajustado+'deg');
}
function agendarFrameUsuario(){
  if((typeof mapaAtivo==='undefined'||mapaAtivo)&&userAnimationFrame===null&&userTarget&&userRender){
    userLastFrame=0;userAnimationFrame=requestAnimationFrame(userFrame);
  }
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
  var avanco=velocidade>=1?Math.min(velocidade*idade,20):0;
  var escala=velocidade>0?avanco/velocidade:0;
  var goalLat=userTarget.lat+vy*escala/111320;
  var goalLng=userTarget.lng+vx*escala/(111320*Math.cos(userTarget.lat*Math.PI/180));
  var distGoal=Math.hypot((goalLat-userRender.lat)*111320,(goalLng-userRender.lng)*111320*Math.cos(userRender.lat*Math.PI/180));
  // Rumo exibido interpola entre fixes/leitura de bussola em vez de pular
  // de grau em grau a 1 Hz.
  var rumoMovendo=false;
  if(userHeading!==null){
    if(userHeadingRender===null)userHeadingRender=userHeading;
    var dRumo=deltaAngulo(userHeadingRender,userHeading);
    if(Math.abs(dRumo)>0.2){
      userHeadingRender=(userHeadingRender+dRumo*(1-Math.exp(-dtFrame/0.12))+360)%360;
      rumoMovendo=Math.abs(deltaAngulo(userHeadingRender,userHeading))>0.25;
    }else userHeadingRender=userHeading;
    aplicarRumoUsuario();
  }
  // Parado: congela o ponto em vez de perseguir jitter de poucos metros.
  // Se o alvo acumular distancia real, o proximo fix retoma o deslize. O
  // rumo e a camera em modo direcao continuam vivos mesmo com ponto parado.
  var pontoCongelado=velocidade<0.5&&distGoal<2;
  var k=pontoCongelado?0:1-Math.exp(-dtFrame/(velocidade>=3?0.18:velocidade>=1?0.26:velocidade>=0.5?0.36:0.8));
  var latAnterior=userRender.lat,lngAnterior=userRender.lng;
  userRender.lat+=(goalLat-userRender.lat)*k;
  userRender.lng+=(goalLng-userRender.lng)*k;
  var moveu=Math.hypot((userRender.lat-latAnterior)*111320,(userRender.lng-lngAnterior)*111320);
  if(moveu>0.05)userMarker.setLngLat([userRender.lng,userRender.lat]);
  // Camera so reposiciona acima de meio pixel: jumpTo a cada frame dispara
  // move/moveend 60x por segundo, satura a WebView e briga com o gesto.
  var cameraMovendo=false;
  if(autoFollow&&!cameraOcupada()&&map.getCenter){
    var centro=map.getCenter();
    var zoom=map.getZoom?map.getZoom():15;
    var metrosPorPixel=156543.03*Math.cos(userRender.lat*Math.PI/180)/Math.pow(2,zoom);
    var moverCentro=distanceMeters(centro,userRender)>Math.min(0.6,Math.max(0.1,metrosPorPixel*0.35));
    var opcoes={center:[userRender.lng,userRender.lat]};
    if(modoDirecao&&userHeading!==null&&map.getBearing){
      // Camera na direcao do usuario: persegue o rumo ja renderizado
      // (suavizado), nao a leitura crua, com teto angular e zona morta
      // pequena para girar junto sem tremer nem ficar cacando grau.
      if(rumoCamera===null)rumoCamera=map.getBearing();
      var alvoCamera=userHeadingRender===null?userHeading:userHeadingRender;
      var dCamera=deltaAngulo(rumoCamera,alvoCamera);
      var passo=dCamera*(1-Math.exp(-dtFrame/0.35));
      var teto=90*dtFrame;
      if(passo>teto)passo=teto;else if(passo<-teto)passo=-teto;
      if(Math.abs(dCamera)>0.12){rumoCamera=(rumoCamera+passo+360)%360;cameraMovendo=Math.abs(deltaAngulo(rumoCamera,alvoCamera))>0.12;}
      if(Math.abs(deltaAngulo(map.getBearing(),rumoCamera))>0.08)opcoes.bearing=rumoCamera;
    }
    if(moverCentro||opcoes.bearing!==undefined){
      runInternal(function(){map.jumpTo(opcoes)},'user-follow');
    }
  }
  var dist=Math.hypot((goalLat-userRender.lat)*111320,(goalLng-userRender.lng)*111320);
  if((!pontoCongelado&&dist>0.5)||(velocidade>=1&&idade<1.2)||rumoMovendo||cameraMovendo)userAnimationFrame=requestAnimationFrame(userFrame);
  else userLastFrame=0;
}
function updateUser(data){
  if(!data||!data.userLocation||!userMarker||!map)return;
  var pos=filterUserLocation(data);
  if(!pos)return;
  userLastUpdate=Date.now();
  var firstPosition=userMarker.getElement().style.visibility==='hidden';
  userTarget=pos;
  // Idade real do fix: sem compensar a latencia GPS -> host -> WebView, a
  // extrapolacao comeca atrasada e o ponto anda ~1 s atras do usuario.
  var idadeFix=data.timestamp?Math.max(0,Math.min(1500,Date.now()-data.timestamp)):0;
  userTargetAt=performance.now()-idadeFix;
  if(firstPosition||pos.snap||!userRender){
    userRender={lat:pos.lat,lng:pos.lng};
    userMarker.setLngLat([pos.lng,pos.lat]);
    if(autoFollow&&!firstPosition&&!cameraOcupada())runInternal(function(){map.jumpTo({center:[pos.lng,pos.lat]})},'user-follow');
  }
  userMarker.getElement().style.visibility='visible';
  desenharPrecisaoUsuario(pos.lat,pos.lng,pos.accuracy);
  rumoGps=normHeading(pos.heading);
  if(rumoGps!==null)rumoGpsEm=Date.now();
  velocidadeGps=typeof data.speed==='number'?data.speed:(typeof pos.speed==='number'?pos.speed:null);
  fundirRumoUsuario();
  aplicarRumoUsuario();
  agendarFrameUsuario();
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
  // Caixa minima de ~500 m: focar uma parada nao pode jogar a camera
  // no zoom maximo, onde os tiles viram bloco sem rua nem rotulo.
  var spanMinimo=0.0045;
  if(maxLat-minLat<spanMinimo){var centroLat=(minLat+maxLat)/2;minLat=centroLat-spanMinimo/2;maxLat=centroLat+spanMinimo/2}
  if(maxLng-minLng<spanMinimo){var centroLng=(minLng+maxLng)/2;minLng=centroLng-spanMinimo/2;maxLng=centroLng+spanMinimo/2}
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
    // Sem limite rigido de navegacao nem mascara sobre o mapa base.
    minZoom:8,
    maxZoom:19,
    maxPitch:0,
    fadeDuration:0,
    attributionControl:false
  });
  map.on('style.load',restaurarCamadas);
  // Falha de estilo antes do load vira erro com retry na hora, sem
  // esperar o vigia; erro de tile isolado nao derruba o mapa pronto.
  map.on('error',function(e){
    if(!mapReady&&e&&e.error&&/style|sprite|glyph/i.test(String(e.error.message||e.error)))mostrarErroMapa();
  });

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
      if(run){fecharCardParada();openRailPopup(run,feature.geometry.coordinates);tutorialVehicleClicked('rail:'+key)}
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
        registrarZoomFollow();autoFollow=false;sairModoDirecao();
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
    map.on('dragstart',function(){registrarZoomFollow();autoFollow=false;sairModoDirecao();vooUsuario=false;vooUsuarioSeq++});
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
      vooUsuario=false;animacaoExterna=false;agendarParadasUsuario();
    });
    map.on('zoomend',function(){
      var interno=internalMove;internalMove=false;registrarZoomFollow();
      if(interno)agendarParadasFollow();else agendarParadasUsuario();
    });
    var ultimoRefreshRotacao=0,bearingRefreshRotacao=null;
    map.on('rotate',function(){
      // No modo direcao o bearing muda a cada frame; refrescar todos os
      // marcadores a 60 Hz briga com a fluidez. 10 Hz ou >1 grau basta.
      var agora=performance.now();
      var bearing=map.getBearing?map.getBearing():0;
      if(agora-ultimoRefreshRotacao<100&&bearingRefreshRotacao!==null&&Math.abs(deltaAngulo(bearingRefreshRotacao,bearing))<1)return;
      ultimoRefreshRotacao=agora;bearingRefreshRotacao=bearing;
      refreshVehicleHeadings();aplicarRumoUsuario();atualizarBussola();
    });
    map.on('rotateend',function(e){
      // Rotacao manual (dois dedos ou toque na bussola) vence o modo
      // direcao. Rotacao interna do follow/voo nao traz originalEvent.
      if(e&&e.originalEvent)sairModoDirecao();
    });

    if(mapaAtivo){
      startDR();
      startRailAnimation();
      timeAgoInterval=setInterval(updateTimeAgo,1000);
    }

    if(window.pendingData)window.updateMap(window.pendingData);
    window.mostrarConexaoPoi=showPoi;
    window.limparConexaoPoi=clearPoi;
    window.mostrarPoisMapa=showPois;
    window.limparPoisMapa=clearPois;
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
  atualizarCamadasPorArea();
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
// Niveis do botao de localizacao: 1 fica 60% mais perto que o principal
// (40% da distancia), 2 principal, 3 ~50% mais longe.
var nivelZoomUsuario=2,pessoaZoomPerto=Math.log2(1/0.4),pessoaZoomLonge=Math.log2(1.5);
// Navegacao e um interruptor proprio: funciona em perto, padrao e
// longe, sem ser um quarto nivel de zoom.
var modoDirecao=false,rumoCamera=null;
function avisarModoPosicao(){
  postStopCardMessage({type:'user_zoom_level',nivel:nivelZoomUsuario,navegacao:modoDirecao});
}
function sairModoDirecao(){
  if(!modoDirecao)return;
  modoDirecao=false;rumoCamera=null;
  avisarModoPosicao();
}
function zoomDoNivelUsuario(nivel,base){
  if(nivel===1)return Math.min(18.5,base+pessoaZoomPerto);
  if(nivel===3)return Math.max(13,base-pessoaZoomLonge);
  return base;
}
var ultimoUpdateParadas=0,timerParadas=null;
function cameraOcupada(){return vooUsuario||animacaoExterna||gestoUsuario}
function atualizarCamadasPorArea(){
  updateStopMarkers();renderPoisMapa();atualizarVisibilidadeVeiculos();
}
function agendarParadasFollow(){
  var agora=Date.now();
  if(agora-ultimoUpdateParadas>=600){
    ultimoUpdateParadas=agora;atualizarCamadasPorArea();return;
  }
  if(timerParadas)return;
  timerParadas=setTimeout(function(){
    timerParadas=null;ultimoUpdateParadas=Date.now();atualizarCamadasPorArea();
  },600-(agora-ultimoUpdateParadas));
}
var timerParadasUsuario=null;
function agendarParadasUsuario(){
  if(timerParadasUsuario)clearTimeout(timerParadasUsuario);
  timerParadasUsuario=setTimeout(function(){
    timerParadasUsuario=null;ultimoUpdateParadas=Date.now();atualizarCamadasPorArea();
  },120);
}
function registrarZoomFollow(){
  if(!autoFollow||cameraOcupada()||!map||!map.getZoom)return;
  // Niveis 1 e 3 sao alturas temporarias do botao e nao redefinem a principal.
  if(nivelZoomUsuario!==2)return;
  var z=map.getZoom();
  if(typeof z==='number'&&isFinite(z)&&z>=15)zoomFollow=Math.min(z,17);
}
window.centerOnUser=function(ciclar){
  if(!map||!userMarker||vooUsuario)return;
  // Sem fix ainda o marker esta na ancora inicial: nao voa para ela.
  if(userMarker.getElement&&userMarker.getElement().style.visibility==='hidden')return;
  var pos=userMarker.getLngLat();
  if(!pos||!isFinite(pos.lat)||!isFinite(pos.lng))return;
  var base=Math.max(15,Math.min(17,zoomFollow||15));
  var nivel=nivelZoomUsuario;
  var zoomAlvo=zoomDoNivelUsuario(nivel,base);
  var centro=map.getCenter?map.getCenter():null;
  var zoomAtual=map.getZoom?map.getZoom():zoomAlvo;
  var bearingAtual=map.getBearing?map.getBearing():0;
  var distancia=centro?distanceMeters({lat:centro.lat,lng:centro.lng},pos):Infinity;
  var bearingAlvoAtual=modoDirecao&&userHeading!==null?userHeading:0;
  var enquadrado=distancia<30&&Math.abs(zoomAtual-zoomAlvo)<0.25&&Math.abs(deltaAngulo(bearingAtual,bearingAlvoAtual))<0.5;
  // Clique repetido ja em foco so cicla a altura:
  // padrao -> perto -> longe -> padrao. Navegacao nunca liga nem
  // desliga pelo clique; ela e escolha do card (segurar o botao) e
  // continua ligada ao trocar de altura.
  if(ciclar===true&&autoFollow&&enquadrado){
    if(nivel===2){nivel=1;}
    else if(nivel===1){nivel=3;}
    else{nivel=2;}
    nivelZoomUsuario=nivel;
    rumoCamera=modoDirecao?bearingAtual:null;
    zoomAlvo=zoomDoNivelUsuario(nivel,base);
    avisarModoPosicao();
  }else if(enquadrado){
    autoFollow=true;
    return;
  }
  var bearingAlvo=modoDirecao?(userHeading!==null?userHeading:bearingAtual):0;
  if(modoDirecao)rumoCamera=bearingAlvo;
  autoFollow=true;
  var duracao=Math.round(Math.min(1400,Math.max(650,650+220*Math.log10(1+distancia/100))));
  vooUsuario=true;
  var seq=++vooUsuarioSeq;
  // Se o moveend nao vier, o follow retoma mesmo assim apos o voo.
  setTimeout(function(){if(seq===vooUsuarioSeq)vooUsuario=false},duracao+500);
  runInternal(function(){
    if(map.flyTo)map.flyTo({center:[pos.lng,pos.lat],zoom:zoomAlvo,bearing:bearingAlvo,pitch:0,duration:duracao,essential:true});
    else map.easeTo({center:[pos.lng,pos.lat],zoom:zoomAlvo,bearing:bearingAlvo,pitch:0,duration:duracao});
  },'center-user');
};


// Card do botao de posicao (segurar): escolhe perto/padrao/longe e liga
// ou desliga a navegacao em qualquer altura, sem passar pelo ciclo do
// clique. Sem fix ainda so guarda o estado; o primeiro centralizar ja
// nasce nele.
window.definirModoPosicao=function(nivel,navegacao){
  if(nivel!==1&&nivel!==2&&nivel!==3)return;
  nivelZoomUsuario=nivel;
  modoDirecao=Boolean(navegacao);
  rumoCamera=modoDirecao&&map&&map.getBearing?map.getBearing():null;
  avisarModoPosicao();
  if(!map||!userMarker||vooUsuario)return;
  if(userMarker.getElement&&userMarker.getElement().style.visibility==='hidden')return;
  var pos=userMarker.getLngLat();
  if(!pos||!isFinite(pos.lat)||!isFinite(pos.lng))return;
  var base=Math.max(15,Math.min(17,zoomFollow||15));
  var zoomAlvo=zoomDoNivelUsuario(nivel,base);
  var bearingAtual=map.getBearing?map.getBearing():0;
  var bearingAlvo=modoDirecao?(userHeading!==null?userHeading:bearingAtual):0;
  if(modoDirecao)rumoCamera=bearingAlvo;
  autoFollow=true;
  vooUsuario=true;
  var seq=++vooUsuarioSeq;
  setTimeout(function(){if(seq===vooUsuarioSeq)vooUsuario=false},1100);
  runInternal(function(){
    if(map.flyTo)map.flyTo({center:[pos.lng,pos.lat],zoom:zoomAlvo,bearing:bearingAlvo,pitch:0,duration:600,essential:true});
    else map.easeTo({center:[pos.lng,pos.lat],zoom:zoomAlvo,bearing:bearingAlvo,pitch:0,duration:600});
  },'center-user');
};

// Painel de infos sobre o mapa: padding inferior faz fit/centro/foco
// mirarem a faixa visivel, nao o centro da tela atras do painel.
window.setPaddingInferiorMapa=function(px){
  if(!map||!map.setPadding)return;
  // Teto de 55% da altura: painel expandido a 75% ou tela cheia com
  // teclado deixava altura util negativa no fitBounds e a camera
  // clampava no zoom maximo (mapa em bloco, sem rua nem rotulo).
  var valor=Math.round(Math.max(0,Math.min(window.innerHeight*0.55,Number(px)||0)));
  runInternal(function(){map.setPadding({top:0,bottom:valor,left:0,right:0})},'padding-inferior');
};
window.fitToCoordinates=function(coords){
  if(!coords||!coords.length||!map)return;
  autoFollow=false;sairModoDirecao();vooUsuario=false;vooUsuarioSeq++;
  var bounds=boundsFromCoords(coords);
  if(!bounds)return;
  runInternal(function(){map.fitBounds(bounds,{padding:{top:28,bottom:28,left:36,right:36},maxZoom:16.5,duration:800})},'fit-coordinates');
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
  aplicarTemaMapa(data);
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
      // So preserva o cache quando o host avisa que as posicoes vem
      // pelo delta; lista vazia explicita continua removendo veiculos.
      var posicoesEstruturais=linha.posicoes&&linha.posicoes.length?linha.posicoes
        :data.posicoesViaDelta?Object.keys(previousRealtimePositions[lineKey]||{}).map(function(k){
          return previousRealtimePositions[lineKey][k];
        }):[];
      linha.posicoes=posicoesEstruturais;
      posicoesEstruturais.forEach(function(p,idx){
        var rawId=p.id||p.codigo||p.ordem;
        var vid=rawId?String(rawId).trim():linha.nome+'-'+idx;
        cache[(linha.modal||'m')+':'+linha.nome+':'+vid]=p;
      });
      realtimePositionsByLine[lineKey]=cache;
    });
  }

  aplicarTemaMapa(data);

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

    // Segmentos suaves nao sao ida/volta: fora de linha.segmentos,
    // entao nao afetam modoSentido nem o dead reckoning.
    if(structuralUpdate&&Array.isArray(linha.segmentosSuaves)){
      linha.segmentosSuaves.forEach(function(seg){
        if(!Array.isArray(seg)||seg.length<2)return;
        lineFeatures.push({
          type:'Feature',
          geometry:{type:'LineString',coordinates:seg.map(function(c){return[c[1],c[0]]})},
          properties:{lineId:linha.linhaId,color:'#6B7280',dash:2,width:3}
        });
      });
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
            if(popup.pendingPopup){
              var pending=popup.pendingPopup;popup.pendingPopup=null;
              setPopupHTMLPreservingDetails(popup,pending.physical?buildPhysicalPopup(pending.physical):buildPopup(pending.linha,pending.p,pending.vid,pending.heading));
            }
            popup.roadElement=popup.getElement&&popup.getElement();if(popup.roadElement)popup.roadElement.classList.add('vehicle-popup');refreshIcons();
          });
          popup.on('close',function(){resetPopupDetails(popup)});
        }
        marker.setPopup(popup);
        marker._tutorial=tutorialData;
        el.addEventListener('click',function(){fecharCardParada();tutorialVehicleClicked('road:'+vKey)});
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
        if(popup.isOpen&&popup.isOpen()){
          popup.pendingPopup=null;
          setPopupHTMLPreservingDetails(popup,buildPopup(linha,p,vid,heading));
          popupAbertoAlterado=true;
        }else popup.pendingPopup={linha:linha,p:p,vid:vid,heading:heading};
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

  atualizarVisibilidadeVeiculos();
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
        if(opPopup){
          if(opPopup.isOpen&&opPopup.isOpen()){opPopup.pendingPopup=null;setPopupHTMLPreservingDetails(opPopup,buildPhysicalPopup(v))}
          else opPopup.pendingPopup={physical:v};
        }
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
        event.stopPropagation();fecharCardParada();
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
    var coordSignature=v.longitude+','+v.latitude;
    if(marker._coordSignature!==coordSignature){marker._coordSignature=coordSignature;marker.setLngLat([v.longitude,v.latitude])}
    if(marker._physicalPopup&&marker._physicalPopup.isOpen())marker._physicalPopup.setLngLat([v.longitude,v.latitude]).setHTML(buildPhysicalPopup(v));
    applyVehiclePresentation(marker.getElement(),physicalLineColor(v),v.modal);
    var opacity=gpsMarkerOpacity(Date.parse(v.physicalAt));
    if(marker._opacity!==opacity){marker._opacity=opacity;marker.getElement().style.opacity=opacity}
    var line=v.serviceCode&&(v.lineState==='Informed'||v.lineState==='Inherited') ? 'Linha '+v.serviceCode+' ('+(v.lineState==='Inherited'?'herdada':'informada')+')' : 'Linha não confirmada';
    var title='Veículo '+order+' · '+line+' · GPS há '+Math.floor(age/60)+' min'+(age>=300?' · GPS atrasado':'')+' · '+(physicalLocationLabels[v.location]||physicalLocationLabels.UncertainLocation)+' · partida não confirmada';
    if(marker._title!==title){marker._title=title;marker.getElement().title=title}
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
