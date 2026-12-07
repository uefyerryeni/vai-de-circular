/* Mapa interativo das linhas: extensão complementar do Vai de Circular.
   Independente da consulta principal; pode ser desligada em VDC_FEATURES.lineMap. */
(()=>{'use strict';
if(window.VDC_FEATURES?.lineMap===false)return;
const root=document.querySelector('#vdc-map'),data=window.VDC_DATA,core=window.VDC_CORE;
if(!root||!data||!core)return;

const STORAGE_KEY='vdc-gmaps-key';
const SESSION_STOPS_KEY='vdc-gmaps-stops-v1';
const ATTRIBUTION_ID='gmp_git_agentskills_v1';
const ROUTE_KEYS=['Dru','Dvd','Iru','Ivd','ERvd','ERrei','ECTvd','ECTcet'];

const STOP_QUERIES={
 via:'Via Direta Shopping Avenida Senador Salgado Filho Natal RN',
 ru:'Restaurante Universitário UFRN Campus Central Natal RN',
 rei:'Reitoria UFRN Campus Central Natal RN',
 cet:'Escola de Ciências e Tecnologia ECT UFRN Natal RN',
 imd:'Instituto Metrópole Digital IMD UFRN Natal RN',
 ccsa:'CCSA UFRN Campus Central Natal RN',
 cchla:'CCHLA UFRN Campus Central Natal RN',
 cb:'Centro de Biociências UFRN Campus Central Natal RN',
 fisio:'Departamento de Fisioterapia UFRN Natal RN',
 geo:'Departamento de Geologia UFRN Natal RN',
 petr:'Laboratório de Engenharia de Petróleo UFRN Natal RN',
 nu:'NUPLAM UFRN Campus Central Natal RN',
 edit:'Editora Universitária EDUFRN Campus Central Natal RN',
 poti:'Residência Universitária Biomédica Potilândia UFRN Natal RN',
 gin:'Ginásio Floriano Cavalcanti Mirassol Natal RN',
 igre:'Igreja de Santo Afonso Mirassol Natal RN',
 deart:'Departamento de Artes DEART UFRN Natal RN',
 mus:'Escola de Música EMUFRN Campus Central Natal RN',
 def:'Departamento de Educação Física DEF UFRN Natal RN',
 por:'Portão 2 UFRN Avenida Capitão-Mor Gouveia Natal RN'
};

const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
const safeGet=(store,k)=>{try{return store.getItem(k)}catch{return null}};
const safeSet=(store,k,v)=>{try{store.setItem(k,v)}catch{}};
const safeRemove=(store,k)=>{try{store.removeItem(k)}catch{}};

function getApiKey(){
 if(typeof window.VDC_MAPS_CONFIG?.apiKey==='string'&&window.VDC_MAPS_CONFIG.apiKey.trim()){
  return window.VDC_MAPS_CONFIG.apiKey.trim();
 }
 const saved=safeGet(localStorage,STORAGE_KEY);
 return saved?saved.trim():'';
}

function loadCachedStops(){
 const map=new Map();
 try{
  const raw=JSON.parse(safeGet(sessionStorage,SESSION_STOPS_KEY)||'{}');
  if(raw&&typeof raw==='object'){
   for(const [id,val] of Object.entries(raw)){
    if(val&&Number.isFinite(val.lat)&&Number.isFinite(val.lng))map.set(id,val);
   }
  }
 }catch{}
 return map;
}

function persistCachedStops(map){
 const obj={};
 for(const [id,val] of map.entries())obj[id]=val;
 safeSet(sessionStorage,SESSION_STOPS_KEY,JSON.stringify(obj));
}

// Estado da ferramenta
let activeRouteKey='Dru';
let mapInstance=null;
let infoWindow=null;
let campusCenter=null;
let activeMarkers=[];
let activePolylines=[];
let mapsBootPromise=null;
let loadedKey='';
let haltedError=false;
let routesApiDisabled=false;
let renderToken=0;

const stopCache=loadCachedStops();
const routePathCache=new Map();

root.className='vdc-future vdc-map-module';

// Cabeçalho
const head=el('div','vdc-map-head');
const titleWrap=el('div','');
titleWrap.append(
 el('h2','','Mapa interativo das linhas'),
 el('p','vdc-future-sub','Veja a sequência de paradas e o percurso estimado de cada linha no campus. Sem rastreamento por GPS em tempo real.')
);
head.append(titleWrap);

// Controles de linha e sentido
const lineTabs=el('div','vdc-map-lines');
lineTabs.setAttribute('role','tablist');
lineTabs.setAttribute('aria-label','Selecionar linha do Circular');

const terminalTabs=el('div','vdc-map-terminals');
terminalTabs.setAttribute('aria-label','Selecionar ponto de saída');

const keyBar=el('div','vdc-map-keybar');
const statusNote=el('p','vdc-map-status');
statusNote.setAttribute('aria-live','polite');

const stage=el('div','vdc-map-stage');
const stopListWrap=el('div','vdc-map-stoplist');

root.append(head,lineTabs,terminalTabs,keyBar,statusNote,stage,stopListWrap);

const LINE_GROUPS=[
 {line:'D',routes:['Dru','Dvd']},
 {line:'I',routes:['Iru','Ivd']},
 {line:'ER',routes:['ERvd','ERrei']},
 {line:'ECT',routes:['ECTvd','ECTcet']}
];

const TERMINAL_LABELS={
 ru:'Saída Terminal RU',
 vd:'Saída Via Direta',
 rei:'Saída Reitoria',
 cet:'Saída C&T / ECT'
};

function currentGroup(){
 const route=data.routes[activeRouteKey];
 return LINE_GROUPS.find(g=>g.line===route.line)||LINE_GROUPS[0];
}

function renderTabs(){
 lineTabs.replaceChildren();
 const group=currentGroup();
 for(const g of LINE_GROUPS){
  const info=data.lines[g.line];
  const btn=el('button','vdc-map-line-btn');
  btn.type='button';
  btn.dataset.line=g.line;
  btn.setAttribute('role','tab');
  btn.setAttribute('aria-selected',String(g.line===group.line));
  if(g.line===group.line)btn.classList.add('active');
  const code=el('span','vdc-line-tag',info.code);
  code.dataset.line=g.line;
  btn.append(code,el('span','',info.short));
  btn.onclick=()=>{
   if(g.line===group.line)return;
   activeRouteKey=g.routes[0];
   updateSelection();
  };
  lineTabs.append(btn);
 }

 terminalTabs.replaceChildren();
 for(const rk of group.routes){
  const r=data.routes[rk];
  const btn=el('button','vdc-map-term-btn',TERMINAL_LABELS[r.terminal]||('Saída '+data.stops[r.terminal]));
  btn.type='button';
  btn.setAttribute('aria-pressed',String(rk===activeRouteKey));
  if(rk===activeRouteKey)btn.classList.add('active');
  btn.onclick=()=>{
   if(rk===activeRouteKey)return;
   activeRouteKey=rk;
   updateSelection();
  };
  terminalTabs.append(btn);
 }
}

function renderStopList(onStopClick){
 stopListWrap.replaceChildren();
 const route=data.routes[activeRouteKey];
 const info=data.lines[route.line];
 const header=el('div','vdc-map-stops-head');
 header.append(
  el('strong','',info.name+' · '+route.stops.length+' paradas no percurso'),
  el('span','',info.note)
 );
 const list=el('ol','vdc-map-stops-grid');
 route.stops.forEach(([stopId,offset],idx)=>{
  const li=el('li','vdc-map-stop-item');
  const btn=el('button','vdc-map-stop-btn');
  btn.type='button';
  btn.dataset.stop=stopId;
  const num=el('span','vdc-map-stop-num',String(idx+1));
  num.style.background=info.color;
  if(route.line==='ER')num.style.color='#20262c';
  const text=el('span','vdc-map-stop-text');
  text.append(
   el('strong','',data.stops[stopId]),
   el('small','',offset===0?'Saída do terminal':'~ +'+offset+' min estimados')
  );
  btn.append(num,text);
  btn.onclick=()=>onStopClick(stopId,idx,offset);
  li.append(btn);
  list.append(li);
 });
 stopListWrap.append(header,list);
}

function renderKeyPrompt(message){
 keyBar.replaceChildren();
 stage.replaceChildren();
 statusNote.textContent=message||'';

 const card=el('div','vdc-map-setup');
 card.append(
  el('strong','','Conectar Google Maps para ver o mapa no campus'),
  el('p','vdc-small','Para manter a chave segura fora do código público, cole abaixo uma Maps Demo Key gratuita (para testes) ou sua chave restrita da Google Maps Platform.')
 );

 const form=el('form','vdc-map-keyform');
 const input=el('input','vdc-select');
 input.type='password';
 input.placeholder='Cole sua chave do Google Maps';
 input.setAttribute('aria-label','Chave da Google Maps Platform');
 input.autocomplete='off';
 input.required=true;

 const submit=el('button','vdc-action','Ativar mapa');
 submit.type='submit';
 form.append(input,submit);

 form.onsubmit=e=>{
  e.preventDefault();
  const val=input.value.trim();
  if(!val)return;
  safeSet(localStorage,STORAGE_KEY,val);
  haltedError=false;
  routesApiDisabled=false;
  initOrUpdateMap();
 };

 const links=el('div','vdc-map-setup-links');
 const demoLink=el('a','secondary','Gerar Maps Demo Key gratuita ↗');
 demoLink.href='https://mapsplatform.google.com/maps-demo-key?utm_campaign=gmp_git_agentskills_v1';
 demoLink.target='_blank';
 demoLink.rel='noopener noreferrer';

 const docsNote=el('span','vdc-small','APIs usadas: Maps JavaScript, Places (New) e Routes. A lista de paradas abaixo continua funcionando offline.');
 links.append(demoLink,docsNote);

 card.append(form,links);
 stage.append(card);
}

function renderKeyToolbar(){
 keyBar.replaceChildren();
 const hasExternalConfig=Boolean(window.VDC_MAPS_CONFIG?.apiKey);
 const bar=el('div','vdc-map-toolbar');
 const badge=el('span','vdc-small',hasExternalConfig?'Mapa conectado pela configuração do site.':'Mapa conectado com chave salva localmente neste navegador.');
 bar.append(badge);

 if(!hasExternalConfig){
  const actions=el('div','vdc-map-toolbar-actions');
  const clearBtn=el('button','vdc-map-mini-btn','Trocar ou remover chave');
  clearBtn.type='button';
  clearBtn.onclick=()=>{
   safeRemove(localStorage,STORAGE_KEY);
   mapInstance=null;
   infoWindow=null;
   activeMarkers=[];
   activePolylines=[];
   haltedError=false;
   initOrUpdateMap();
  };
  actions.append(clearBtn);
  bar.append(actions);
 }
 keyBar.append(bar);
}

function ensureMapsBootstrap(apiKey){
 if(window.google?.maps?.importLibrary&&loadedKey===apiKey){
  return Promise.resolve();
 }
 if(mapsBootPromise&&loadedKey===apiKey)return mapsBootPromise;

 loadedKey=apiKey;
 mapsBootPromise=new Promise((resolve,reject)=>{
  if(window.google?.maps?.importLibrary){
   resolve();
   return;
  }
  window.gm_authFailure=()=>{
   haltedError=true;
   reject(new Error('Chave de API recusada ou sem permissão para a Maps JavaScript API.'));
  };
  (g=>{
   var h,a,k,p='The Google Maps JavaScript API',c='google',l='importLibrary',q='__ib__',m=document,b=window;
   b=b[c]||(b[c]={});
   var d=b.maps||(b.maps={}),r=new Set,e=new URLSearchParams,u=()=>h||(h=new Promise(async(f,n)=>{
    await (a=m.createElement('script'));
    e.set('libraries',[...r]+'');
    for(k in g)e.set(k.replace(/[A-Z]/g,t=>'_'+t[0].toLowerCase()),g[k]);
    e.set('callback',c+'.maps.'+q);
    a.src='https://maps.'+c+'apis.com/maps/api/js?'+e;
    d[q]=f;
    a.onerror=()=>n(new Error('Não foi possível carregar a Maps JavaScript API (verifique a conexão ou a chave).'));
    a.nonce=m.querySelector('script[nonce]')?.nonce||'';
    m.head.append(a);
   }));
   d[l]?console.warn(p+' already loaded'):d[l]=(f,...n)=>r.add(f)&&u().then(()=>d[l](f,...n));
  })({
   key:apiKey,
   v:'weekly',
   language:'pt-BR',
   region:'BR'
  });

  window.google.maps.importLibrary('maps').then(()=>resolve(),reject);
 });

 return mapsBootPromise;
}

async function resolveCampusCenter(Place){
 if(campusCenter)return campusCenter;
 const {places}=await Place.searchByText({
  textQuery:'Universidade Federal do Rio Grande do Norte Campus Central Natal RN',
  fields:['displayName','location','viewport'],
  language:'pt-BR',
  region:'br',
  maxResultCount:1,
  internalUsageAttributionIds:[ATTRIBUTION_ID]
 });
 const first=places?.[0];
 if(!first?.location)throw new Error('Não foi possível localizar o Campus Central da UFRN.');
 campusCenter={
  lat:first.location.lat(),
  lng:first.location.lng(),
  viewport:first.viewport||null
 };
 return campusCenter;
}

async function resolveMissingStops(stopIds,Place,bias){
 const missing=stopIds.filter(id=>!stopCache.has(id));
 if(!missing.length)return;

 const batchSize=4;
 for(let i=0;i<missing.length;i+=batchSize){
  const batch=missing.slice(i,i+batchSize);
  await Promise.all(batch.map(async id=>{
   const query=STOP_QUERIES[id]||(data.stops[id]+' UFRN Natal RN');
   const {places}=await Place.searchByText({
    textQuery:query,
    fields:['id','displayName','location'],
    locationBias:bias,
    language:'pt-BR',
    region:'br',
    maxResultCount:1,
    internalUsageAttributionIds:[ATTRIBUTION_ID]
   });
   const match=places?.[0];
   if(match?.location){
    stopCache.set(id,{
     lat:match.location.lat(),
     lng:match.location.lng(),
     placeId:match.id||'',
     name:match.displayName||data.stops[id]
    });
   }
  }));
  persistCachedStops(stopCache);
 }
}

function clearMapOverlays(){
 for(const m of activeMarkers)m.map=null;
 activeMarkers=[];
 for(const p of activePolylines)p.setMap(null);
 activePolylines=[];
 if(infoWindow)infoWindow.close();
}

function createStopBadge(index,color,isDarkText,isEndpoint){
 const badge=el('div',isEndpoint?'vdc-map-pin vdc-map-pin-major':'vdc-map-pin');
 badge.style.setProperty('--pin-color',color);
 if(isDarkText)badge.classList.add('vdc-map-pin-darktext');
 badge.textContent=String(index+1);
 return badge;
}

function openStopInfo(stopId,idx,offset,anchor){
 if(!mapInstance||!infoWindow)return;
 const coord=stopCache.get(stopId);
 if(!coord)return;

 const header=el('div','vdc-map-iw-head');
 header.textContent=(idx+1)+'. '+data.stops[stopId];

 const body=el('div','vdc-map-iw-body');
 const aliases=core.stopAliases(stopId);
 if(aliases.length){
  body.append(el('p','vdc-map-iw-alias','Também conhecido como: '+aliases.join(' / ')));
 }
 body.append(el('p','vdc-map-iw-meta',offset===0?'Saída do terminal neste sentido':'Passagem estimada: +'+offset+' min após a saída'));

 const link=el('a','vdc-map-iw-link','Consultar horários desta parada →');
 link.href='./?origem='+encodeURIComponent(stopId);
 body.append(link);

 infoWindow.setHeaderContent(header);
 infoWindow.setContent(body);
 infoWindow.open({
  map:mapInstance,
  anchor,
  shouldFocus:false
 });
 mapInstance.panTo({lat:coord.lat,lng:coord.lng});
}

async function drawActiveRoute(){
 const token=++renderToken;
 const route=data.routes[activeRouteKey];
 const lineInfo=data.lines[route.line];
 const uniqueIds=[...new Set(route.stops.map(([id])=>id))];

 renderStopList(()=>{});
 if(!mapInstance)return;
 statusNote.textContent='Localizando paradas da linha '+lineInfo.name+'...';

 try{
  const [{Place},{Polyline},{AdvancedMarkerElement},{LatLngBounds}]=await Promise.all([
   google.maps.importLibrary('places'),
   google.maps.importLibrary('maps'),
   google.maps.importLibrary('marker'),
   google.maps.importLibrary('core')
  ]);

  const center=await resolveCampusCenter(Place);
  if(token!==renderToken)return;

  await resolveMissingStops(uniqueIds,Place,{lat:center.lat,lng:center.lng});
  if(token!==renderToken)return;

  clearMapOverlays();

  const points=[];
  const bounds=new LatLngBounds();
  const markersByStop=new Map();

  route.stops.forEach(([stopId,offset],idx)=>{
   const coord=stopCache.get(stopId);
   if(!coord)return;
   const pos={lat:coord.lat,lng:coord.lng};
   points.push({stopId,offset,idx,pos});
   bounds.extend(pos);

   // Se a mesma parada aparece no início e no fim do loop circular, evita sobrepor dois pinos idênticos
   if(markersByStop.has(stopId))return;

   const isEndpoint=idx===0||idx===route.stops.length-1;
   const marker=new AdvancedMarkerElement({
    map:mapInstance,
    position:pos,
    title:(idx+1)+'. '+data.stops[stopId],
    zIndex:isEndpoint?20:10
   });
   marker.append(createStopBadge(idx,lineInfo.color,route.line==='ER',isEndpoint));
   marker.addListener('click',()=>openStopInfo(stopId,idx,offset,marker));
   activeMarkers.push(marker);
   markersByStop.set(stopId,marker);
  });

  // Renderiza o traçado pelas vias usando Routes API (com cache por rota e fallback esquemático)
  let usedRoadRoute=false;
  if(points.length>=2&&!routesApiDisabled){
   try{
    let cachedPath=routePathCache.get(activeRouteKey);
    if(!cachedPath){
     const {Route}=await google.maps.importLibrary('routes');
     if(token!==renderToken)return;
     const origin=points[0].pos;
     const destination=points[points.length-1].pos;
     const intermediates=points.slice(1,-1).map(p=>({location:p.pos}));
     const {routes}=await Route.computeRoutes({
      origin,
      destination,
      intermediates,
      travelMode:'DRIVING',
      fields:['path','viewport'],
      internalUsageAttributionIds:[ATTRIBUTION_ID]
     });
     if(token!==renderToken)return;
     const firstRoute=routes?.[0];
     if(firstRoute?.path?.length){
      cachedPath=firstRoute.path;
      routePathCache.set(activeRouteKey,cachedPath);
     }
    }
    if(cachedPath){
     const poly=new Polyline({
      path:cachedPath,
      strokeColor:lineInfo.color,
      strokeOpacity:0.9,
      strokeWeight:5,
      map:mapInstance
     });
     activePolylines.push(poly);
     usedRoadRoute=true;
    }
   }catch(err){
    // Sem auto-retry em erros de cota ou permissão (429/403/400)
    routesApiDisabled=true;
    console.warn('Routes API indisponível, usando traçado esquemático:',err);
   }
  }

  if(!usedRoadRoute&&points.length>=2){
   const poly=new Polyline({
    path:points.map(p=>p.pos),
    geodesic:true,
    strokeColor:lineInfo.color,
    strokeOpacity:0.85,
    strokeWeight:4,
    map:mapInstance
   });
   activePolylines.push(poly);
  }

  if(!bounds.isEmpty()){
   mapInstance.fitBounds(bounds,{top:36,right:36,bottom:36,left:36});
  }

  const missingCount=uniqueIds.length-markersByStop.size;
  if(missingCount>0){
   statusNote.textContent=lineInfo.name+': '+markersByStop.size+' de '+uniqueIds.length+' paradas exibidas no mapa.';
  }else if(usedRoadRoute){
   statusNote.textContent=lineInfo.name+' · '+route.stops.length+' paradas · traçado viário estimado via Google Maps.';
  }else{
   statusNote.textContent=lineInfo.name+' · '+route.stops.length+' paradas · traçado esquemático entre paradas (Routes API desativada nesta chave).';
  }

  renderStopList((stopId,idx,offset)=>{
   const marker=markersByStop.get(stopId);
   if(marker){
    openStopInfo(stopId,idx,offset,marker);
    stage.scrollIntoView({behavior:'smooth',block:'nearest'});
   }
  });
 }catch(err){
  if(token!==renderToken)return;
  haltedError=true;
  console.error('Erro ao renderizar mapa das linhas:',err);
  renderKeyPrompt('Não foi possível consultar o Google Maps com esta chave ('+(err?.message||'erro de autenticação ou cota')+'). Confira a chave e tente novamente.');
 }
}

async function initOrUpdateMap(){
 renderTabs();
 const route=data.routes[activeRouteKey];
 renderStopList(()=>{});

 if(!navigator.onLine){
  keyBar.replaceChildren();
  stage.replaceChildren();
  statusNote.textContent='Você está offline: o mapa interativo precisa de internet, mas a sequência de paradas abaixo segue disponível.';
  return;
 }

 const apiKey=getApiKey();
 if(!apiKey){
  renderKeyPrompt('');
  return;
 }

 if(haltedError){
  renderKeyPrompt('O carregamento do mapa foi interrompido após erro na chave atual.');
  return;
 }

 renderKeyToolbar();

 if(!mapInstance){
  stage.replaceChildren();
  const canvas=el('div','vdc-map-canvas');
  canvas.id='vdc-map-canvas';
  canvas.style.width='100%';
  canvas.style.minHeight='340px';
  canvas.setAttribute('role','region');
  canvas.setAttribute('aria-label','Mapa interativo das linhas do Circular da UFRN');
  stage.append(canvas);
  statusNote.textContent='Carregando Google Maps Platform...';

  try{
   await ensureMapsBootstrap(apiKey);
   const [{Map,InfoWindow},{Place},{ColorScheme}]=await Promise.all([
    google.maps.importLibrary('maps'),
    google.maps.importLibrary('places'),
    google.maps.importLibrary('core')
   ]);

   const center=await resolveCampusCenter(Place);
   const isDark=document.body.classList.contains('dark');

   mapInstance=new Map(canvas,{
    center:{lat:center.lat,lng:center.lng},
    zoom:15,
    mapId:'DEMO_MAP_ID',
    colorScheme:isDark?ColorScheme.DARK:ColorScheme.LIGHT,
    gestureHandling:'cooperative',
    mapTypeControl:false,
    streetViewControl:true,
    fullscreenControl:true,
    internalUsageAttributionIds:[ATTRIBUTION_ID]
   });

   infoWindow=new InfoWindow({maxWidth:300});
  }catch(err){
   haltedError=true;
   mapInstance=null;
   console.error('Erro ao inicializar Google Maps:',err);
   renderKeyPrompt('Não foi possível iniciar o Google Maps ('+(err?.message||'verifique a chave e as APIs habilitadas')+').');
   return;
  }
 }

 drawActiveRoute();
}

function updateSelection(){
 renderTabs();
 if(mapInstance){
  drawActiveRoute();
 }else{
  renderStopList(()=>{});
 }
}

initOrUpdateMap();
})();
