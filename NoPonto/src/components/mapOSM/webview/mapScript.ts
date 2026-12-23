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

function applyStopStyle(el,zoom,modal){
  if(!el)return;
  el.style.setProperty('--stop-opacity',String(stopOpacityForZoom(zoom,modal)));
  el.style.setProperty('--stop-scale',String(stopScaleForZoom(zoom,modal)));
  el.style.setProperty('--stop-hit',stopHitSizeForZoom(zoom)+'px');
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
  var m=(modal||'onibus').toLowerCase();
  var paths={
    trem:'<path d="M5 20.5 8.2 16M19 20.5 15.8 16M3.5 20.5h17"/><path d="M6 16V6.8C6 5.2 7.2 4 8.8 4h6.4C16.8 4 18 5.2 18 6.8V16"/><path d="M6 16h12M6 10.2h12M12 4v6.2M8.5 16v1.6M15.5 16v1.6"/>',
    metro:'<path d="M3.5 20.5v-7.2C3.5 7.6 7.3 3.5 12 3.5s8.5 4.1 8.5 9.8v7.2"/><path d="M7 20.5v-8.1c0-2.8 2.2-5 5-5s5 2.2 5 5v8.1"/><path d="M7.6 12.4c1.3-1 2.8-1.5 4.4-1.5s3.1.5 4.4 1.5M7 16h10M2.8 20.5h18.4"/>',
    vlt:'<path d="M7.5 3h9M9 3l3 2.4L15 3M10 6.2h4"/><path d="M5.2 19V10c0-2.1 1.7-3.8 3.8-3.8h6c2.1 0 3.8 1.7 3.8 3.8v9"/><path d="M5.2 19h13.6M5.8 11.8h12.4M12 6.2v12.8M7.2 15.4h2.5M14.3 15.4h2.5M3 21h18M6.5 19l-1 2M17.5 19l1 2"/>',
    barca:'<path d="M8 10V6.5C8 5.7 8.7 5 9.5 5h5C15.3 5 16 5.7 16 6.5V10"/><path d="M4 10h16l-1.8 5.2a2 2 0 0 1-1.9 1.3H7.7a2 2 0 0 1-1.9-1.3Z"/><path d="M2.5 20c1.6-1.2 3.2-1.2 4.8 0s3.2 1.2 4.7 0 3.2-1.2 4.8 0 3.1 1.2 4.7 0"/>'
  };
  if(paths[m])return '<svg class="modal-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+paths[m]+'</svg>';
  var icon=m==='brt'?'bus':'bus-front';
  return '<i data-lucide="'+icon+'" class="modal-icon"></i>';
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
  var ordemLabel=ordemRaw!=null?String(ordemRaw):'-';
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
  if(p.proximaParadaNome)roadStats+='<div class="popup-stat" data-field="next-stop"><i data-lucide="bus-front"></i><div class="popup-stat-value">'+escapeHtml(prox)+'</div><div class="popup-stat-label">'+(linha.modal==='barca'?'Próxima estação':'Próxima parada')+'</div></div>';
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
  var turisticaBarca=linha.modal==='barca'&&(linha.turistica||/tur.stica/i.test(String(linha.nome||'')+' '+String(linha.descricao||'')));
  var tituloPopup=linha.modal==='barca'?String(linha.nome||'').replace(/\s*\(tur.stica\)\s*/gi,' ').trim():linha.nome;
  html+='<div class="popup-title-row"><div class="popup-title">'+escapeHtml(tituloPopup)+'</div><span class="popup-vehicle" style="--c:'+corFinal+'">'+escapeHtml(ordemLabel)+'</span>'+(linha.modal==='barca'?'':freshnessHtml)+'</div>';
  html+='<div class="popup-sub">'+escapeHtml(sentido ? 'Sentido: '+sentido : 'Sentido desconhecido')+'</div>';
  html+='</div>';
  html+='</div>';
  if(linha.modal==='barca'){
    // Sem GPS publico: posicao interpolada entre saida programada e chegada media.
    html+='<div class="popup-meta"><span class="popup-status">Estimativa pela grade</span>'+(turisticaBarca?'<span class="popup-status">Turística</span>':'')+'<span class="popup-time">Horário programado, sem posição em tempo real</span></div>';
  }else{
    html+='<div class="popup-meta"><span class="popup-status" data-stale="'+(p.locationUncertain||p.physicalOnly?'true':'false')+'" style="'+(p.locationUncertain||p.physicalOnly?'color:#b7791f':'')+'">'+escapeHtml(passengerStatusLabel(p.presencaRotulo||'Ao vivo'))+'</span><span class="popup-time">GPS há '+tempoHtml+'</span><span class="gps-warning">'+escapeHtml(p.gpsWarning||'')+'</span></div>';
  }
  html+='<div class="popup-toggle" data-target="'+detailsId+'" onclick="toggleDetails(this,event)">'+
        '<span class="toggle-label">Mais detalhes</span><span class="toggle-chevron"></span></div>';
  html+='<div class="popup-details" id="'+detailsId+'">';
  html+='<div class="popup-stats" data-stat-count="'+roadStatCount+'">'+roadStats+'</div>';
  html+='</div>';
  html+='</div>';
  return html;
}

