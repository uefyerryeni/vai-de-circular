/* Vai de Circular — núcleo único para calendário, apelidos e estimativas de trajetos. Sem GPS. */
window.VDC_CORE=(()=>{
'use strict';
const data=window.VDC_DATA;
const two=n=>String(n).padStart(2,'0');
const localISO=(d=new Date())=>d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate());
const minutes=t=>{const [h,m]=t.split(':').map(Number);return h*60+m};
const hh=v=>{v=((v%1440)+1440)%1440;return two(Math.floor(v/60))+':'+two(v%60)};
const now=()=>new Date().getHours()*60+new Date().getMinutes();
const dateShift=(d,days)=>{const x=new Date(d.getFullYear(),d.getMonth(),d.getDate()+days,12);return localISO(x)};
const easter=y=>{const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k+7)%7,m=Math.floor((a+11*h+22*l)/451),n=h+l-7*m+114;return new Date(y,Math.floor(n/31)-1,n%31+1,12)};
const fixed={'01-01':'Confraternização Universal','01-06':'Santos Reis (Natal)','04-21':'Tiradentes','05-01':'Dia do Trabalhador','09-07':'Independência do Brasil','10-03':'Mártires de Cunhaú e Uruaçu (RN)','10-12':'Nossa Senhora Aparecida','11-02':'Finados','11-15':'Proclamação da República','11-20':'Consciência Negra','11-21':'Nossa Senhora da Apresentação (Natal)','12-25':'Natal'};
function holiday(iso){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(iso))return null;
 if(data?.exceptions?.[iso])return data.exceptions[iso];
 if(fixed[iso.slice(5)])return fixed[iso.slice(5)];
 const e=easter(+iso.slice(0,4));
 const moving=[[-48,'Carnaval (ponto facultativo)'],[-47,'Carnaval (ponto facultativo)'],[-2,'Sexta-feira Santa'],[60,'Corpus Christi (feriado municipal em Natal)']];
 for(const [offset,label] of moving)if(dateShift(e,offset)===iso)return label;
 return null;
}
function service(iso=localISO()){
 const d=new Date(iso+'T12:00:00'),day=d.getDay(),h=holiday(iso);
 if(h)return{kind:'holiday',label:'Feriado / data especial',detail:h,message:'A operação do Circular não está confirmada nesta data.'};
 if(day===0)return{kind:'sunday',label:'Domingo',detail:'Sem programação cadastrada',message:'Não há programação de domingo cadastrada.'};
 if(day===6)return{kind:'saturday',label:'Sábado',detail:'Operação não confirmada',message:'A tabela de sábado é histórica e não confirma circulação.'};
 return{kind:'weekday',label:'Dia útil',detail:'Horários de referência',message:'Horários estimados: sujeitos a alterações e sem localização em tempo real.'};
}
function stopAliases(id){
 if(!data?.stops?.[id])return[];
 const base=data.stops[id];
 const list=Array.isArray(data.aliases?.[id])?data.aliases[id]:[];
 return list.filter(a=>a&&a!==base);
}
function stopLabel(id,withAliases=false){
 const base=data?.stops?.[id]||'';
 if(!withAliases||!base)return base;
 const extra=stopAliases(id);
 return extra.length?base+' ('+extra.join(' / ')+')':base;
}
function sortedStops(){
 if(!data?.stops)return[];
 return Object.entries(data.stops).sort((a,b)=>a[1].localeCompare(b[1],'pt-BR'));
}
function populateStopSelect(selectEl,withAliases=true){
 if(!selectEl)return;
 const current=selectEl.value;
 selectEl.replaceChildren();
 for(const [id] of sortedStops()){
  const opt=document.createElement('option');
  opt.value=id;
  opt.textContent=stopLabel(id,withAliases);
  selectEl.append(opt);
 }
 if(current&&data.stops[current])selectEl.value=current;
}
function preferScheduled(map,key,item){
 const prev=map.get(key);
 if(!prev||(!prev.scheduledOrigin&&item.scheduledOrigin))map.set(key,item);
}
function candidates(origin,dest,iso=localISO(),from=now(),limit=10,dayMode='weekday'){
 if(!data||(dayMode==='weekday'&&service(iso).kind!=='weekday')||!data.stops[origin]||!data.stops[dest]||origin===dest)return[];
 const bestByTrip=new Map();
 for(const r of Object.values(data.routes)){
  if(r.day!==dayMode)continue;
  const arr=(data.schedule[r.terminal]||{})[r.line]||[];
  for(let a=0;a<r.stops.length;a++){
   if(r.stops[a][0]!==origin)continue;
   for(let b=a+1;b<r.stops.length;b++){
    if(r.stops[b][0]!==dest)continue;
    const off=r.stops[a][1],end=r.stops[b][1];
    arr.forEach((t,i)=>{
     const base=minutes(t),pass=base+off,arrival=base+end;
     if(pass<from||pass>=1440||arrival>=1440)return;
     if(r.terminal==='ru'&&(r.line==='D'||r.line==='I'||r.line==='F')&&i===arr.length-1&&end>(r.line==='I'?10:15))return;
     const item={r,line:r.line,pass,wait:pass-from,arrival,a,b,scheduledOrigin:r.originScheduled!==false&&off===0};
     preferScheduled(bestByTrip,item.line+'|'+item.pass+'|'+item.arrival+'|'+origin+'|'+dest,item);
    });
   }
  }
 }
 return Array.from(bestByTrip.values())
  .sort((a,b)=>a.arrival-b.arrival||a.pass-b.pass)
  .slice(0,limit);
}
function connections(origin,dest,iso=localISO(),from=now(),limit=4,hub='ru',dayMode='weekday'){
 if(!data||(dayMode==='weekday'&&service(iso).kind!=='weekday')||!data.stops[origin]||!data.stops[dest]||origin===dest||origin===hub||dest===hub)return[];
 if(candidates(origin,dest,iso,0,1,dayMode).length>0)return[];
 const firstLegs=candidates(origin,hub,iso,from,16,dayMode);
 if(!firstLegs.length)return[];
 const results=[];
 const seen=new Set();
 for(const leg1 of firstLegs){
  const secondLegs=candidates(hub,dest,iso,leg1.arrival+2,4,dayMode);
  const leg2=secondLegs[0];
  if(!leg2)continue;
  const waitTransfer=leg2.pass-leg1.arrival;
  if(waitTransfer>45)continue;
  const key=leg1.line+'|'+leg1.pass+'|'+leg2.line+'|'+leg2.pass;
  if(seen.has(key))continue;
  seen.add(key);
  results.push({hub,leg1,leg2,waitTransfer,pass:leg1.pass,arrival:leg2.arrival,wait:leg1.wait});
 }
 return results.sort((a,b)=>a.arrival-b.arrival||a.pass-b.pass).slice(0,limit);
}
function departures(terminal='vd',iso=localISO(),from=now(),limit=4,dayMode='weekday'){
 if(dayMode==='weekday'&&service(iso).kind!=='weekday')return[];
 const result=[];
 const lineIds=dayMode==='vacation'?['F']:['D','I','ER','ECT'];
 for(const line of lineIds){
  const arr=(data.schedule[terminal]||{})[line]||[];
  const t=arr.find(x=>minutes(x)>=from);if(t)result.push({line,pass:minutes(t)});
 }
 return result.sort((a,b)=>a.pass-b.pass).slice(0,limit);
}
function passages(stop,iso=localISO(),from=now(),limit=5,dayMode='weekday'){
 if(!data.stops[stop]||(dayMode==='weekday'&&service(iso).kind!=='weekday'))return[];
 const bestByTime=new Map();
 for(const r of Object.values(data.routes)){
  if(r.day!==dayMode)continue;
  const times=(data.schedule[r.terminal]||{})[r.line]||[];
  for(let j=0;j<r.stops.length-1;j++){
   if(r.stops[j][0]!==stop)continue;
   times.forEach((t,i)=>{
    const offset=r.stops[j][1],pass=minutes(t)+offset;
    if(pass<from||pass>=1440)return;
    if(r.terminal==='ru'&&(r.line==='D'||r.line==='I'||r.line==='F')&&i===times.length-1&&offset>(r.line==='I'?10:15))return;
    const item={line:r.line,pass,scheduledOrigin:r.originScheduled!==false&&offset===0};
    preferScheduled(bestByTime,item.line+'|'+item.pass,item);
   });
  }
 }
 return Array.from(bestByTime.values())
  .sort((a,b)=>a.pass-b.pass)
  .slice(0,limit);
}
return{localISO,minutes,hh,now,holiday,service,stopAliases,stopLabel,sortedStops,populateStopSelect,candidates,connections,departures,passages};
})();
