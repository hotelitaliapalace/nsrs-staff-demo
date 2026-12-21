'use strict';
// DEMO-only. No employee data in source; profiles are monthly local settings.
function defaultProfile(){return {active:true,days:[0,1,2,3,4,5,6],allowed:['short','day','night'],prefer:'',notes:''}}
function profile(m,i){return {...defaultProfile(),...(plans[m]?.profiles?.[i]||{})}}
function profileOK(m,i,d,k){const p=profile(m,i);return p.active&&p.days.includes(date(m,d).getUTCDay())&&p.allowed.includes(k)}
function snapshot(p){return copy({cells:p.cells||{},config:p.config||defaults,notes:p.notes||{},marks:p.marks||{},profiles:p.profiles||{},exclusions:p.exclusions||{},copiedDays:p.copiedDays||{}})}
function version(p,kind){p.versions??=[];p.sequence=(p.sequence||0)+1;const v={id:p.sequence,at:new Date().toISOString(),kind,data:snapshot(p)};p.versions.push(v);return v}
function record(p,kind,detail,changes=[]){p.log??=[];p.log.push({at:new Date().toISOString(),actor:'Администратор · ДЕМО',kind,detail,changes:copy(changes)})}
function difference(before,after){return [...new Set([...Object.keys(before),...Object.keys(after)])].filter(k=>(before[k]||'')!==(after[k]||'')).map(k=>({key:k,old:before[k]||'',new:after[k]||''}))}
function restoreVersion(p,id){const v=(p.versions||[]).find(x=>x.id===id);if(!v)return false;version(p,'Прије враћања');const diff=difference(p.cells,v.data.cells);for(const k of ['cells','config','notes','marks','profiles','exclusions','copiedDays'])p[k]=copy(v.data[k]||{});p.dirty=true;record(p,'Враћање верзије','Верзија '+id+' · објављени распоред остаје непромијењен',diff);return true}
function setManual(p,key,value,note){const old=p.cells[key]||'',prevNote=p.notes?.[key]||'';if(old===value&&prevNote===note)return false;version(p,'Прије ручне измјене');p.marks??={};p.notes??={};if(value)p.cells[key]=value;else delete p.cells[key];if(note)p.notes[key]=note;else delete p.notes[key];p.marks[key]={manual:true,at:new Date().toISOString()};p.dirty=true;record(p,'Ручна измјена','Измјена ћелије',[{key,old,new:value,oldNote:prevNote,newNote:note}]);return true}
function downloadBytes(bytes,name,mime){const url=URL.createObjectURL(new Blob([bytes],{type:mime})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000)}
function downloadBackup(m){downloadBytes(new TextEncoder().encode(JSON.stringify({schema:'nsrs-portirnica-demo-v2',month:m,plan:getPlan(m)},null,2)),'NSRS_Portirnica_'+m+'_backup.json','application/json')}
function restoreBackup(m,payload){if(!payload||payload.schema!=='nsrs-portirnica-demo-v2'||payload.month!==m||!payload.plan)return false;const incoming=payload.plan,limit=dayCount(m),cells=incoming.cells;if(!cells||typeof cells!=='object'||Array.isArray(cells)||Object.keys(cells).some(k=>!/^([0-5])\|([1-9]|[12]\d|3[01])$/.test(k)||+k.split('|')[1]>limit||!['short','day','night','X'].includes(cells[k])))return false;const p=getPlan(m);version(p,'Прије учитавања копије');const diff=difference(p.cells,cells);p.cells=copy(cells);p.notes={};p.marks={};p.copiedDays={};for(const k of Object.keys(cells)){const note=incoming.notes?.[k];if(typeof note==='string')p.notes[k]=note.slice(0,500);if(incoming.marks?.[k]?.manual)p.marks[k]={manual:true,at:new Date().toISOString()}}p.dirty=true;record(p,'Учитавање копије','Учитане ћелије нацрта; поставке и објава непромијењене',diff);return true}
let profileIndex=0;
function renderProfiles(){const p=getPlan(month);$('profiles').replaceChildren(...people.map((name,i)=>{const x=profile(month,i),card=el('article','person'),b=el('button','','Уреди картон');card.append(el('b','',name),el('small','',(x.active?'Активан':'Неактиван')+' · '+x.days.length+'/7 дана · '+x.allowed.map(k=>META[k].code).join('/')),el('small','',x.prefer?'Предност: '+metaText(x.prefer):'Без предности'),b);b.onclick=()=>openProfile(i);return card}))}
function makeChecks(target,values,selected,caption){$(target).replaceChildren(...values.map(v=>{const l=el('label'),x=el('input');x.type='checkbox';x.value=v;x.checked=selected.includes(v);l.append(x,el('span','',caption(v)));return l}))}
function openProfile(i){profileIndex=i;const x=profile(month,i);$('profileTitle').textContent=people[i]+' · '+label(month);$('pActive').value=x.active?'yes':'no';makeChecks('pDays',[1,2,3,4,5,6,0],x.days,v=>weekdays[v]);makeChecks('pKinds',TYPES,x.allowed,metaText);$('pPrefer').value=x.prefer;$('pNotes').value=x.notes;$('profileDialog').showModal()}
function renderHistory(){const p=getPlan(month),select=$('versions'),old=select.value;select.replaceChildren(...(p.versions||[]).slice().reverse().map(v=>new Option('#'+v.id+' · '+v.kind+' · '+new Date(v.at).toLocaleString('sr-Latn',{timeZone:'Europe/Sarajevo'}),String(v.id))));if([...select.options].some(o=>o.value===old))select.value=old;$('restore').disabled=!select.value;$('logCount').textContent='Дневник измјена · '+(p.log||[]).length;const h=$('history');h.replaceChildren(...(p.log||[]).slice().reverse().map(x=>{const box=el('article','historyrow');box.append(el('b','',x.kind+' · '+x.detail),el('small','',new Date(x.at).toLocaleString('sr-Latn',{timeZone:'Europe/Sarajevo'})+' · '+x.actor));const d=el('details');d.append(el('summary','',(x.changes||[]).length+' промјена'));for(const c of x.changes||[]){if(c.key){const [i,day]=c.key.split('|');d.append(el('p','',people[+i]+' · '+day+'.: '+metaText(c.old)+' → '+metaText(c.new)+(c.oldNote||c.newNote?' · '+(c.oldNote||'')+' → '+(c.newNote||''):'')))}else d.append(el('pre','',JSON.stringify(c,null,2)))}box.append(d);return box}));if(!h.children.length)h.textContent='Нема измјена.'}
function initV2(){
 $('pCancel').onclick=()=>$('profileDialog').close();
 $('profileForm').onsubmit=e=>{e.preventDefault();const p=getPlan(month),allowed=[...$('pKinds').querySelectorAll('input:checked')].map(x=>x.value),prefer=$('pPrefer').value;if(prefer&&!allowed.includes(prefer)){alert('Пожељна смјена мора бити дозвољена.');return}const next={active:$('pActive').value==='yes',days:[...$('pDays').querySelectorAll('input:checked')].map(x=>+x.value),allowed,prefer,notes:$('pNotes').value.trim()};version(p,'Прије измјене картона');record(p,'Картон',people[profileIndex],[{oldProfile:profile(month,profileIndex),newProfile:next}]);p.profiles??={};p.profiles[profileIndex]=next;p.dirty=true;$('profileDialog').close();message=persist()?'Картон сачуван. Провјерите нацрт или креирајте мјесец.':'Локално чување није доступно.';render()};
 $('saveMonth').onclick=()=>{const p=getPlan(month),v=version(p,'Ручно сачуван мјесец');record(p,'Чување','Верзија '+v.id);message=persist()?'Верзија '+v.id+' је сачувана.':'Локално чување није доступно — преузмите резервну копију.';render()};
 $('restore').onclick=()=>{const p=getPlan(month),id=+$('versions').value;if(!id||!confirm('Вратити верзију '+id+' у нацрт? Тренутни нацрт се чува као посебна верзија.'))return;if(restoreVersion(p,id)){message=persist()?'Верзија враћена у нацрт.':'Локално чување није доступно.';render()}};
 $('backup').onclick=()=>downloadBackup(month);
 $('importBackup').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;if(file.size>5000000){alert('Копија је превелика.');return}let payload;try{payload=JSON.parse(await file.text())}catch{alert('Неисправна копија.');return}if(!confirm('Учитати ћелије копије у нацрт? Поставке, картони и објављени распоред остају непромијењени.'))return;if(!restoreBackup(month,payload)){alert('Копија није исправна или није за изабрани мјесец.');return}message=persist()?'Копија учитана у нацрт.':'Локално чување није доступно.';render()};
 $('export').onclick=()=>{const p=getPlan(month),a=audit(p.cells,month,cfg(month));if((p.dirty||a.gaps||a.extra||a.conflicts)&&!confirm('Извоз нацрта / распореда са могућим сукобима. Није службена евиденција за обрачун плата. Наставити?'))return;downloadBytes(buildXlsx(month,p,people,a),'NSRS_Portirnica_Raspored_'+month+'_'+(p.dirty||!p.published?'NACRT':'OBJAVLJENO')+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')};
 $('print').onclick=()=>{const old=view;view='month';render();window.print();view=old;render()};
 const p=getPlan(month);if(!p.versions?.length){version(p,'Почетно стање');persist()}
}


/* Copy the current corrected draft to matching weekdays of the next calendar week.
   Never copy date-specific absences, exclusions or comments; keep target X cells. */
function weekMonday(m,w){return iso(m,1-(date(m,1).getUTCDay()+6)%7+7*w)}
function plusDay(d,n){return iso(d.slice(0,7),+d.slice(8)+n)}
function shortDate(d){return d.slice(8)+'.'+d.slice(5,7)+'.'}
function inYear(d){return d.startsWith('2027-')}
function copyWeekPreview(m,w){
 const anchor=weekMonday(m,w),dates=[],target=plusDay(anchor,7);
 for(let j=0;j<7;j++){const from=plusDay(anchor,j),to=plusDay(from,7);if(!inYear(from)||!inYear(to))continue;const sm=from.slice(0,7),sd=+from.slice(8),p=plans[sm];if(!p||!p.cells||(!p.initialized&&!p.published&&!p.dirty&&!Object.keys(p.cells).length))continue;dates.push({from,to,values:Array.from({length:6},(_,i)=>p.cells[pkey(i,sd)]||'')})}
 return {anchor,target,dates};
}
function copyWeekApply(preview){
 if(!preview.dates.length)return null;
 const destMonths=[...new Set(preview.dates.map(x=>x.to.slice(0,7)))],before={},next={},skipped=[];
 for(const m of destMonths){const p=getPlan(m);before[m]=copy(p.cells);next[m]=copy(p.cells)}
 for(const x of preview.dates){const m=x.to.slice(0,7),d=+x.to.slice(8);for(let i=0;i<6;i++){const key=pkey(i,d);if(next[m][key]!=='X')delete next[m][key]}}
 const at=new Date().toISOString();
 function restOK(i,m,d,k){
  const s=slot(m,d,k);
  for(let offset=-3;offset<=3;offset++){if(!offset)continue;const other=iso(m,d+offset),om=other.slice(0,7),od=+other.slice(8),v=(next[om]||plans[om]?.cells||{})[pkey(i,od)];if(META[v]&&!eligible([slot(om,od,v)],s,Math.max(cfg(m).restHours,cfg(om).restHours)))return false}
  return true;
 }
 for(const x of preview.dates){const m=x.to.slice(0,7),d=+x.to.slice(8),limit=required(m,d,cfg(m)),got={short:0,day:0,night:0};for(let i=0;i<6;i++){const key=pkey(i,d),k=x.values[i];if(!META[k])continue;let why='';if(next[m][key]==='X')why='Недоступан';else if(!profileOK(m,i,d,k))why='Правило картона';else if(got[k]>=limit[k])why='Покривеност / празник / искључење';else if(!restOK(i,m,d,k))why='Одмор';if(why){skipped.push({key,month:m,kind:k,why,date:x.to});continue}next[m][key]=k;got[k]++}}
 for(const m of destMonths){const p=getPlan(m);version(p,'Прије копирања седмице');p.notes??={};p.marks??={};p.copiedDays??={};for(const x of preview.dates.filter(x=>x.to.slice(0,7)===m)){const d=+x.to.slice(8);p.copiedDays[d]={from:x.from,at,week:preview.target};for(let i=0;i<6;i++){const key=pkey(i,d);if(before[m][key]==='X')continue;if((before[m][key]||'')!==(next[m][key]||'')){delete p.notes[key];delete p.marks[key]}}}const changes=difference(before[m],next[m]);p.cells=next[m];p.dirty=true;p.initialized=true;record(p,'Копирање седмице',shortDate(preview.anchor)+' → '+shortDate(preview.target),[...changes,...skipped.filter(x=>x.month===m).map(x=>({key:x.key,old:x.kind,new:'',newNote:'Није копирано: '+x.why}))]);}
 return {months:destMonths,skipped,first:preview.dates[0].to,days:preview.dates.length};
}
function setExclusion(m,d,k,reason){
 if(!TYPES.includes(k)||!Number.isInteger(d)||d<1||d>dayCount(m))return false;const p=getPlan(m),key=d+'|'+k,old=p.exclusions?.[key];
 if(reason!==null){reason=String(reason).trim();if(!reason||reason.length>500||!baseRequired(m,d,cfg(m))[k])return false}else if(!old)return false;
 version(p,'Прије измјене покривености');p.exclusions??={};if(reason===null)delete p.exclusions[key];else p.exclusions[key]={reason,at:new Date().toISOString()};p.dirty=true;record(p,reason===null?'Враћена смјена':'Искључена смјена',iso(m,d)+' · '+metaText(k),[{date:iso(m,d),shift:k,old:old?.reason||'',new:reason||''}]);return true;
}
function lastCellChange(p,key){for(let i=(p.log||[]).length-1;i>=0;i--){const r=p.log[i],c=(r.changes||[]).find(x=>x.key===key&&Object.hasOwn(x,'old')&&Object.hasOwn(x,'new'));if(c)return {r,c}}return null}
function cellExplanation(p,m,i,d){const key=pkey(i,d),k=p.cells[key]||'',x=lastCellChange(p,key),lines=[people[i]+' · '+iso(m,d),metaText(k)];if(x){lines.push(x.r.kind+': '+metaText(x.c.old)+' → '+metaText(x.c.new));if(x.c.newNote)lines.push(x.c.newNote);lines.push(new Date(x.r.at).toLocaleString('sr-Latn',{timeZone:'Europe/Sarajevo'}))}if(p.notes?.[key]&&p.notes[key]!==x?.c.newNote)lines.push('Напомена: '+p.notes[key]);if((k||'')!==(p.published?.[key]||''))lines.push('Објављено: '+metaText(p.published?.[key]));if(p.copiedDays?.[d])lines.push('Копирано са '+p.copiedDays[d].from);return lines}
