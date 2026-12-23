(()=>{
const {schedule,stops,lines}=VDC_DATA;
const CORE=window.VDC_CORE;
const m=CORE.minutes,now=CORE.now,hh=CORE.hh;
const code=l=>(lines[l]&&lines[l].code)||l;
const lineName=l=>(lines[l]&&lines[l].name)||l;
const lineColor=l=>(lines[l]&&lines[l].color)||'#f4dd19';
const lineSoft=l=>(lines[l]&&lines[l].soft)||'#fff8d8';
const lineSoftDark=l=>(lines[l]&&lines[l].softDark)||'#2a2818';
const day=()=>{const k=CORE.service().kind;return k==='saturday'?'saturday':k==='sunday'?'sunday':'weekday'};

function buildOptions(o,d){
 const rows=CORE.candidates(o,d,CORE.localISO(),CORE.now(),60);
 if(!rows.length)return[];
 const primary=rows[0],alts=[],seenLine=new Set([primary.line]);
 for(const x of rows.slice(1)){
  if(!seenLine.has(x.line)){seenLine.add(x.line);alts.push(x)}
 }
 const nextSame=rows.find(x=>x!==primary&&x.line===primary.line&&x.pass>primary.pass);
 if(nextSame)alts.push({...nextSame,isNextSameLine:true});
 alts.sort((a,b)=>a.pass-b.pass||a.arrival-b.arrival);
 return[primary,...alts.slice(0,4)];
}

const wait=(v,approx=false)=>v<=1?'agora':v<60?(approx?'em ~'+v+' min':'em '+v+' min'):(approx?'~ '+hh(now()+v):'às '+hh(now()+v));
const origin=document.querySelector('#origin'),dest=document.querySelector('#dest');
CORE.populateStopSelect(origin,true);
CORE.populateStopSelect(dest,true);

const safeRead=k=>{try{return localStorage.getItem(k)}catch{return null}};
const safeWrite=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
const params=new URLSearchParams(location.search);
const selected=(param,key,fallback)=>{const p=params.get(param);return p&&stops[p]?p:stops[safeRead(key)]?safeRead(key):fallback};
origin.value=selected('origem','vdc-origin','via');
dest.value=selected('destino','vdc-dest','rei');

function badgeClass(l){return l==='ER'?' er':''}
function setBestColor(box,l){
 box.style.setProperty('--best-color',lineColor(l));
 box.style.setProperty('--best-soft',lineSoft(l));
 box.style.setProperty('--best-soft-dark',lineSoftDark(l));
}
function tripLink(o,d){
 const u=new URL('./',location.href);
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

function renderVacationNotice(){
 const box=document.querySelector('#vacationNotice'),modal=document.querySelector('#vacationModal'),cfg=VDC_DATA.vacationNotice;
 if(!box)return;
 if(!cfg||!cfg.active){
  box.hidden=true;box.innerHTML='';
  if(modal){modal.hidden=true;modal.innerHTML=''}
  return;
 }
 box.hidden=false;
 box.innerHTML='<div class="vacation-banner card" role="region" aria-label="Aviso de horário de férias"><div class="vacation-banner-copy"><span class="vacation-pill"><i class="vacation-dot" aria-hidden="true"></i>'+cfg.badge+'</span><strong>'+cfg.title+'</strong><p>'+cfg.desc+'</p></div><a class="vacation-cta" href="ferias.html">'+cfg.cta+' <span aria-hidden="true">→</span></a></div>';

 if(!modal)return;
 let seen=false;
 try{seen=sessionStorage.getItem('vdc-vacation-modal-seen')==='1'}catch{}
 if(seen)return;
 modal.hidden=false;
 modal.innerHTML='<div class="vacation-modal-backdrop" data-close="1"></div><div class="vacation-modal-dialog card" role="dialog" aria-modal="true" aria-labelledby="vacationModalTitle" tabindex="-1"><button class="vacation-modal-close" type="button" aria-label="Fechar aviso" data-close="1">×</button><span class="vacation-pill"><i class="vacation-dot" aria-hidden="true"></i>'+cfg.badge+'</span><h2 id="vacationModalTitle">'+cfg.title+'</h2><p>'+cfg.desc+'</p><div class="vacation-modal-actions"><a class="vacation-modal-primary" href="ferias.html" id="vacationModalGo">'+cfg.cta+' <span aria-hidden="true">→</span></a><button class="secondary vacation-modal-dismiss" type="button" data-close="1">Continuar na consulta normal</button></div></div>';
 const close=()=>{
  modal.hidden=true;modal.innerHTML='';
  try{sessionStorage.setItem('vdc-vacation-modal-seen','1')}catch{}
  document.removeEventListener('keydown',onKey);
 };
 const onKey=e=>{if(e.key==='Escape')close()};
 document.addEventListener('keydown',onKey);
 modal.querySelectorAll('[data-close]').forEach(el=>el.addEventListener('click',close));
 const dlg=modal.querySelector('.vacation-modal-dialog'),go=modal.querySelector('#vacationModalGo');
 if(go)go.addEventListener('click',()=>{try{sessionStorage.setItem('vdc-vacation-modal-seen','1')}catch{}});
 if(dlg)requestAnimationFrame(()=>dlg.focus());
}

function serviceBadge(){
 const info=CORE.service(),d=info.kind;
 const b=document.querySelector('#serviceBadge');
 b.textContent=d==='weekday'?'Dias úteis · '+new Intl.DateTimeFormat('pt-BR',{weekday:'long'}).format(new Date()):info.label;
 document.querySelector('#saturdayNotice').hidden=d!=='saturday';
 document.querySelector('#serviceMeta').textContent=d==='weekday'?'Tabelas conferidas · out/2026':info.detail;
 document.querySelector('#bestHeading').textContent=d==='weekday'?'Melhor opção estimada':'Consulta de horários';
 document.querySelector('#departuresHeading').textContent=d==='weekday'?'Próximos horários':'Consulta de horários';
}

let lastPair='',altWasSelected=null;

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
 const info=CORE.service();
 if(info.kind==='holiday'){
  box.innerHTML='<div class="best-top"><div><div class="result-kicker">Data especial · '+info.detail+'</div><h3 class="result-title">Operação não confirmada hoje.</h3><div class="route-name">Não recomendamos saídas com a tabela de dias úteis. Confirme a circulação antes de ir ao ponto.</div></div></div>';
  route.innerHTML='';return;
 }
 if(info.kind==='sunday'){
  box.innerHTML='<div class="best-top"><div><div class="result-kicker">Domingo</div><h3 class="result-title">Não há programação de domingo cadastrada.</h3><div class="route-name">Consulte abaixo os horários de dias úteis e sábado.</div></div></div>';
  route.innerHTML='';return;
 }
 if(info.kind==='saturday'){
  box.innerHTML='<div class="best-top"><div><div class="result-kicker">Sábado · operação não confirmada</div><h3 class="result-title">Não é possível recomendar um ônibus agora.</h3><div class="route-name">A tabela de sábado é histórica e não comprova que haja veículos em circulação. Consulte os horários apenas como referência e confirme o serviço antes de sair.</div></div></div>';
  route.innerHTML='';return;
 }

 const list=buildOptions(o,d);
 if(!list.length){
  const directExists=CORE.candidates(o,d,CORE.localISO(),0,1).length>0;
  const conns=!directExists?CORE.connections(o,d,CORE.localISO(),CORE.now(),4):[];
  if(conns.length){
   renderConnections(o,d,conns,box,wasOpen);
   return;
  }
  const connExists=!directExists&&CORE.connections(o,d,CORE.localISO(),0,1).length>0;
  const hasAnyToday=directExists||connExists;
  box.innerHTML='<div class="best-top"><div><div class="result-kicker">'+(hasAnyToday?'Sem horários restantes hoje':'Sem trajeto direto')+'</div><h3 class="result-title">'+(hasAnyToday?'Não encontramos mais horários de referência para hoje.':'Não encontramos uma linha que faça esse trajeto diretamente.')+'</h3><div class="route-name">'+(hasAnyToday?'Consulte a tabela de horários ou planeje a viagem para outro dia.':'Para chegar ao destino, pode ser necessário trocar de ônibus ou caminhar parte do percurso.')+'</div></div></div><div class="action-row"><button class="secondary" id="copyRouteBtn" type="button">Copiar link do trajeto</button><a class="secondary" href="extras.html">Consultar outro dia</a></div>';
  bindCopyRoute(box.querySelector('#copyRouteBtn'),o,d);
  route.innerHTML='';return;
 }

 const b=list[0],alts=list.slice(1);
 setBestColor(box,b.line);
 let a='';
 alts.forEach((x,i)=>{
  const subtitle=(x.isNextSameLine?'Próxima saída desta linha · ':'')+(x.scheduledOrigin?'saída programada '+hh(x.pass):'passagem estimada ~ '+hh(x.pass))+' · toque para ver o trajeto';
  a+='<button class="alt-item" type="button" data-alt="'+i+'"><span class="alt-badge'+badgeClass(x.line)+'" style="--c:'+lineColor(x.line)+'">'+code(x.line)+'</span><span><b>'+lineName(x.line)+'</b><small>'+subtitle+'</small></span><span class="alt-time">'+wait(x.wait,!x.scheduledOrigin)+'<small>chegada estimada ~ '+hh(x.arrival)+'</small></span></button>';
 });

 box.innerHTML='<div class="best-top"><div><div class="result-kicker">Melhor opção estimada</div><div class="line-row"><span class="line-chip'+badgeClass(b.line)+'" style="--c:'+lineColor(b.line)+'">'+code(b.line)+'</span><div><h3 class="result-title">'+lineName(b.line)+'</h3><div class="route-name">'+stops[o]+' → '+stops[d]+'</div></div></div></div><div class="eta"><strong>'+wait(b.wait,!b.scheduledOrigin)+'</strong><span>'+(b.scheduledOrigin?'saída programada '+hh(b.pass):'passagem estimada ~ '+hh(b.pass))+' · chegada estimada ~ '+hh(b.arrival)+'</span></div></div><div class="action-row">'+(alts.length?'<button class="secondary" id="toggleAlt" type="button" aria-expanded="false">Outras opções</button>':'')+'<button class="secondary" id="copyRouteBtn" type="button">Copiar link do trajeto</button><a class="secondary" href="#horarios">Ver horários</a></div><div class="alternatives" id="alternatives">'+a+'</div>';

 bindCopyRoute(box.querySelector('#copyRouteBtn'),o,d);

 let activeRoute=b;
 if(alts.length){
  const alt=box.querySelector('#alternatives'),btn=box.querySelector('#toggleAlt');
  const setOpen=open=>{
   alt.classList.toggle('show',open);
   btn.textContent=open?'Ocultar opções':'Outras opções';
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

function renderConnections(o,d,conns,box,wasOpen){
 const c=conns[0],alts=conns.slice(1);
 setBestColor(box,c.leg1.line);
 let a='';
 alts.forEach((x,i)=>{
  a+='<button class="alt-item" type="button" data-conn="'+i+'"><span class="alt-badge'+badgeClass(x.leg1.line)+'" style="--c:'+lineColor(x.leg1.line)+'">'+code(x.leg1.line)+'→'+code(x.leg2.line)+'</span><span><b>'+lineName(x.leg1.line)+' + '+lineName(x.leg2.line)+'</b><small>conexão no '+stops[x.hub]+' (~'+x.waitTransfer+' min de espera) · toque para ver</small></span><span class="alt-time">'+wait(x.wait,!x.leg1.scheduledOrigin)+'<small>chegada ~ '+hh(x.arrival)+'</small></span></button>';
 });

 box.innerHTML='<div class="best-top"><div><div class="result-kicker">Sem linha direta · conexão via '+stops[c.hub]+'</div><div class="line-row"><div class="transfer-chips"><span class="line-chip'+badgeClass(c.leg1.line)+'" style="--c:'+lineColor(c.leg1.line)+'">'+code(c.leg1.line)+'</span><span class="transfer-plus" aria-hidden="true">→</span><span class="line-chip'+badgeClass(c.leg2.line)+'" style="--c:'+lineColor(c.leg2.line)+'">'+code(c.leg2.line)+'</span></div><div><h3 class="result-title">'+lineName(c.leg1.line)+' + '+lineName(c.leg2.line)+'</h3><div class="route-name">'+stops[o]+' → '+stops[c.hub]+' → '+stops[d]+'</div></div></div></div><div class="eta"><strong>'+wait(c.wait,!c.leg1.scheduledOrigin)+'</strong><span>'+(c.leg1.scheduledOrigin?'saída programada '+hh(c.pass):'passagem estimada ~ '+hh(c.pass))+' · conexão ~ '+c.waitTransfer+' min · chegada ~ '+hh(c.arrival)+'</span></div></div><div class="action-row">'+(alts.length?'<button class="secondary" id="toggleAlt" type="button" aria-expanded="false">Outras opções</button>':'')+'<button class="secondary" id="copyRouteBtn" type="button">Copiar link do trajeto</button><a class="secondary" href="#horarios">Ver horários</a></div><div class="alternatives" id="alternatives">'+a+'</div>';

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

function timelineStopsHTML(leg,firstLabel,lastLabel){
 const list=leg.r.stops.slice(leg.a,leg.b+1),base=list[0][1];
 return list.map((s,i)=>{
  const first=i===0,last=i===list.length-1,t=hh(leg.pass+s[1]-base),scheduled=first&&leg.scheduledOrigin;
  return '<div class="stop '+((first||last)?'major':'')+'"><span class="node"></span><div><b>'+stops[s[0]]+'</b><small>'+(first?(firstLabel||(scheduled?'embarque · saída programada':'embarque · passagem estimada')):last?(lastLabel||'desembarque · estimado'):'passagem estimada')+'</small></div><time>'+(scheduled?t:'~ '+t)+'</time></div>';
 }).join('');
}

function renderConnectionRoute(c){
 document.querySelector('.route-section').hidden=false;
 const leg1HTML='<div class="route-summary"><span class="line-chip'+badgeClass(c.leg1.line)+'" style="--c:'+lineColor(c.leg1.line)+'">'+code(c.leg1.line)+'</span><div><b>Trecho 1 · '+lineName(c.leg1.line)+'</b><span> · até '+stops[c.hub]+'</span></div></div><div class="timeline" style="--c:'+lineColor(c.leg1.line)+'">'+timelineStopsHTML(c.leg1,null,'chegada no '+stops[c.hub]+' · estimado')+'</div>';
 const transferHTML='<div class="transfer-banner"><strong>Conexão no '+stops[c.hub]+'</strong><span>Tempo estimado de espera: ~ '+c.waitTransfer+' min (confirme com o motorista se o ônibus segue viagem ou faça troca no terminal).</span></div>';
 const leg2HTML='<div class="route-summary"><span class="line-chip'+badgeClass(c.leg2.line)+'" style="--c:'+lineColor(c.leg2.line)+'">'+code(c.leg2.line)+'</span><div><b>Trecho 2 · '+lineName(c.leg2.line)+'</b><span> · a partir de '+stops[c.hub]+'</span></div></div><div class="timeline" style="--c:'+lineColor(c.leg2.line)+'">'+timelineStopsHTML(c.leg2,c.leg2.scheduledOrigin?'embarque · saída programada no '+stops[c.hub]:'embarque · estimado',null)+'</div>';
 document.querySelector('#routeCard').innerHTML=leg1HTML+transferHTML+leg2HTML+'<div class="estimate-note"><strong>~ horário aproximado.</strong> Trajeto com conexão estimado pelas tabelas de referência. Confirme o tempo de troca no terminal.</div>';
}

function renderRoute(b){
 document.querySelector('.route-section').hidden=false;
 const list=b.r.stops.slice(b.a,b.b+1),c=lineColor(b.line);
 document.querySelector('#routeCard').innerHTML='<div class="route-summary"><span class="line-chip'+badgeClass(b.line)+'" style="--c:'+c+'">'+code(b.line)+'</span><div><b>'+lineName(b.line)+'</b><span> · '+(list.length>2?(list.length-2)+' parada'+(list.length>3?'s':'')+' no caminho':'direto')+'</span></div></div><div class="timeline" style="--c:'+c+'">'+timelineStopsHTML(b)+'</div><div class="estimate-note"><strong>~ horário aproximado.</strong> Pode variar conforme trânsito, embarques e operação.</div>';
}

function renderDepartures(){
 const info=CORE.service(),box=document.querySelector('#departures'),ctx=document.querySelector('#departureContext');
 if(info.kind!=='weekday'){
  const note=info.kind==='holiday'?'Feriado ou data especial: '+info.detail+'. Sem confirmação da operação do Circular.':info.kind==='saturday'?'Sábado: circulação não confirmada; tabela histórica disponível abaixo.':'Não há programação de domingo cadastrada.';
  box.innerHTML='<div class="departure card departure-empty">'+note+'</div>';
  ctx.textContent=info.detail;return;
 }
 const stopId=origin.value,rows=CORE.passages(stopId,CORE.localISO(),CORE.now(),4);
 ctx.textContent='Em '+stops[stopId]+' · horários de referência.';
 box.innerHTML=rows.map(x=>'<div class="departure card" style="--c:'+lineColor(x.line)+'"><div class="code">'+code(x.line)+'</div><time>'+(x.scheduledOrigin?'':'~ ')+hh(x.pass)+'</time><span>'+lineName(x.line)+'</span><small>'+(x.scheduledOrigin?'Horário na tabela':'Passagem estimada')+'</small></div>').join('')||'<div class="departure card departure-empty">Sem próximas passagens de referência hoje neste ponto.</div>';
}

function renderLines(){
 document.querySelector('#lineCards').innerHTML=['D','I','ER','ECT'].map(l=>'<article class="line-card card" style="--c:'+lineColor(l)+'"><div class="line-code'+badgeClass(l)+'">'+code(l)+'</div><h3>'+lineName(l)+'</h3><p>'+lines[l].desc+'</p><div class="line-note">'+lines[l].note+'</div></article>').join('');
}

let schedDay=day()==='saturday'?'saturday':'weekday',schedLine=day()==='saturday'?'S':'D',schedTerminal=day()==='saturday'?'ru':'vd';
function renderDayTabs(){
 const box=document.querySelector('#dayTabs');box.innerHTML='';
 [['weekday','Dias úteis'],['saturday','Sábado']].forEach(([id,n])=>{
  const b=document.createElement('button');b.type='button';b.textContent=n;b.className=id===schedDay?'active':'';
  b.onclick=()=>{schedDay=id;schedLine=id==='weekday'?'D':'S';schedTerminal=id==='weekday'?'vd':'ru';renderSchedule()};
  box.appendChild(b);
 });
}
function renderSchedule(){
 renderDayTabs();
 const tabs=document.querySelector('#scheduleTabs'),terms=document.querySelector('#terminalTabs'),grid=document.querySelector('#timesGrid'),scheduleBox=document.querySelector('.schedule'),ls=schedDay==='weekday'?['D','I','ER','ECT']:['S'];
 document.querySelector('#scheduleSaturdayNotice').hidden=schedDay!=='saturday';
 scheduleBox.style.setProperty('--schedule-color',lineColor(schedLine));
 scheduleBox.dataset.line=schedLine;
 tabs.innerHTML='';
 ls.forEach(l=>{
  const b=document.createElement('button');b.type='button';b.textContent=code(l)+' · '+lineName(l);b.style.setProperty('--c',lineColor(l));b.className=l===schedLine?'active':'';b.dataset.line=l;
  b.onclick=()=>{schedLine=l;schedTerminal=schedDay==='weekday'?'vd':'ru';renderSchedule()};
  tabs.appendChild(b);
 });
 terms.innerHTML='';
 const tt=schedDay!=='weekday'?['ru']:['D','I'].includes(schedLine)?['vd','ru']:schedLine==='ER'?['vd','rei']:['vd','cet'];
 const terminalNames={vd:'Saída Via Direta',ru:'Saída Terminal RU',rei:'Saída Reitoria · estimada',cet:'Saída C&T / ECT · estimada'};
 tt.forEach(t=>{
  const b=document.createElement('button');b.type='button';b.textContent=terminalNames[t];b.style.setProperty('--c',lineColor(schedLine));b.className=t===schedTerminal?'active':'';
  b.onclick=()=>{schedTerminal=t;renderSchedule()};
  terms.appendChild(b);
 });
 const arr=(schedule[schedTerminal]||{})[schedLine]||[];
 const estimatedReturn=schedDay==='weekday'&&((schedLine==='ER'&&schedTerminal==='rei')||(schedLine==='ECT'&&schedTerminal==='cet'));
 const ni=CORE.service().kind==='weekday'&&schedDay==='weekday'?arr.findIndex(t=>m(t)>=now()):-1;
 grid.innerHTML=arr.map((t,i)=>'<div class="time '+(i===ni?'next':'')+'">'+(estimatedReturn?'~ ':'')+t+'</div>').join('')||'<div class="time time-empty">Sem horários cadastrados.</div>';
 document.querySelector('#scheduleStatus').textContent=schedDay==='weekday'?(estimatedReturn?'Retorno estimado · ~15 min após a saída da Via Direta':['ER','ECT'].includes(schedLine)?'Expresso · ~15 min por trecho':'Direto e Inverso conferidos · out/2026'):'Sábado · circulação não confirmada';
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

renderVacationNotice();serviceBadge();renderLines();renderSchedule();renderBest(false);renderDepartures();
setInterval(()=>{serviceBadge();renderBest(true);renderDepartures();renderSchedule()},60000);
})();
