(()=>{
const {stops,lines,vacationRows}=VDC_DATA;
const CORE=window.VDC_CORE;
const m=CORE.minutes,now=CORE.now,hh=CORE.hh;
const code=l=>(lines[l]&&lines[l].code)||l;
const lineName=l=>(lines[l]&&lines[l].name)||l;
const lineColor=l=>(lines[l]&&lines[l].color)||'#2b7331';
const lineSoft=l=>(lines[l]&&lines[l].soft)||'#edf6ee';
const lineSoftDark=l=>(lines[l]&&lines[l].softDark)||'#1d2b21';
const wait=v=>v<=1?'agora':v<60?'em ~'+v+' min':'~ '+hh(now()+v);
const waitExact=(v,scheduled)=>!scheduled?wait(v):v<=1?'agora':v<60?'em '+v+' min':'às '+hh(now()+v);

const origin=document.querySelector('#origin'),dest=document.querySelector('#dest');
CORE.populateStopSelect(origin,true);
CORE.populateStopSelect(dest,true);

const safeRead=k=>{try{return localStorage.getItem(k)}catch{return null}};
const safeWrite=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
const params=new URLSearchParams(location.search);
const selected=(param,key,fallback)=>{const p=params.get(param);return p&&stops[p]?p:stops[safeRead(key)]?safeRead(key):fallback};
origin.value=selected('origem','vdc-origin','ru');
dest.value=selected('destino','vdc-dest','via');

function setBestColor(box,l){
 box.style.setProperty('--best-color',lineColor(l));
 box.style.setProperty('--best-soft',lineSoft(l));
 box.style.setProperty('--best-soft-dark',lineSoftDark(l));
}

function tripLink(o,d){
 const u=new URL('./ferias.html',location.href);
 u.searchParams.set('origem',o);
 u.searchParams.set('destino',d);
 return u.toString();
}

function bindCopyRoute(btn,o,d){
 if(!btn)return;
 let timer=null;
 btn.onclick=async()=>{
  const url=tripLink(o,d);
  try{
   if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url)}
   else{
    const tmp=document.createElement('input');
    tmp.value=url;document.body.append(tmp);tmp.select();document.execCommand('copy');tmp.remove();
   }
   btn.textContent='Link copiado!';
   clearTimeout(timer);
   timer=setTimeout(()=>{btn.textContent='Copiar link do trajeto'},2500);
  }catch{
   btn.textContent='Copie pela barra de endereço';
  }
 };
}

function renderCalendarNotice(){
 const info=CORE.service(),box=document.querySelector('#vacationCalendarNotice'),badge=document.querySelector('#vacationStatus');
 if(!box)return;
 if(info.kind==='weekday'){
  badge.textContent='Férias · '+new Intl.DateTimeFormat('pt-BR',{weekday:'long'}).format(new Date());
  box.hidden=true;box.innerHTML='';return;
 }
 badge.textContent='Férias · '+info.label;
 box.hidden=false;
 box.innerHTML='<div class="service-alert" role="alert"><span class="alert-icon" aria-hidden="true">!</span><div><strong>'+info.label+(info.detail?' · '+info.detail:'')+'</strong><p>'+info.message+' Os horários abaixo servem apenas como referência de dias úteis nas férias.</p></div></div>';
}

function timelineStopsHTML(leg,firstLabel,lastLabel){
 const list=leg.r.stops.slice(leg.a,leg.b+1),base=list[0][1];
 return list.map((s,i)=>{
  const first=i===0,last=i===list.length-1,t=hh(leg.pass+s[1]-base),scheduled=first&&leg.scheduledOrigin;
  return '<div class="stop '+((first||last)?'major':'')+'"><span class="node"></span><div><b>'+stops[s[0]]+'</b><small>'+(first?(firstLabel||(scheduled?'embarque · saída programada':'embarque · passagem estimada')):last?(lastLabel||'desembarque · estimado'):'passagem estimada')+'</small></div><time>'+(scheduled?t:'~ '+t)+'</time></div>';
 }).join('');
}

function renderRoute(b){
 document.querySelector('.route-section').hidden=false;
 const list=b.r.stops.slice(b.a,b.b+1),c=lineColor(b.line);
 document.querySelector('#routeCard').innerHTML='<div class="route-summary"><span class="line-chip" style="--c:'+c+'">'+code(b.line)+'</span><div><b>'+lineName(b.line)+'</b><span> · '+(list.length>2?(list.length-2)+' parada'+(list.length>3?'s':'')+' no caminho':'direto')+'</span></div></div><div class="timeline" style="--c:'+c+'">'+timelineStopsHTML(b)+'</div><div class="estimate-note"><strong>~ horário aproximado.</strong> Estimativas calculadas sobre o percurso do Circular Direto na tabela de férias.</div>';
}