function buildStopPopup(parada,modal){
  var nome=(parada&&parada.nome)?parada.nome:'Parada';
  var ordem='Ponto de embarque';
  var html='<div class="stop-popup"><div class="stop-popup-icon">'+modalIconSvg(modal)+'</div><div class="stop-popup-copy">';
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

// Destaque do estado do Rio de Janeiro sem travar a navegacao: uma
// mascara cobre tudo fora do contorno do estado e a linha marca o
// limite. Dentro, a leitura fica intacta; fora, o mapa continua
// navegavel, so perde o foco. A mascara entra abaixo das linhas do
// app e acima do estilo base (rotulos de fora apagam junto).
// Opacidade cai com o zoom para explorar fora seguir legivel.
// Contorno: IBGE, Malha Municipal Digital 2025 (RJ_UF_2025),
// simplificado com Douglas-Peucker (continente 750 m, ilhas de
// 1 km2 ou mais 500 m). Licenca compativel com CC BY 4.0. E o
// tracado de terra firme: a agua das baias fica fora do poligono,
// como na malha oficial. As baias entram como recorte proprio da
// mascara logo abaixo, para a agua onde a barca passa nao ficar cinza.
var contornoRio=[[-44.3174,-22.8400],[-44.2965,-22.8279],[-44.2834,-22.8362],[-44.2677,-22.8292],[-44.2613,-22.8063],[-44.2401,-22.7927],[-44.2565,-22.7875],[-44.2571,-22.7663],[-44.2270,-22.7337],[-44.1990,-22.7353],[-44.2037,-22.7174],[-44.1761,-22.7057],[-44.1614,-22.6783],[-44.2074,-22.6120],[-44.2194,-22.6175],[-44.2264,-22.6046],[-44.2534,-22.6125],[-44.2687,-22.5988],[-44.2857,-22.6097],[-44.2954,-22.5985],[-44.3450,-22.5878],[-44.3560,-22.6149],[-44.3599,-22.5931],[-44.3704,-22.5897],[-44.3599,-22.5810],[-44.3920,-22.5724],[-44.4097,-22.5884],[-44.4018,-22.6067],[-44.4315,-22.5987],[-44.4649,-22.6160],[-44.4848,-22.6039],[-44.5086,-22.6409],[-44.5156,-22.6301],[-44.5350,-22.6381],[-44.5263,-22.6193],[-44.5503,-22.6038],[-44.5641,-22.6120],[-44.5741,-22.6017],[-44.5837,-22.6262],[-44.6021,-22.6078],[-44.6108,-22.6174],[-44.6230,-22.6051],[-44.6402,-22.6081],[-44.6444,-22.5556],[-44.6615,-22.5509],[-44.6774,-22.5615],[-44.6710,-22.5367],[-44.6989,-22.5115],[-44.7162,-22.5142],[-44.7113,-22.4963],[-44.7250,-22.4838],[-44.7177,-22.4674],[-44.7339,-22.4329],[-44.7553,-22.4153],[-44.8093,-22.4063],[-44.8021,-22.3923],[-44.7447,-22.3756],[-44.7254,-22.3589],[-44.6607,-22.3805],[-44.6220,-22.3319],[-44.5887,-22.3203],[-44.5636,-22.3332],[-44.5457,-22.3236],[-44.5457,-22.3321],[-44.5326,-22.3307],[-44.5136,-22.3086],[-44.4599,-22.2800],[-44.4571,-22.2576],[-44.4332,-22.2514],[-44.3948,-22.2589],[-44.3876,-22.2725],[-44.3620,-22.2520],[-44.3239,-22.2537],[-44.3223,-22.2611],[-44.2915,-22.2431],[-44.2635,-22.2434],[-44.2606,-22.2679],[-44.2498,-22.2604],[-44.2352,-22.2664],[-44.1773,-22.2266],[-44.1636,-22.2331],[-44.1484,-22.2126],[-44.1417,-22.2204],[-44.1214,-22.2090],[-44.1233,-22.1877],[-44.1038,-22.1841],[-44.1004,-22.1731],[-44.0872,-22.1846],[-44.0695,-22.1628],[-44.0266,-22.1510],[-44.0044,-22.1626],[-43.9649,-22.1394],[-43.8797,-22.1140],[-43.8792,-22.0995],[-43.8424,-22.0996],[-43.7657,-22.0622],[-43.7604,-22.0814],[-43.7341,-22.0971],[-43.6913,-22.0709],[-43.6721,-22.0903],[-43.6464,-22.0649],[-43.6129,-22.0823],[-43.5857,-22.0515],[-43.5840,-22.0711],[-43.5611,-22.0884],[-43.5124,-22.0592],[-43.5038,-22.0752],[-43.4482,-22.0671],[-43.3483,-22.0021],[-43.3397,-22.0104],[-43.3199,-22.0056],[-43.3022,-22.0210],[-43.2455,-22.0066],[-43.2215,-22.0338],[-43.2013,-22.0258],[-43.2029,-22.0374],[-43.1696,-22.0218],[-43.1536,-22.0330],[-43.1285,-22.0293],[-43.1334,-22.0584],[-43.1547,-22.0775],[-43.1356,-22.1099],[-43.1168,-22.0851],[-43.0631,-22.0880],[-43.0332,-22.0659],[-43.0392,-22.0446],[-42.9898,-22.0342],[-42.9690,-22.0149],[-42.9000,-21.9848],[-42.8814,-21.9593],[-42.7878,-21.9296],[-42.3736,-21.7458],[-42.3335,-21.7458],[-42.2694,-21.7170],[-42.2738,-21.6774],[-42.2834,-21.6810],[-42.3013,-21.6549],[-42.3401,-21.6620],[-42.3480,-21.6418],[-42.3696,-21.6401],[-42.3555,-21.6250],[-42.3691,-21.6195],[-42.3463,-21.5830],[-42.3248,-21.5694],[-42.3304,-21.5598],[-42.3094,-21.5515],[-42.3063,-21.5291],[-42.2856,-21.5281],[-42.2546,-21.4870],[-42.2710,-21.4661],[-42.2921,-21.4592],[-42.2753,-21.4042],[-42.2375,-21.4022],[-42.2520,-21.3872],[-42.2300,-21.3665],[-42.2368,-21.3452],[-42.2242,-21.3378],[-42.2380,-21.3195],[-42.2286,-21.2821],[-42.1897,-21.2505],[-42.1881,-21.2304],[-42.2029,-21.2204],[-42.1944,-21.2017],[-42.2081,-21.1782],[-42.1706,-21.1286],[-42.1640,-21.1011],[-42.1402,-21.1035],[-42.1011,-21.0342],[-42.0799,-21.0351],[-42.0848,-21.0230],[-42.1414,-20.9926],[-42.1510,-20.9740],[-42.1380,-20.9600],[-42.1153,-20.9590],[-42.0938,-20.9356],[-42.0659,-20.9390],[-42.0231,-20.9251],[-41.9762,-20.9358],[-41.9798,-20.9229],[-41.9667,-20.9170],[-41.9544,-20.8653],[-41.9267,-20.8388],[-41.9356,-20.8277],[-41.9287,-20.7943],[-41.9012,-20.7962],[-41.8747,-20.7659],[-41.8522,-20.7638],[-41.8244,-20.7883],[-41.8279,-20.7971],[-41.8058,-20.7975],[-41.8139,-20.8055],[-41.7817,-20.7976],[-41.7551,-20.8068],[-41.7397,-20.8180],[-41.7413,-20.8729],[-41.7274,-20.8638],[-41.7118,-20.8690],[-41.7263,-20.8924],[-41.7224,-20.9233],[-41.7374,-20.9308],[-41.7174,-20.9530],[-41.7100,-20.9910],[-41.7214,-21.0020],[-41.7145,-21.0154],[-41.7252,-21.0331],[-41.7162,-21.0471],[-41.7232,-21.0556],[-41.7293,-21.0496],[-41.7328,-21.0661],[-41.7216,-21.0733],[-41.7363,-21.1014],[-41.7052,-21.1095],[-41.7171,-21.1253],[-41.7049,-21.1278],[-41.6942,-21.1154],[-41.6784,-21.1335],[-41.6632,-21.1247],[-41.6541,-21.1422],[-41.6126,-21.1570],[-41.5867,-21.1495],[-41.5646,-21.1837],[-41.5561,-21.1724],[-41.5483,-21.1833],[-41.5171,-21.1877],[-41.5116,-21.1758],[-41.4983,-21.1851],[-41.4865,-21.1799],[-41.4717,-21.2027],[-41.4462,-21.2155],[-41.3766,-21.1958],[-41.3258,-21.2186],[-41.3162,-21.2135],[-41.2973,-21.2351],[-41.2608,-21.2368],[-41.2414,-21.2204],[-41.1906,-21.2488],[-41.1830,-21.2361],[-41.1559,-21.2451],[-41.1363,-21.2269],[-41.0920,-21.2182],[-41.0413,-21.2549],[-41.0249,-21.2458],[-41.0047,-21.2511],[-40.9958,-21.2862],[-40.9792,-21.2800],[-40.9808,-21.2891],[-40.9593,-21.3029],[-40.9614,-21.3608],[-41.0573,-21.4789],[-41.0733,-21.5168],[-41.0477,-21.5866],[-41.0649,-21.5527],[-41.0502,-21.6157],[-41.0123,-21.6210],[-41.0245,-21.7251],[-40.9752,-21.9410],[-40.9875,-22.0061],[-41.2115,-22.1357],[-41.4938,-22.2154],[-41.6744,-22.2913],[-41.7647,-22.3538],[-41.7771,-22.3707],[-41.7656,-22.3770],[-41.7679,-22.3909],[-41.8391,-22.4326],[-41.8614,-22.4770],[-41.8933,-22.4885],[-41.9325,-22.5375],[-41.9437,-22.5280],[-41.9624,-22.5352],[-41.9978,-22.6093],[-41.9880,-22.7104],[-41.9759,-22.7284],[-41.9548,-22.7317],[-41.9259,-22.7703],[-41.9106,-22.7684],[-41.8978,-22.7493],[-41.8859,-22.7544],[-41.8724,-22.7374],[-41.8736,-22.7541],[-41.8638,-22.7550],[-41.8780,-22.7758],[-41.8887,-22.7707],[-41.8812,-22.7843],[-41.9080,-22.7782],[-41.9218,-22.7871],[-41.9282,-22.8145],[-41.9403,-22.8094],[-41.9708,-22.8234],[-41.9865,-22.8533],[-41.9798,-22.8736],[-42.0287,-22.8984],[-42.0337,-22.9452],[-42.0227,-22.9464],[-42.0224,-22.9609],[-42.0019,-22.9499],[-42.0095,-22.9600],[-41.9948,-22.9619],[-42.0199,-22.9714],[-42.0079,-22.9833],[-42.0128,-22.9974],[-42.0379,-22.9672],[-42.0739,-22.9555],[-42.3613,-22.9355],[-42.6047,-22.9338],[-42.6745,-22.9437],[-42.6900,-22.9621],[-42.7331,-22.9565],[-42.9177,-22.9749],[-43.0047,-22.9697],[-43.0517,-22.9818],[-43.0519,-22.9636],[-43.1104,-22.9536],[-43.1174,-22.9367],[-43.1353,-22.9380],[-43.1214,-22.9223],[-43.1119,-22.9353],[-43.0986,-22.9316],[-43.0958,-22.9155],[-43.1376,-22.9033],[-43.1246,-22.8946],[-43.1346,-22.8816],[-43.1144,-22.8813],[-43.1252,-22.8723],[-43.1138,-22.8645],[-43.1117,-22.8775],[-43.0971,-22.8281],[-43.0651,-22.8029],[-43.0815,-22.7894],[-43.0688,-22.7699],[-43.0262,-22.7435],[-43.0326,-22.6938],[-43.0846,-22.6770],[-43.1277,-22.7150],[-43.1518,-22.7080],[-43.2130,-22.7266],[-43.2193,-22.7390],[-43.2646,-22.7600],[-43.2786,-22.7805],[-43.2669,-22.8235],[-43.2432,-22.8423],[-43.2324,-22.8692],[-43.2014,-22.8715],[-43.2160,-22.8863],[-43.2108,-22.8976],[-43.1791,-22.8923],[-43.1615,-22.9053],[-43.1804,-22.9479],[-43.1700,-22.9523],[-43.1522,-22.9386],[-43.1502,-22.9509],[-43.1853,-22.9742],[-43.1901,-22.9907],[-43.2267,-22.9885],[-43.2408,-23.0004],[-43.2747,-23.0023],[-43.2864,-23.0164],[-43.3576,-23.0111],[-43.4456,-23.0229],[-43.5344,-23.0503],[-43.5518,-23.0762],[-43.5646,-23.0755],[-43.5725,-23.0731],[-43.5624,-23.0532],[-43.6229,-23.0079],[-43.6532,-23.0028],[-43.6743,-22.9803],[-43.6895,-22.9919],[-43.7968,-22.9165],[-43.8494,-22.9316],[-43.8543,-22.9188],[-43.8374,-22.9040],[-43.8568,-22.9019],[-43.9103,-22.9310],[-43.9509,-22.9270],[-44.0059,-22.9421],[-44.0429,-22.9845],[-44.0559,-22.9808],[-44.0398,-22.9508],[-44.0538,-22.9423],[-44.0793,-22.9567],[-44.0826,-22.9930],[-44.0961,-22.9956],[-44.1136,-23.0234],[-44.1526,-23.0410],[-44.1710,-23.0330],[-44.1722,-23.0473],[-44.1857,-23.0529],[-44.1952,-23.0543],[-44.2014,-23.0383],[-44.2376,-23.0565],[-44.2504,-23.0486],[-44.2212,-23.0140],[-44.2494,-22.9978],[-44.2734,-23.0040],[-44.2938,-23.0253],[-44.3065,-23.0236],[-44.3013,-23.0022],[-44.3474,-23.0304],[-44.3585,-23.0237],[-44.3536,-22.9970],[-44.3277,-22.9951],[-44.3295,-22.9834],[-44.3175,-22.9854],[-44.2999,-22.9587],[-44.3189,-22.9565],[-44.3330,-22.9677],[-44.3341,-22.9468],[-44.3198,-22.9360],[-44.3399,-22.9222],[-44.3534,-22.9312],[-44.3607,-22.9235],[-44.3740,-22.9428],[-44.3495,-22.9458],[-44.3769,-22.9699],[-44.3852,-22.9721],[-44.3778,-22.9581],[-44.3958,-22.9477],[-44.3972,-22.9555],[-44.4143,-22.9541],[-44.4122,-22.9409],[-44.4347,-22.9633],[-44.4412,-22.9922],[-44.4248,-22.9976],[-44.4435,-23.0064],[-44.4405,-23.0205],[-44.4306,-23.0201],[-44.4414,-23.0266],[-44.4775,-23.0058],[-44.5035,-23.0298],[-44.5305,-23.0271],[-44.5963,-23.0640],[-44.5962,-23.0451],[-44.6686,-23.0542],[-44.6910,-23.0828],[-44.6990,-23.1204],[-44.6883,-23.1264],[-44.6991,-23.1307],[-44.6930,-23.1464],[-44.7075,-23.1635],[-44.6983,-23.1745],[-44.7161,-23.1824],[-44.7065,-23.1855],[-44.7211,-23.1980],[-44.7103,-23.2110],[-44.7136,-23.2336],[-44.6948,-23.2326],[-44.6683,-23.2054],[-44.6591,-23.2081],[-44.6435,-23.1852],[-44.6437,-23.1964],[-44.6160,-23.2038],[-44.6251,-23.2224],[-44.6410,-23.2192],[-44.6370,-23.2106],[-44.6514,-23.2222],[-44.6627,-23.2140],[-44.6640,-23.2280],[-44.6548,-23.2271],[-44.6730,-23.2306],[-44.6924,-23.2525],[-44.6692,-23.2503],[-44.6520,-23.2350],[-44.6134,-23.2336],[-44.6573,-23.2922],[-44.6480,-23.3019],[-44.6375,-23.3012],[-44.6462,-23.2898],[-44.5992,-23.2365],[-44.5603,-23.2264],[-44.5834,-23.2680],[-44.5478,-23.2743],[-44.5380,-23.2667],[-44.5029,-23.2931],[-44.5095,-23.3010],[-44.5289,-23.2868],[-44.5403,-23.3047],[-44.5558,-23.3036],[-44.5854,-23.3596],[-44.6069,-23.3667],[-44.6068,-23.3479],[-44.6182,-23.3516],[-44.6241,-23.3391],[-44.6344,-23.3523],[-44.6289,-23.3374],[-44.6401,-23.3310],[-44.6630,-23.3391],[-44.6598,-23.3474],[-44.6752,-23.3359],[-44.6862,-23.3520],[-44.7012,-23.3402],[-44.7159,-23.3452],[-44.7321,-23.3589],[-44.7281,-23.3689],[-44.7772,-23.3385],[-44.7784,-23.3150],[-44.8071,-23.2835],[-44.8267,-23.2916],[-44.8364,-23.2558],[-44.8706,-23.2496],[-44.8860,-23.2358],[-44.8747,-23.1847],[-44.8211,-23.1560],[-44.8088,-23.0995],[-44.8188,-23.0915],[-44.8148,-23.0677],[-44.7928,-23.0103],[-44.8025,-22.9988],[-44.7913,-22.9815],[-44.7553,-22.9803],[-44.7437,-22.9471],[-44.7132,-22.9298],[-44.6877,-22.9368],[-44.6736,-22.9180],[-44.6590,-22.9279],[-44.6073,-22.8852],[-44.5998,-22.8908],[-44.5757,-22.8780],[-44.5437,-22.8849],[-44.4954,-22.8470],[-44.4787,-22.8509],[-44.4662,-22.8854],[-44.4376,-22.8731],[-44.4182,-22.8481],[-44.3742,-22.8581],[-44.3253,-22.8378],[-44.3229,-22.8498],[-44.3174,-22.8400]];
var contornoIlhasRio=[[[-44.1285,-23.1829],[-44.1247,-23.1746],[-44.1400,-23.1670],[-44.1638,-23.1744],[-44.1709,-23.1848],[-44.1847,-23.1798],[-44.1900,-23.1889],[-44.1818,-23.1941],[-44.1964,-23.2037],[-44.2070,-23.1925],[-44.2532,-23.2055],[-44.2581,-23.2021],[-44.2507,-23.1967],[-44.2535,-23.1893],[-44.2709,-23.1972],[-44.2700,-23.1808],[-44.2990,-23.1773],[-44.3161,-23.1840],[-44.3334,-23.2236],[-44.3481,-23.2270],[-44.3398,-23.2192],[-44.3512,-23.2169],[-44.3406,-23.1825],[-44.3574,-23.1916],[-44.3620,-23.1788],[-44.3717,-23.1837],[-44.3786,-23.1750],[-44.3400,-23.1535],[-44.3254,-23.1544],[-44.3201,-23.1437],[-44.3277,-23.1380],[-44.3110,-23.1376],[-44.3113,-23.1277],[-44.2952,-23.1140],[-44.2973,-23.1314],[-44.2829,-23.1366],[-44.2723,-23.1224],[-44.2755,-23.1172],[-44.2499,-23.1100],[-44.2485,-23.1023],[-44.2592,-23.0987],[-44.2377,-23.0928],[-44.2351,-23.0828],[-44.2408,-23.0810],[-44.2316,-23.0753],[-44.2336,-23.0906],[-44.2163,-23.0898],[-44.2092,-23.0923],[-44.2108,-23.0988],[-44.1899,-23.1027],[-44.2177,-23.1092],[-44.2063,-23.1081],[-44.1973,-23.1217],[-44.1704,-23.1179],[-44.1644,-23.1419],[-44.1480,-23.1249],[-44.1264,-23.1198],[-44.1243,-23.1249],[-44.1405,-23.1389],[-44.1327,-23.1454],[-44.1407,-23.1574],[-44.1145,-23.1481],[-44.1170,-23.1546],[-44.1075,-23.1649],[-44.0907,-23.1675],[-44.1158,-23.1852],[-44.1318,-23.1875],[-44.1285,-23.1829]],[[-44.0025,-23.0739],[-43.9917,-23.0576],[-43.9844,-23.0596],[-43.9737,-23.0455],[-43.9544,-23.0409],[-43.9334,-23.0572],[-43.8995,-23.0688],[-43.8823,-23.0670],[-43.8768,-23.0566],[-43.8810,-23.0421],[-43.9129,-23.0209],[-43.8547,-23.0500],[-43.8063,-23.0613],[-43.7130,-23.0541],[-43.6143,-23.0310],[-43.5660,-23.0561],[-43.5678,-23.0631],[-43.5868,-23.0533],[-43.6304,-23.0503],[-43.7837,-23.0627],[-43.9346,-23.0831],[-43.9880,-23.1024],[-44.0080,-23.0940],[-44.0120,-23.0794],[-44.0025,-23.0739]],[[-43.1850,-22.8332],[-43.1911,-22.8203],[-43.2102,-22.8157],[-43.2418,-22.8339],[-43.2656,-22.8107],[-43.2564,-22.7972],[-43.2339,-22.7916],[-43.2285,-22.7836],[-43.1918,-22.7965],[-43.1894,-22.7832],[-43.1723,-22.7756],[-43.1703,-22.7829],[-43.1575,-22.7786],[-43.1563,-22.7862],[-43.1784,-22.8022],[-43.1750,-22.8197],[-43.1639,-22.8229],[-43.1702,-22.8312],[-43.1755,-22.8238],[-43.1850,-22.8332]],[[-43.9076,-22.9527],[-43.9123,-22.9351],[-43.8688,-22.9247],[-43.8781,-22.9397],[-43.8731,-22.9480],[-43.8859,-22.9480],[-43.8971,-22.9587],[-43.9070,-22.9587],[-43.9076,-22.9527]],[[-42.0121,-22.9987],[-42.0059,-23.0028],[-42.0019,-22.9913],[-41.9777,-22.9782],[-41.9746,-22.9922],[-41.9851,-23.0048],[-41.9981,-23.0062],[-42.0007,-23.0167],[-42.0121,-22.9987]],[[-44.3854,-23.0383],[-44.3749,-23.0312],[-44.3717,-23.0400],[-44.3472,-23.0389],[-44.3514,-23.0595],[-44.3456,-23.0687],[-44.3513,-23.0637],[-44.3625,-23.0716],[-44.3538,-23.0643],[-44.3594,-23.0497],[-44.3918,-23.0450],[-44.3854,-23.0383]],[[-41.0426,-21.5876],[-41.0178,-21.6140],[-41.0459,-21.6162],[-41.0484,-21.5891],[-41.0426,-21.5876]],[[-43.2190,-22.8699],[-43.2361,-22.8614],[-43.2423,-22.8370],[-43.2234,-22.8395],[-43.2217,-22.8487],[-43.2249,-22.8416],[-43.2324,-22.8472],[-43.2238,-22.8583],[-43.2084,-22.8584],[-43.2195,-22.8618],[-43.2141,-22.8670],[-43.2190,-22.8699]],[[-44.6154,-23.2193],[-44.5946,-23.2019],[-44.5846,-23.2037],[-44.6026,-23.2224],[-44.6212,-23.2233],[-44.6154,-23.2193]],[[-43.9376,-22.9997],[-43.9175,-22.9886],[-43.9349,-23.0153],[-43.9376,-22.9997]],[[-44.0526,-23.0038],[-44.0297,-22.9960],[-44.0297,-23.0073],[-44.0381,-23.0117],[-44.0526,-23.0038]],[[-43.5793,-23.0454],[-43.6023,-23.0390],[-43.6040,-23.0291],[-43.5793,-23.0454]],[[-44.6949,-23.1564],[-44.6834,-23.1508],[-44.6811,-23.1571],[-44.6917,-23.1697],[-44.6949,-23.1564]],[[-41.7105,-22.4105],[-41.7022,-22.4052],[-41.7003,-22.4198],[-41.7105,-22.4105]],[[-43.1072,-22.7688],[-43.1144,-22.7675],[-43.1056,-22.7487],[-43.1072,-22.7688]],[[-41.9472,-22.8673],[-41.9350,-22.8644],[-41.9446,-22.8759],[-41.9472,-22.8673]],[[-44.5016,-23.0482],[-44.4813,-23.0407],[-44.4917,-23.0525],[-44.5029,-23.0552],[-44.5016,-23.0482]]];
// Recortes de agua da mascara: Baia de Guanabara e o mar da Costa
// Verde/Baia de Sepetiba, onde as barcas navegam. Poligonos grossos
// seguindo a costa; a mascara continua valendo fora do estado.
var aguasRio=[
  [[-43.175,-22.915],[-43.155,-22.895],[-43.145,-22.865],[-43.165,-22.825],[-43.205,-22.795],[-43.245,-22.775],[-43.285,-22.735],[-43.250,-22.700],[-43.180,-22.680],[-43.050,-22.700],[-42.980,-22.780],[-43.020,-22.860],[-43.075,-22.900],[-43.095,-22.945],[-43.135,-22.965],[-43.165,-22.945],[-43.175,-22.915]],
  [[-44.450,-23.050],[-44.320,-22.990],[-44.150,-23.020],[-44.040,-22.960],[-43.850,-22.920],[-43.650,-22.950],[-43.550,-23.050],[-43.700,-23.150],[-44.000,-23.250],[-44.350,-23.250],[-44.550,-23.180],[-44.450,-23.050]]
];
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
    ].concat(contornoIlhasRio).concat(aguasRio)}}});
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
  // Estilo novo recria camadas: o proximo update precisa reaplicar o tema.
  temaMapaSignature='';
  if(!map||!mapReady)return;
  ensureCamadasExtras();
  aplicarPinturaDestaqueRio();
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
    if(stopOpacityForZoom(zoom,s2.modal)===0&&!ehTutorial&&!ehAtiva)continue;
    var tf=thinFactors[s2.modal];
    if(tf==null){tf=stopThinningFactor(zoom,s2.modal);thinFactors[s2.modal]=tf;}
    if(tf>1){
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
    candidatas.sort(function(a,b){return hashString(String(a.key))-hashString(String(b.key))});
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
  // Trocou o estilo: a mascara so pinta no style.load, sobre os tiles
  // novos. Pintar antes deixava metade do mapa acinzentada na troca.
  if(!aplicarEstiloBase())aplicarPinturaDestaqueRio();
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
  var avanco=velocidade>=1?Math.min(velocidade*idade,30):0;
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
      userHeadingRender=(userHeadingRender+dRumo*(1-Math.exp(-dtFrame/0.25))+360)%360;
      rumoMovendo=Math.abs(deltaAngulo(userHeadingRender,userHeading))>0.5;
    }else userHeadingRender=userHeading;
    aplicarRumoUsuario();
  }
  // Parado: congela o ponto em vez de perseguir jitter de poucos metros.
  // Se o alvo acumular distancia real, o proximo fix retoma o deslize. O
  // rumo e a camera em modo direcao continuam vivos mesmo com ponto parado.
  var pontoCongelado=velocidade<0.5&&distGoal<2;
  var k=pontoCongelado?0:1-Math.exp(-dtFrame/(velocidade>=1?0.2:velocidade>=0.5?0.35:0.8));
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
    var moverCentro=distanceMeters(centro,userRender)>Math.min(1,Math.max(0.2,metrosPorPixel*0.5));
    var opcoes={center:[userRender.lng,userRender.lat]};
    if(modoDirecao&&userHeading!==null&&map.getBearing){
      // Camera na direcao do usuario: persegue o rumo suavizado com teto
      // angular, para girar junto sem tremer com o magnetometro.
      if(rumoCamera===null)rumoCamera=map.getBearing();
      var dCamera=deltaAngulo(rumoCamera,userHeading);
      var passo=dCamera*(1-Math.exp(-dtFrame/0.7));
      var teto=75*dtFrame;
      if(passo>teto)passo=teto;else if(passo<-teto)passo=-teto;
      if(Math.abs(dCamera)>0.5){rumoCamera=(rumoCamera+passo+360)%360;cameraMovendo=true;}
      if(Math.abs(deltaAngulo(map.getBearing(),rumoCamera))>0.3)opcoes.bearing=rumoCamera;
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
    fadeDuration:0,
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
var modoDirecao=false,rumoCamera=null;
function sairModoDirecao(){
  if(!modoDirecao)return;
  modoDirecao=false;rumoCamera=null;
  if(nivelZoomUsuario===4)nivelZoomUsuario=2;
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
  if(nivelZoomUsuario!==2&&nivelZoomUsuario!==4)return;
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
  // Clique repetido ja em foco alterna o nivel: 2 -> 1 -> 3 -> 4 -> 2.
  // O 4 e o modo direcao: mesma altura do padrao, camera orientada para
  // onde o usuario esta apontando e girando junto com ele.
  if(ciclar===true&&autoFollow&&enquadrado){
    nivel=nivel===2?1:nivel===1?3:nivel===3?4:2;
    nivelZoomUsuario=nivel;
    modoDirecao=nivel===4;
    rumoCamera=modoDirecao?bearingAtual:null;
    zoomAlvo=zoomDoNivelUsuario(nivel,base);
    postStopCardMessage({type:'user_zoom_level',nivel:nivel});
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

// Painel de infos sobre o mapa: padding inferior faz fit/centro/foco
// mirarem a faixa visivel, nao o centro da tela atras do painel.
window.setPaddingInferiorMapa=function(px){
  if(!map||!map.setPadding)return;
  var valor=Math.max(0,Math.min(window.innerHeight*0.85,Number(px)||0));
  runInternal(function(){map.setPadding({top:0,bottom:valor,left:0,right:0})},'padding-inferior');
};
window.fitToCoordinates=function(coords){
  if(!coords||!coords.length||!map)return;
  autoFollow=false;sairModoDirecao();vooUsuario=false;vooUsuarioSeq++;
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