function renderConnectionRoute(c){
 document.querySelector('.route-section').hidden=false;
 const leg1HTML='<div class="route-summary"><span class="line-chip" style="--c:'+lineColor(c.leg1.line)+'">'+code(c.leg1.line)+'</span><div><b>Trecho 1 · '+lineName(c.leg1.line)+'</b><span> · até '+stops[c.hub]+'</span></div></div><div class="timeline" style="--c:'+lineColor(c.leg1.line)+'">'+timelineStopsHTML(c.leg1,null,'chegada no '+stops[c.hub]+' · estimado')+'</div>';
 const transferHTML='<div class="transfer-banner"><strong>Passagem pelo '+stops[c.hub]+'</strong><span>Espera estimada para a próxima saída: ~ '+c.waitTransfer+' min (confirme com o motorista se o ônibus segue viagem).</span></div>';
 const leg2HTML='<div class="route-summary"><span class="line-chip" style="--c:'+lineColor(c.leg2.line)+'">'+code(c.leg2.line)+'</span><div><b>Trecho 2 · '+lineName(c.leg2.line)+'</b><span> · a partir de '+stops[c.hub]+'</span></div></div><div class="timeline" style="--c:'+lineColor(c.leg2.line)+'">'+timelineStopsHTML(c.leg2,c.leg2.scheduledOrigin?'embarque · saída programada no '+stops[c.hub]:'embarque · estimado',null)+'</div>';
 document.querySelector('#routeCard').innerHTML=leg1HTML+transferHTML+leg2HTML+'<div class="estimate-note"><strong>~ horário aproximado.</strong> Trajeto estimado pela tabela de férias com passagem pelo Terminal RU.</div>';
}

let lastPair='',altWasSelected=null;

function renderConnections(o,d,conns,box,wasOpen){
 const c=conns[0],alts=conns.slice(1);
 setBestColor(box,c.leg1.line);
 let a='';
 alts.forEach((x,i)=>{
  a+='<button class="alt-item" type="button" data-conn="'+i+'"><span class="alt-badge" style="--c:'+lineColor(x.leg1.line)+'">'+code(x.leg1.line)+'</span><span><b>'+lineName(x.leg1.line)+' (via '+stops[x.hub]+')</b><small>espera estimada ~ '+x.waitTransfer+' min · toque para ver</small></span><span class="alt-time">'+waitExact(x.wait,x.leg1.scheduledOrigin)+'<small>chegada ~ '+hh(x.arrival)+'</small></span></button>';
 });
 box.innerHTML='<div class="best-top"><div><div class="result-kicker">Trajeto via '+stops[c.hub]+' · Férias</div><div class="line-row"><span class="line-chip" style="--c:'+lineColor(c.leg1.line)+'">'+code(c.leg1.line)+'</span><div><h3 class="result-title">'+lineName(c.leg1.line)+'</h3><div class="route-name">'+stops[o]+' → '+stops[c.hub]+' → '+stops[d]+'</div></div></div></div><div class="eta"><strong>'+waitExact(c.wait,c.leg1.scheduledOrigin)+'</strong><span>'+(c.leg1.scheduledOrigin?'saída programada '+hh(c.pass):'passagem estimada ~ '+hh(c.pass))+' · chegada ~ '+hh(c.arrival)+'</span></div></div><div class="action-row">'+(alts.length?'<button class="secondary" id="toggleAlt" type="button" aria-expanded="false">Outras opções</button>':'')+'<button class="secondary" id="copyRouteBtn" type="button">Copiar link do trajeto</button><a class="secondary" href="#horarios">Ver tabela completa</a></div><div class="alternatives" id="alternatives">'+a+'</div>';
 bindCopyRoute(box.querySelector('#copyRouteBtn'),o,d);
 if(alts.length){
  const alt=box.querySelector('#alternatives'),btn=box.querySelector('#toggleAlt');
  const setOpen=open=>{
   alt.classList.toggle('show',open);
   btn.textContent=open?'Ocultar opções':'Outras opções';
   btn.setAttribute('aria-expanded',String(open));
  };
  if(wasOpen)setOpen(true);
  btn.onclick=()=>setOpen(!alt.classList.contains('show'));
  alt.querySelectorAll('[data-conn]').forEach(el=>el.onclick=()=>{
   renderConnectionRoute(alts[+el.dataset.conn]);
   document.querySelector('.route-section').scrollIntoView({behavior:'smooth',block:'start'});
  });
 }
 renderConnectionRoute(c);
}

function renderBest(preserveState=false){
 const o=origin.value,d=dest.value,pair=o+'|'+d;
 const box=document.querySelector('#bestCard'),route=document.querySelector('#routeCard');
 const wasOpen=preserveState&&lastPair===pair&&Boolean(box.querySelector('#alternatives.show'));
 if(lastPair!==pair)altWasSelected=null;
 lastPair=pair;

 route.closest('.route-section').hidden=true;
 safeWrite('vdc-origin',o);safeWrite('vdc-dest',d);
 box.style.removeProperty('--best-color');box.style.removeProperty('--best-soft');box.style.removeProperty('--best-soft-dark');

 if(o===d){
  box.innerHTML='<div class="best-top"><div><div class="result-kicker">Escolha dois locais diferentes</div><h3 class="result-title">Origem e destino estão iguais.</h3></div></div>';
  route.innerHTML='';return;
 }

 const iso=CORE.localISO();
 const list=CORE.candidates(o,d,iso,CORE.now(),8,'vacation');
 if(!list.length){
  const directExists=CORE.candidates(o,d,iso,0,1,'vacation').length>0;
  const conns=!directExists?CORE.connections(o,d,iso,CORE.now(),4,'ru','vacation'):[];
  if(conns.length){
   renderConnections(o,d,conns,box,wasOpen);
   return;
  }
  const connExists=!directExists&&CORE.connections(o,d,iso,0,1,'ru','vacation').length>0;
  const hasAnyToday=directExists||connExists;
  box.innerHTML='<div class="best-top"><div><div class="result-kicker">'+(hasAnyToday?'Sem horários restantes hoje nas férias':'Sem trajeto direto')+'</div><h3 class="result-title">'+(hasAnyToday?'Não há mais saídas na tabela de férias hoje.':'Não encontramos trajeto direto para essa combinação.')+'</h3><div class="route-name">'+(hasAnyToday?'A última viagem sai do RU às 18:25 e termina no Via Direta às 18:40, sem retorno ao RU. Consulte a tabela completa abaixo.':'Verifique outro ponto de embarque ou consulte a tabela abaixo.')+'</div></div></div><div class="action-row"><button class="secondary" id="copyRouteBtn" type="button">Copiar link do trajeto</button><a class="secondary" href="#horarios">Ver tabela completa</a></div>';
  bindCopyRoute(box.querySelector('#copyRouteBtn'),o,d);
  route.innerHTML='';return;
 }

 const b=list[0],alts=list.slice(1,5);
 setBestColor(box,b.line);
 let a='';
 alts.forEach((x,i)=>{
  const subtitle=(x.scheduledOrigin?'saída programada '+hh(x.pass):'passagem estimada ~ '+hh(x.pass))+' · toque para ver o trajeto';
  a+='<button class="alt-item" type="button" data-alt="'+i+'"><span class="alt-badge" style="--c:'+lineColor(x.line)+'">'+code(x.line)+'</span><span><b>'+lineName(x.line)+'</b><small>'+subtitle+'</small></span><span class="alt-time">'+waitExact(x.wait,x.scheduledOrigin)+'<small>chegada estimada ~ '+hh(x.arrival)+'</small></span></button>';
 });

 box.innerHTML='<div class="best-top"><div><div class="result-kicker">Próxima saída estimada · Férias</div><div class="line-row"><span class="line-chip" style="--c:'+lineColor(b.line)+'">'+code(b.line)+'</span><div><h3 class="result-title">'+lineName(b.line)+'</h3><div class="route-name">'+stops[o]+' → '+stops[d]+'</div></div></div></div><div class="eta"><strong>'+waitExact(b.wait,b.scheduledOrigin)+'</strong><span>'+(b.scheduledOrigin?'saída programada '+hh(b.pass):'passagem estimada ~ '+hh(b.pass))+' · chegada estimada ~ '+hh(b.arrival)+'</span></div></div><div class="action-row">'+(alts.length?'<button class="secondary" id="toggleAlt" type="button" aria-expanded="false">Próximos horários ('+alts.length+')</button>':'')+'<button class="secondary" id="copyRouteBtn" type="button">Copiar link do trajeto</button><a class="secondary" href="#horarios">Ver tabela completa</a></div><div class="alternatives" id="alternatives">'+a+'</div>';
 bindCopyRoute(box.querySelector('#copyRouteBtn'),o,d);

 let activeRoute=b;
 if(alts.length){
  const alt=box.querySelector('#alternatives'),btn=box.querySelector('#toggleAlt');
  const setOpen=open=>{
   alt.classList.toggle('show',open);
   btn.textContent=open?'Ocultar horários':'Próximos horários ('+alts.length+')';
   btn.setAttribute('aria-expanded',String(open));
  };
  if(wasOpen)setOpen(true);
  btn.onclick=()=>setOpen(!alt.classList.contains('show'));
  alt.querySelectorAll('[data-alt]').forEach(el=>el.onclick=()=>{
   const x=alts[+el.dataset.alt];
   altWasSelected=x.line+'|'+x.pass;
   renderRoute(x);
   document.querySelector('.route-section').scrollIntoView({behavior:'smooth',block:'start'});
  });
  if(preserveState&&altWasSelected){
   const matched=alts.find(x=>(x.line+'|'+x.pass)===altWasSelected);
   if(matched)activeRoute=matched;
  }
 }
 renderRoute(activeRoute);
}

function renderDepartures(){
 const stopId=origin.value,rows=CORE.passages(stopId,CORE.localISO(),CORE.now(),4,'vacation');
 document.querySelector('#departureContext').textContent='Em '+stops[stopId]+' · horários estimados nas férias.';
 document.querySelector('#departures').innerHTML=rows.map(x=>'<div class="departure card" style="--c:'+lineColor(x.line)+'"><div class="code">'+code(x.line)+'</div><time>'+(x.scheduledOrigin?'':'~ ')+hh(x.pass)+'</time><span>'+lineName(x.line)+'</span><small>'+(x.scheduledOrigin?'Horário na tabela':'Passagem estimada')+'</small></div>').join('')||'<div class="departure card departure-empty">Sem próximas passagens restantes hoje neste ponto na tabela de férias.</div>';
}

function renderVacationTable(){
 const body=document.querySelector('#vacationTableBody');
 if(!body||!Array.isArray(vacationRows))return;
 const currentMin=CORE.service().kind==='weekday'?now():-1;
 let nextIdx=-1;
 if(currentMin>=0){
  nextIdx=vacationRows.findIndex(([ru,vd,isLast])=>{
   const ref=ru==='--'?m(vd):m(ru);
   return isLast?m(ru)>=currentMin:ref>=currentMin;
  });
 }
 const gapAfter=new Set([4,10]);
 const html=[];
 vacationRows.forEach(([ru,vd,isLast],idx)=>{
  const classes=['vacation-row'];
  if(idx%2===1)classes.push('alt');
  if(idx===nextIdx)classes.push('next');
  if(isLast)classes.push('last-trip');
  const ruNote=idx===nextIdx&&ru!=='--'?'Próxima saída':isLast?'Última saída':'';
  const vdNote=idx===nextIdx&&ru==='--'?'Próxima saída':isLast?'Término (sem retorno ao RU)':'';
  html.push('<div class="'+classes.join(' ')+'"><div class="vacation-cell'+(ru==='--'?' empty':'')+'">'+ru+(ruNote?'<small>'+ruNote+'</small>':'')+'</div><div class="vacation-cell">'+vd+(vdNote?'<small>'+vdNote+'</small>':'')+'</div></div>');
  if(gapAfter.has(idx))html.push('<div class="vacation-gap" aria-hidden="true"></div>');
 });
 body.innerHTML=html.join('');
}

document.querySelector('#findBtn').onclick=()=>renderBest(false);
origin.onchange=()=>{renderBest(false);renderDepartures()};
dest.onchange=()=>renderBest(false);
document.querySelector('#swapBtn').onclick=()=>{const x=origin.value;origin.value=dest.value;dest.value=x;renderBest(false);renderDepartures()};

const theme=document.querySelector('#themeToggle'),saved=safeRead('vai-de-circular-theme')||safeRead('vai-circular-theme');
if(saved==='dark')document.body.classList.add('dark');
const sync=()=>{const dark=document.body.classList.contains('dark');theme.textContent=dark?'☀':'◐';theme.setAttribute('aria-label',dark?'Ativar modo claro':'Ativar modo escuro');theme.setAttribute('aria-pressed',String(dark))};
theme.onclick=()=>{document.body.classList.toggle('dark');safeWrite('vai-de-circular-theme',document.body.classList.contains('dark')?'dark':'light');sync()};
sync();

const top=document.querySelector('#toTop');
addEventListener('scroll',()=>top.classList.toggle('show',scrollY>420),{passive:true});
top.onclick=()=>scrollTo({top:0,behavior:'smooth'});

renderCalendarNotice();renderBest(false);renderDepartures();renderVacationTable();
setInterval(()=>{renderCalendarNotice();renderBest(true);renderDepartures();renderVacationTable()},60000);
})();
